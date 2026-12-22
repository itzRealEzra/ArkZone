/** Tidewatch's fixed-step battlefield; scene units start at the top left. */
export const WIDTH = 960;
export const HEIGHT = 540;
const sealPoints = (pairs) => Object.freeze(pairs.map(([x, y]) => Object.freeze({ x, y })));
export const PATH = sealPoints([[26, 400], [217, 400], [304, 324], [474, 324],
  [551, 248], [681, 248], [751, 171], [909, 171]]);
export const SLOTS = sealPoints([[146, 320], [281, 423], [397, 239],
  [521, 365], [613, 160], [719, 302]]);
export const DEPLOY_COST = 3;
export const PULSE_RANGE = 144;

const CORE = 6;
const STEP = 1 / 60;
const PULSE_PERIOD = .78;
const PULSE_STRENGTH = 3;
const ENEMY_TYPES = Object.freeze({
  wisp: { hp: 9, speed: 68 },
  sprinter: { hp: 6, speed: 109 },
  guardian: { hp: 27, speed: 55 }
});
const WAVE_DEFINITIONS = [
  { gap: 1.10, types: ['wisp','wisp','wisp','sprinter','wisp','wisp'] },
  { gap: .93, types: ['sprinter','wisp','sprinter','guardian','wisp','sprinter','wisp','sprinter'] },
  { gap: .72, types: ['wisp','sprinter','guardian','wisp','sprinter','guardian','sprinter','wisp','guardian','sprinter','guardian'] }
];
const track = [];
let routeLength = 0;
for (let i = 1; i < PATH.length; i++) {
  const a = PATH[i - 1], b = PATH[i];
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  track.push({ a, dx, dy, len, start: routeLength });
  routeLength += len;
}

function routePosition(enemy) {
  const d = Math.min(enemy.progress, routeLength);
  const leg = track.find(s => d <= s.start + s.len) || track[track.length - 1];
  const n = (d - leg.start) / leg.len;
  enemy.x = leg.a.x + leg.dx * n;
  enemy.y = leg.a.y + leg.dy * n;
}

export function createBattle(onEvent = () => {}) {
  const state = {};
  let carry = 0, energyClock = 0, summonClock = 0, summons = 0, serial = 0;

  function reset() {
    Object.assign(state, {
      phase: 'prepare', wave: 1, total: WAVE_DEFINITIONS.length, core: CORE, maxCore: CORE,
      energy: 8, deployCost: DEPLOY_COST, selected: null, units: [], enemies: [],
      message: 'Choose a pad, deploy your operators, then start Wave 1.', kills: 0,
      incoming: WAVE_DEFINITIONS[0].types.length
    });
    carry = energyClock = summonClock = summons = serial = 0;
    return state;
  }

  function interactable() { return state.phase === 'prepare' || state.phase === 'active'; }

  function select(slot) {
    if (!interactable()) return false;
    if (slot === null) { state.selected = null; return true; }
    if (!Number.isInteger(slot) || !SLOTS[slot]) return false;
    state.selected = slot;
    return true;
  }

  function deploy(slot = state.selected) {
    if (!select(slot) || slot === null) return false;
    if (state.units.some(u => u.slot === slot)) {
      state.message = 'There is already an operator on this pad.';
      return false;
    }
    if (state.energy < DEPLOY_COST) {
      state.message = `Deployment requires ${DEPLOY_COST} charge.`;
      return false;
    }
    const { x, y } = SLOTS[slot];
    state.energy -= DEPLOY_COST;
    state.units.push({ id: `operator-${slot + 1}`, slot, x, y, attack: 999, facing: 1, cooldown: 0 });
    state.message = `Operator on Pad ${slot + 1}. ${state.phase === 'prepare' ? `Wave ${state.wave} is ready.` : 'Hold the lane.'}`;
    onEvent({ type: 'deploy', x, y, slot });
    return true;
  }

  function start() {
    if (state.phase !== 'prepare') return false;
    state.phase = 'active';
    state.message = `Wave ${state.wave} of ${state.total} incoming.`;
    const { x, y } = PATH[0];
    onEvent({ type: 'wave', x, y, wave: state.wave });
    // Give players half a beat to find the entrance after dismissing preparation.
    summonClock = .48;
    return true;
  }

  function beat() {
    if (state.phase !== 'active') return;
    const def = WAVE_DEFINITIONS[state.wave - 1];
    energyClock += STEP;
    if (energyClock >= 3.5) {
      energyClock -= 3.5;
      state.energy += 1;
    }

    summonClock -= STEP;
    if (summons < def.types.length && summonClock <= 1e-8) {
      const kind = def.types[summons++];
      const profile = ENEMY_TYPES[kind];
      state.enemies.push({ id: ++serial, ...PATH[0], hp: profile.hp, maxHp: profile.hp, kind, progress: 0 });
      state.incoming = def.types.length - summons;
      summonClock += def.gap;
    }

    for (const enemy of state.enemies) {
      enemy.progress += ENEMY_TYPES[enemy.kind].speed * STEP;
      routePosition(enemy);
    }

    for (const operator of state.units) {
      if (operator.attack !== 999) {
        operator.attack += STEP;
        if (operator.attack >= 1) operator.attack = 999;
      }
      operator.cooldown = Math.max(0, operator.cooldown - STEP);
      if (operator.cooldown > 1e-8) continue;
      let target;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || enemy.progress >= routeLength || (target && enemy.progress <= target.progress)) continue;
        const dx = operator.x - enemy.x, dy = operator.y - enemy.y;
        if (dx * dx + dy * dy <= PULSE_RANGE * PULSE_RANGE) target = enemy;
      }
      if (!target) continue;
      operator.facing = target.x < operator.x ? -1 : 1;
      operator.attack = 0;
      operator.cooldown = PULSE_PERIOD;
      target.hp = Math.max(0, target.hp - PULSE_STRENGTH);
      onEvent({ type: 'shot', x: operator.x, y: operator.y - 28, tx: target.x, ty: target.y - 10 });
      onEvent({ type: 'hit', x: target.x, y: target.y - 10, kind: target.kind, lethal: target.hp === 0 });
      if (target.hp === 0) {
        state.kills++;
        if (state.kills % 3 === 0) state.energy++;
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const enemy = state.enemies[i];
      if (enemy.hp === 0) state.enemies.splice(i, 1);
      else if (enemy.progress >= routeLength) {
        state.enemies.splice(i, 1);
        state.core = Math.max(0, state.core - 1);
        onEvent({ type: 'leak', x: enemy.x, y: enemy.y, core: state.core });
        if (state.core === 0) {
          state.phase = 'defeat';
          state.message = 'The harbor beacon went dark. Retry to rearrange your defense.';
          onEvent({ type: 'defeat', x: enemy.x, y: enemy.y });
          return;
        }
      }
    }
    if (state.incoming || state.enemies.length) return;
    if (state.wave === state.total) {
      state.phase = 'victory';
      state.message = 'Harbor secured. The beacon stayed lit through all three waves.';
      onEvent({ type: 'victory', ...PATH[PATH.length - 1] });
    } else {
      state.phase = 'prepare';
      state.wave++;
      state.message = `Wave cleared. You gained 2 charge. Prepare for Wave ${state.wave}.`;
      state.energy += 2;
      summons = 0;
      state.incoming = WAVE_DEFINITIONS[state.wave - 1].types.length;
    }
  }

  /** Advance by seconds; catch up at most one second after an inactive tab stalls. */
  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0 || state.phase !== 'active') return state;
    carry += Math.min(dt, 1);
    while (carry + 1e-10 >= STEP && state.phase === 'active') {
      carry -= STEP;
      beat();
    }
    if (state.phase !== 'active') carry = 0;
    return state;
  }

  reset();
  return { state, select, deploy, start, tick, reset };
}
