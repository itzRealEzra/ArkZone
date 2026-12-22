import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, DEPLOY_COST, PATH, SLOTS, WIDTH, HEIGHT } from '../src/battle-game.js';

function advance(game, dt) {
  for (let t = 0; game.state.phase === 'active' && t < 65; t += dt) game.tick(dt);
  assert.notEqual(game.state.phase, 'active', 'wave should terminate');
}

test('all pads and waypoint coordinates are on the landscape plane', () => {
  for (const { x, y } of PATH.concat(SLOTS)) {
    assert.ok(x >= 0 && x <= WIDTH);
    assert.ok(y >= 0 && y <= HEIGHT);
  }
});

test('deploys only valid, vacant, affordable slots', () => {
  const events = [];
  const g = createBattle(event => events.push(event));
  assert.equal(g.deploy(), false);
  assert.equal(g.select(-1), false);
  assert.equal(g.select(1.5), false);
  assert.equal(g.select(3), true);
  assert.equal(g.deploy(), true);
  assert.equal(g.state.energy, 8 - DEPLOY_COST);
  assert.equal(g.deploy(3), false);
  assert.equal(g.deploy(0), true);
  assert.equal(g.deploy(4), false);
  assert.deepEqual(g.state.units.map(unit => unit.slot), [3, 0]);
  assert.deepEqual(events.map(event => event.type), ['deploy', 'deploy']);
  assert.equal(g.select(null), true);
  assert.equal(g.state.selected, null);
});

test('no defense causes a loss, and reset allows a clean retry', () => {
  const events = [];
  const g = createBattle(event => events.push(event));
  const initial = JSON.stringify(g.state);
  assert.equal(g.start(), true);
  assert.equal(g.start(), false);
  advance(g, 1 / 60);
  assert.equal(g.state.phase, 'defeat');
  assert.equal(g.state.core, 0);
  assert.equal(events.filter(event => event.type === 'leak').length, 6);
  assert.equal(events.at(-1).type, 'defeat');
  assert.equal(g.deploy(0), false);
  assert.equal(g.reset(), g.state);
  assert.equal(JSON.stringify(g.state), initial);
  assert.equal(g.deploy(0), true);
  assert.equal(g.start(), true);
});

test('one operation has three progressively harder waves with repeatable outcomes', () => {
  function run(dt) {
    const events = [];
    const g = createBattle(event => events.push(event));
    const slots = [0, 1, 3, 5, 2, 4];
    for (let w = 1; w <= 3; w++) {
      assert.equal(g.state.phase, 'prepare');
      assert.equal(g.state.wave, w);
      assert.ok(g.state.incoming > 0);
      while (g.state.energy >= DEPLOY_COST && slots.length) assert.equal(g.deploy(slots.shift()), true);
      g.start();
      advance(g, dt);
    }
    assert.equal(g.state.phase, 'victory');
    assert.ok(g.state.core > 0);
    assert.equal(g.state.kills, 25);
    assert.equal(events.at(-1).type, 'victory');
    assert.ok(events.some(event => event.type === 'shot'));
    assert.ok(events.some(event => event.type === 'hit' && event.kind === 'guardian'));
    return { kills: g.state.kills, core: g.state.core, energy: g.state.energy };
  }
  assert.deepEqual(run(1 / 30), run(1 / 144));
});
