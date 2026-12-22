import { WORLD, MAPS, DIFFICULTIES, OPERATORS } from './slice-data.js';
import { mountSliceBattle } from './slice-battle.js';
import { createLobbyOperatorPreference, localPreferenceStorage } from './lobby-operator.js';
import { operatorRosterMarkup } from './operator-roster-view.js';
import './slice-flow.css';

const steps = ['roster','map','difficulty'];
const names = {roster:'Roster',map:'Map',difficulty:'Difficulty'};
const signals = {anchor:'Hold',beacon:'Cover',weaver:'Disrupt'};
const fmt = n => Number.isInteger(n) ? String(n) : Number(n).toFixed(1);
const html = value => String(value ?? '').replace(/[&<>"']/g, s => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[s]);
const lookup = (catalog,id) => Object.hasOwn(catalog,id) && catalog[id];
const art = ref => html(new URL(import.meta.env.BASE_URL + ref,document.baseURI).href);
const opNumber = i => String(i+1).padStart(2,'0');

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

function rosterMarkup(chosen, owned) {
  return owned.map(id=>OPERATORS[id]).map((o,i) => `<button class="az-flow-card az-flow-operator" type="button" data-choice="operator" data-id="${html(o.id)}" aria-pressed="${chosen.has(o.id)}">
    <span class="az-operator-head"><img src="${art(o.asset)}" alt="" draggable="false"><span class="az-operator-headtext">
      <span class="az-flow-kind">${opNumber(i)} / ${html(signals[o.id] || o.role)}</span>
      <strong>${html(o.name)}</strong><span class="az-flow-role">${html(o.role)}</span>
    </span></span>
    <span class="az-flow-copy">${html(o.description)}</span>
    <span class="az-flow-metrics"><span>${fmt(o.cost)} DP</span><span>${fmt(o.range)} range</span></span>
  </button>`).join('');
}
function mapBrief(m) {
  if (!m) return '';
  return `<div class="az-map-plot" aria-hidden="true">
      <img src="${art(m.asset)}" alt="" draggable="false">${mapChart(m)}
    </div>
    <div class="az-map-text">
      <span class="az-flow-kind">Selected operation</span>
      <h2>${html(m.name)}</h2><p>${html(m.description)}</p>
      <span class="az-flow-metrics"><span>${m.paths.length} ${m.paths.length === 1 ? 'route' : 'routes'}</span><span>${fmt(m.waveCount)} waves</span></span>
    </div>`;
}
function mapMarkup(chosen) {
  return `<div class="az-map-rail" role="group" aria-label="Available operations">${Object.values(MAPS).map((m,i) =>
    `<button class="az-flow-card az-flow-map" type="button" data-choice="map" data-id="${html(m.id)}" aria-pressed="${chosen === m.id}">
      <span class="az-flow-kind">Sector ${opNumber(i)}</span><strong>${html(m.name)}</strong>
      <span class="az-flow-metrics"><span>${m.paths.length} ${m.paths.length === 1 ? 'route' : 'routes'}</span></span>
    </button>`).join('')}</div>
    <div class="az-map-brief" data-map-brief aria-live="polite">${mapBrief(MAPS[chosen])}</div>`;
}
function difficultyMarkup(chosen) {
  return Object.values(DIFFICULTIES).map((d,i) => `<button class="az-flow-card az-flow-difficulty" type="button" data-choice="difficulty" data-id="${html(d.id)}" aria-pressed="${chosen === d.id}">
    <span class="az-flow-kind">Threat tier ${opNumber(i)}</span>
    <strong>${html(d.name)}</strong><span class="az-flow-copy">${html(d.description)}</span>
    <span class="az-flow-metrics"><span>${fmt(d.startDp)} starting DP</span><span>${fmt(d.maxIntegrity)} integrity</span><span>${fmt(d.unitCap)} field slots</span></span>
  </button>`).join('');
}

/** Scope all flow and battle interaction to the persistent logical landscape lobby. */
export function mountSliceFlow(app, { mountBattle = mountSliceBattle, lobbyProfile, onLobbyOperator = () => {} } = {}) {
  const lobby = app?.querySelector('.az-lobby');
  const layout = app?.querySelector('.ark-layout');
  if (!lobby || !layout) throw new Error('ArkZone lobby shell is missing');
  const doc=app.ownerDocument;
  const profile=lobbyProfile ?? createLobbyOperatorPreference(localPreferenceStorage(doc.defaultView));
  const current = doc.createElement('div');
  current.className = 'az-flow';
  lobby.append(current);
  const state = {
    phase:'lobby', roster:new Set(profile.ids), previewID:profile.id,
    mapId:lookup(MAPS,'harbor') ? 'harbor' : Object.keys(MAPS)[0],
    difficultyId:lookup(DIFFICULTIES,'standard') ? 'standard' : Object.keys(DIFFICULTIES)[0]
  };
  let battle;
  let battleRun = 0;
  const dismissBattle = () => { battleRun++; battle?.dispose?.(); battle = undefined; };
  const rosterIds = () => profile.ids.filter(id => state.roster.has(id));

  function stateScreen(phase, moveFocus = false) {
    dismissBattle();
    state.phase = phase;
    layout.dataset.slicePhase = phase;
    lobby.setAttribute('aria-label', phase === 'battle' ? 'ArkZone battle' : 'ArkZone lobby');
    const contextLabel = layout.querySelector('[data-command-context]');
    if (contextLabel) contextLabel.textContent = phase === 'lobby' ? 'COMMAND DECK' : phase === 'operators' ? 'PERSONNEL FILES' : 'MISSION PREPARATION';
    if (phase === 'lobby') {
      current.innerHTML = `<section class="az-flow-launch" aria-label="Start a defense">
        <span class="az-flow-kicker">Field command / Coastal defense</span>
        <h1>Hold the<br>harbor.</h1>
        <button type="button" data-flow="play" class="az-flow-primary az-lobby-action" aria-label="Play">
          <span class="az-action-serial" aria-hidden="true">01</span>
          <span class="az-action-label"><strong>Play</strong><span>Field operations</span></span><i aria-hidden="true"></i>
        </button>
        <div class="az-lobby-controls"><p class="az-launch-count">${Object.keys(MAPS).length} maps · ${profile.ids.length} operators</p><button type="button" class="az-flow-secondary az-open-crew" data-flow="operators">Operators</button></div>
      </section>`;
      if (moveFocus) current.querySelector('button').focus({preventScroll:true});
      return;
    }
    if (phase === 'operators') {
      current.innerHTML = operatorRosterMarkup(profile,state.previewID,doc);
      if (moveFocus) current.querySelector('#az-crew-title').focus({preventScroll:true});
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
    const details = phase === 'roster' ? rosterMarkup(state.roster,profile.ids) :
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
    if (action === 'operators' && state.phase === 'lobby') { state.previewID=profile.id;stateScreen('operators',true);return; }
    if (action === 'back-operators' && state.phase === 'operators') { stateScreen('lobby',true);return; }
    if (action === 'apply-lobby-operator' && state.phase === 'operators' && profile.select(state.previewID)) {
      onLobbyOperator(profile.operator);stateScreen('lobby',true);return;
    }
    if (action === 'back-battle' && state.phase === 'battle') { stateScreen('difficulty',true); return; }
    if (action === 'back' && steps.includes(state.phase)) {
      stateScreen(steps[steps.indexOf(state.phase) - 1] || 'lobby',true); return;
    }
    if (action === 'next' && steps.includes(state.phase)) {
      if (!state.roster.size) return;
      stateScreen(steps[steps.indexOf(state.phase) + 1] || 'battle',true); return;
    }
    const {choice,id} = b.dataset;
    if (state.phase === 'operators' && choice === 'lobby-operator' && profile.owns(id)) {
      state.previewID=id;
      stateScreen('operators');
      current.querySelector('[data-choice="lobby-operator"][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if (state.phase === 'roster' && choice === 'operator' && profile.owns(id)) {
      if (state.roster.has(id)) state.roster.delete(id); else state.roster.add(id);
      b.setAttribute('aria-pressed', String(state.roster.has(id)));
      current.querySelector('[data-flow-context]').textContent = `${state.roster.size} selected`;
      current.querySelector('[data-flow="next"]').disabled = !state.roster.size;
    } else if (choice === state.phase && lookup(choice === 'map' ? MAPS : DIFFICULTIES,id)) {
      if (choice === 'map') {
        state.mapId = id;
        current.querySelector('[data-map-brief]').innerHTML = mapBrief(MAPS[id]);
      } else state.difficultyId = id;
      for (const card of current.querySelectorAll('[data-choice]')) card.setAttribute('aria-pressed', String(card === b));
    }
  }
  current.addEventListener('click',onClick);
  stateScreen('lobby');
  onLobbyOperator(profile.operator);

  return { dispose() {
    dismissBattle();
    current.removeEventListener('click',onClick);
    delete layout.dataset.slicePhase;
    current.remove();
  }};
}
