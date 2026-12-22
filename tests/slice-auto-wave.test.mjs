import assert from 'node:assert/strict';
import test from 'node:test';
import { createSliceBattle, SLICE_WAVE_TIMING } from '../src/slice-sim.js';

const TICK = 1/60;
function seconds(b,n) {
  const ticks=Math.round(n/TICK);
  for(let i=0;i<ticks;i++) b.tick(TICK);
}

test('initial deployment window counts down for 12 seconds without farming resources or charge', () => {
  const battle=createSliceBattle(),s=battle.state;
  assert.deepEqual(SLICE_WAVE_TIMING,{initial:12,intermission:7});
  assert.equal(s.phase,'prepare');
  assert.equal(s.wave,1);
  assert.equal(s.prepRemaining,12);
  assert.equal(s.prepDuration,12);
  const u=battle.deploy('beacon',480,213);
  assert(u.ok);
  seconds(battle,12-TICK);
  assert.equal(s.phase,'prepare');
  assert.equal(s.prepRemaining,.016667);
  assert.equal(s.time,0);
  assert.equal(s.dp,12);
  assert.equal(s.units[0].skillCharge,0);
  assert.equal(s.waveSpawned,0);
  assert(!s.events.some(e=>e.type==='wave-start'));
  battle.tick(TICK);
  assert.equal(s.phase,'wave');
  assert.deepEqual([s.prepRemaining,s.prepDuration],[0,0]);
  assert.equal(s.time,0);
  assert.equal(s.waveTotal,10);
  assert.deepEqual(s.events.filter(e=>e.type==='wave-start').map(e=>e.wave),[1]);
  seconds(battle,.5);
  assert(s.enemies.length>0);
  assert(s.dp>12);
  assert(s.units[0].skillCharge>0);
});

test('a cleared wave pays its one-time bonus, then automatically starts the next wave after 7 seconds', () => {
  const b=createSliceBattle(),s=b.state;
  for(let i=0;i<2500&&s.wave<2;i++) b.tick(TICK);
  assert.equal(s.wave,2);
  assert.equal(s.phase,'prepare');
  assert.deepEqual([s.prepRemaining,s.prepDuration],[7,7]);
  assert.equal(b.previewWave().wave,2);
  const { dp,time }=s;
  seconds(b,7-TICK);
  assert.equal(s.phase,'prepare');
  assert.equal(s.prepRemaining,.016667);
  assert.equal(s.time,time);
  assert.equal(s.dp,dp);
  assert.equal(s.enemies.length,0);
  b.tick(TICK);
  assert.equal(s.phase,'wave');
  assert.equal(s.prepRemaining,0);
  assert.equal(s.wave,2);
  assert.equal(s.waveTotal,b.previewWave().total);
  assert.equal(s.dp,dp);
  assert.deepEqual(s.events.filter(e=>e.type==='wave-start').map(e=>e.wave),[1,2]);
});

test('paused time and invalid deltas cannot move prep or combat; 1× and 2× remain identical across boundaries', () => {
  const slower=createSliceBattle(),faster=createSliceBattle();
  slower.tick(0);
  slower.tick(NaN);
  slower.tick(-7);
  assert.deepEqual(slower.state,faster.state);
  const probe=createSliceBattle();
  probe.tick(999);
  assert.equal(probe.state.prepRemaining,11);
  for(let i=0;i<510;i++) slower.tick(.073);
  for(let i=0;i<255;i++) faster.tick(.146);
  assert.deepEqual(slower.state,faster.state);
  assert(faster.state.wave>=2);
  const frozen=structuredClone(faster.state);
  for(let i=0;i<240;i++) faster.tick(0);
  assert.deepEqual(faster.state,frozen);
});

test('the four-wave defense can be won automatically without any start action', () => {
  const b=createSliceBattle({mapId:'split_docks',difficultyId:'veteran'}),s=b.state;
  const plan=[
    ['beacon',470,205],['anchor',529,319],['beacon',748,242],['weaver',580,207],
    ['anchor',454,320],['beacon',829,400],['weaver',620,334],['anchor',698,365]
  ];
  function stage(){
    for(const p of plan){
      if(s.units.some(u=>u.x===p[1]&&u.y===p[2])) continue;
      const tryP=b.placement(...p);
      if(tryP.code==='dp'||tryP.code==='limit') return;
      if(tryP.ok) assert(b.deploy(...p).ok);
    }
  }
  const began=new Set();
  let ticks=0;
  for(;ticks<4800&&!['won','lost'].includes(s.phase);ticks++){
    if(s.phase==='prepare'||(ticks%10===0&&!s.telegraph)) stage();
    b.tick(.05);
    for(const e of s.events) if(e.type==='wave-start') began.add(e.wave);
  }
  assert.equal(s.phase,'won');
  assert.equal(s.outcomeReason,'quay-secured');
  assert.equal(s.stats.defeatedBoss,true);
  assert.equal(s.stats.bossPhaseSeen,2);
  assert.deepEqual([...began],[1,2,3,4]);
  assert.equal(s.prepRemaining,0);
  const terminal=structuredClone(s);
  seconds(b,20);
  assert.deepEqual(s,terminal);
  assert.equal(b.startWave().code,'phase');
  console.log(JSON.stringify({automaticStarts:[...began],wallSimSeconds:ticks*.05,combatSeconds:s.time,
    remainingIntegrity:s.integrity,defeatedBoss:s.stats.defeatedBoss}));
});

test('an unattended automatic defense loses once; retry has a fresh deployment window', () => {
  const b=createSliceBattle({difficultyId:'veteran'}),s=b.state;
  seconds(b,120);
  assert.equal(s.phase,'lost');
  assert.equal(s.outcomeReason,'integrity-depleted');
  assert.equal(s.events.filter(e=>e.type==='battle-end').length,1);
  assert.equal(s.prepRemaining,0);
  const terminal=structuredClone(s);
  seconds(b,10);
  assert.deepEqual(s,terminal);
  const retry=createSliceBattle({mapId:s.mapId,difficultyId:s.difficultyId,rosterIds:s.rosterIds});
  assert.equal(retry.state.phase,'prepare');
  assert.equal(retry.state.wave,1);
  assert.deepEqual([retry.state.prepRemaining,retry.state.prepDuration],[12,12]);
  assert.equal(retry.state.enemies.length,0);
  assert.equal(retry.state.time,0);
});
