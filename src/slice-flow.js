import { WORLD, MAPS, DIFFICULTIES, OPERATORS } from './slice-data.js';
import { mountSliceBattle } from './slice-battle.js';
import './slice-flow.css';

const steps = ['roster','map','difficulty'];
const names = {roster:'Roster',map:'Map',difficulty:'Difficulty'};
const signals = {anchor:'Hold',beacon:'Cover',weaver:'Disrupt'};
const fmt = n => Number.isInteger(n) ? String(n) : Number(n).toFixed(1);
const html = value => String(value ?? '').replace(/[&<>"']/g, s => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[s]);
const lookup = (catalog,id) => Object.hasOwn(catalog,id) && catalog[id];

function mapChart(map) {
  const routes = map.paths.map((path,i) => {
    const list = path.points.map(([x,y]) => `${Number(x)},${Number(y)}`).join(' ');
    const [enterX,enterY] = path.points[0];
    const sx = Math.max(15,Math.min(WORLD.width-15,enterX));
    const sy = Math.max(15,Math.min(WORLD.height-15,enterY));
    return `<polyline class="az-flow-route az-flow-route--${i%2}" points="${list}"></polyline>
      <circle class="az-flow-entrance" cx="${Number(sx)}" cy="${Number(sy)}" r="11"></circle>`;
  }).join('');
  const blocks = map.obstacles.map(o => `<rect x="${Number(o.x)}" y="${Number(o.y)}"
    width="${Number(o.width)}" height="${Number(o.height)}" rx="7"></rect>`).join('');
  return `<svg viewBox="0 0 ${WORLD.width} ${WORLD.height}" aria-hidden="true" focusable="false">
    <g class="az-flow-props">${blocks}</g>${routes}
    <circle class="az-flow-base" cx="${Number(map.base.x)}" cy="${Number(map.base.y)}" r="20"></circle>
    </svg>`;
}

function rosterMarkup(chosen) {
  return Object.values(OPERATORS).map(o => `<button class="az-flow-card" type="button" data-choice="operator" data-id="${html(o.id)}" aria-pressed="${chosen.has(o.id)}">
    <span class="az-flow-kind">${html(signals[o.id] || o.role)}</span>
    <strong>${html(o.name)}</strong>
    <span class="az-flow-role">${html(o.role)}</span>
    <span class="az-flow-copy">${html(o.description)}</span>
    <span class="az-flow-metrics"><span>${fmt(o.cost)} DP</span><span>${fmt(o.range)} range</span></span>
  </button>`).join('');
}
function mapMarkup(chosen) {
  return Object.values(MAPS).map(m => `<button class="az-flow-card az-flow-map" type="button" data-choice="map" data-id="${html(m.id)}" aria-pressed="${chosen === m.id}">
    ${mapChart(m)}<span class="az-flow-map-info"><strong>${html(m.name)}</strong>
    <span class="az-flow-copy">${html(m.description)}</span>
    <span class="az-flow-metrics"><span>${m.paths.length} ${m.paths.length === 1 ? 'route' : 'routes'}</span><span>${fmt(m.waveCount)} waves</span></span></span>
  </button>`).join('');
}
function difficultyMarkup(chosen) {
  return Object.values(DIFFICULTIES).map(d => `<button class="az-flow-card az-flow-difficulty" type="button" data-choice="difficulty" data-id="${html(d.id)}" aria-pressed="${chosen === d.id}">
    <strong>${html(d.name)}</strong><span class="az-flow-copy">${html(d.description)}</span>
    <span class="az-flow-metrics"><span>${fmt(d.startDp)} starting DP</span><span>${fmt(d.maxIntegrity)} integrity</span><span>${fmt(d.unitCap)} field slots</span></span>
  </button>`).join('');
}

/** Scope all flow and battle interaction to the persistent logical landscape lobby. */
export function mountSliceFlow(app, { mountBattle = mountSliceBattle } = {}) {
  const lobby = app?.querySelector('.az-lobby');
  const layout = app?.querySelector('.ark-layout');
  if (!lobby || !layout) throw new Error('ArkZone lobby shell is missing');
  const current = document.createElement('div');
  current.className = 'az-flow';
  lobby.append(current);
  const state = {
    phase:'lobby', roster:new Set(Object.keys(OPERATORS)),
    mapId:lookup(MAPS,'harbor') ? 'harbor' : Object.keys(MAPS)[0],
    difficultyId:lookup(DIFFICULTIES,'standard') ? 'standard' : Object.keys(DIFFICULTIES)[0]
  };
  let battle;
  let battleRun = 0;
  const dismissBattle = () => { battleRun++; battle?.dispose?.(); battle = undefined; };
  const rosterIds = () => Object.keys(OPERATORS).filter(id => state.roster.has(id));

  function stateScreen(phase, moveFocus = false) {
    dismissBattle();
    state.phase = phase;
    layout.dataset.slicePhase = phase;
    lobby.setAttribute('aria-label', phase === 'battle' ? 'ArkZone battle' : 'ArkZone lobby');
    if (phase === 'lobby') {
      current.innerHTML = `<section class="az-flow-launch" aria-label="Start a defense">
        <span class="az-flow-kicker">Tidewatch Division</span>
        <h1>ArkZone</h1><p>Hold the harbor.</p>
        <button type="button" data-flow="play" class="az-flow-primary">Play</button>
      </section>`;
      if (moveFocus) current.querySelector('button').focus({preventScroll:true});
      return;
    }
    if (phase === 'battle') {
      current.innerHTML = '<section class="az-slice-battle-view" aria-label="Battle station"></section>';
      const version = battleRun;
      try {
        battle = mountBattle(current.firstElementChild, {
          mapId:state.mapId, difficultyId:state.difficultyId, rosterIds:rosterIds(),
          onExit:() => { if (battleRun === version) stateScreen('difficulty',true); },
          onRetry:() => { if (battleRun === version) stateScreen('battle',true); },
          onResult:() => { /* The battle view owns its result screen. */ }
        });
        if (moveFocus) current.querySelector('button:not([disabled])')?.focus({preventScroll:true});
      } catch {
        dismissBattle();
        current.innerHTML = `<section class="az-flow-error"><h2>Battle could not open</h2>
          <p>Your roster and mission choices are still saved for this session.</p>
          <button type="button" data-flow="back-battle" class="az-flow-primary">Back to mission</button></section>`;
        current.querySelector('button').focus({preventScroll:true});
      }
      return;
    }
    const step = steps.indexOf(phase);
    const heading = {roster:'Choose operators',map:'Choose a map',difficulty:'Set difficulty'}[phase];
    const next = {roster:'Choose map',map:'Set difficulty',difficulty:'Start battle'}[phase];
    const context = phase === 'roster' ? `${state.roster.size} selected` :
      phase === 'map' ? `${state.roster.size} operators ready` : MAPS[state.mapId]?.name;
    const details = phase === 'roster' ? rosterMarkup(state.roster) :
      phase === 'map' ? mapMarkup(state.mapId) : difficultyMarkup(state.difficultyId);
    current.innerHTML = `<section class="az-flow-setup" aria-labelledby="az-flow-title">
        <header class="az-flow-head">
          <div><div class="az-flow-steps" aria-label="Setup step ${step+1} of ${steps.length}">${steps.map(p =>
            `<span${p === phase ? ' aria-current="step"' : ''}>${names[p]}</span>`).join('')}</div>
            <h1 id="az-flow-title" tabindex="-1">${heading}</h1></div>
          <span class="az-flow-context" data-flow-context aria-live="polite">${html(context)}</span>
        </header>
        <div class="az-flow-scroll" data-allow-scroll>
          <div class="az-flow-cards az-flow-cards--${phase}" aria-label="${heading}" role="group">${details}</div>
        </div>
        <footer class="az-flow-actions">
          <button type="button" class="az-flow-secondary" data-flow="back">Back</button>
          <span class="az-flow-tip" data-flow-tip>${phase === 'roster' ? 'Select at least one operator.' :
            phase === 'map' ? 'Routes run from an entry point to the beacon.' : 'Deployment begins before the first wave.'}</span>
          <button type="button" class="az-flow-primary" data-flow="next"${phase === 'roster' && !state.roster.size ? ' disabled' : ''}>${next}</button>
        </footer>
      </section>`;
    if (moveFocus) current.querySelector('#az-flow-title').focus({preventScroll:true});
  }

  function onClick(event) {
    const b = event.target.closest?.('button[data-flow], button[data-choice]');
    if (!b || !current.contains(b) || b.disabled) return;
    const action = b.dataset.flow;
    if (action === 'play' && state.phase === 'lobby') { stateScreen('roster',true); return; }
    if (action === 'back-battle' && state.phase === 'battle') { stateScreen('difficulty',true); return; }
    if (action === 'back' && steps.includes(state.phase)) {
      stateScreen(steps[steps.indexOf(state.phase) - 1] || 'lobby',true); return;
    }
    if (action === 'next' && steps.includes(state.phase)) {
      if (!state.roster.size) return;
      stateScreen(steps[steps.indexOf(state.phase) + 1] || 'battle',true); return;
    }
    const {choice,id} = b.dataset;
    if (state.phase === 'roster' && choice === 'operator' && lookup(OPERATORS,id)) {
      if (state.roster.has(id)) state.roster.delete(id); else state.roster.add(id);
      b.setAttribute('aria-pressed', String(state.roster.has(id)));
      current.querySelector('[data-flow-context]').textContent = `${state.roster.size} selected`;
      current.querySelector('[data-flow="next"]').disabled = !state.roster.size;
    } else if (choice === state.phase && lookup(choice === 'map' ? MAPS : DIFFICULTIES,id)) {
      if (choice === 'map') state.mapId=id; else state.difficultyId=id;
      for (const card of current.querySelectorAll('[data-choice]')) card.setAttribute('aria-pressed', String(card === b));
    }
  }
  current.addEventListener('click',onClick);
  stateScreen('lobby');

  return { dispose() {
    dismissBattle();
    current.removeEventListener('click',onClick);
    delete layout.dataset.slicePhase;
    current.remove();
  }};
}
