import assert from 'node:assert/strict';
import test from 'node:test';
import { createSliceBattle } from '../src/slice-sim.js';

test('preview gives early and exact route pressure without changing the board', () => {
  const battle = createSliceBattle({mapId:'split_docks'});
  const before = structuredClone(battle.state);
  const preview = battle.previewWave();
  assert.deepEqual(battle.state,before);
  assert.deepEqual(preview.groups,[{type:'drifter',count:8},{type:'runner',count:3}]);
  assert.deepEqual(preview.routeCounts,[{routeId:'upper',count:4},{routeId:'lower',count:7}]);
  assert.equal(preview.wave,1);
  assert.equal(preview.total,11);
  assert.equal(preview.boss,false);
  assert.equal(preview.bossPhaseCount,0);
  assert(preview.firstSpawnAt>0&&preview.lastSpawnAt>preview.firstSpawnAt);
  assert.equal(battle.previewWave(0),null);
  assert.equal(battle.previewWave(2.3),null);
  assert.equal(battle.previewWave(5),null);
  assert.throws(()=>preview.groups[0].count=100, TypeError);
  assert.throws(()=>preview.routeCounts.push({routeId:'other',count:5}), TypeError);
  assert.equal(battle.previewWave(),preview);
});

test('spawn count, roles and route pressure match preview exactly under real combat clock', () => {
  const battle=createSliceBattle({mapId:'split_docks',difficultyId:'veteran'});
  const preview=battle.previewWave();
  battle.startWave();
  for(let t=0;t<preview.lastSpawnAt+.15;t+=.05) battle.tick(.05);
  const s=battle.state;
  assert.equal(s.phase,'wave');
  assert.equal(s.waveTotal,preview.total);
  assert.equal(s.waveSpawned,preview.total);
  assert.deepEqual(preview.routeCounts.map(route=>s.enemies.filter(e=>e.routeId===route.routeId).length),
    preview.routeCounts.map(route=>route.count));
  assert.deepEqual(preview.groups.map(group=>s.enemies.filter(e=>e.type===group.type).length),
    preview.groups.map(group=>group.count));
});

test('default preview advances between waves and forecasts the final two-phase boss', () => {
  const battle=createSliceBattle({mapId:'harbor'});
  const boss = battle.previewWave(4);
  assert.equal(boss.boss,true);
  assert.equal(boss.bossPhaseCount,2);
  assert.equal(boss.groups.filter(group=>group.type==='boss')[0].count,1);
  assert.equal(boss.total,18);
  battle.startWave();
  for(let i=0;i<600&&battle.state.phase==='wave';i++) battle.tick(.05);
  assert.equal(battle.state.phase,'prepare');
  assert.equal(battle.state.wave,2);
  assert.equal(battle.previewWave().wave,2);
  assert.equal(battle.previewWave().total,16);
  assert.equal(battle.previewWave(4),boss);
});

test('a 2x presentation clock preserves 1x tick outcomes, and pausing uses no simulation time', () => {
  const real=createSliceBattle(), fast=createSliceBattle();
  for(const b of [real,fast]){
    assert(b.deploy('beacon',480,213).ok);
    assert(b.deploy('anchor',530,330).ok);
    b.startWave();
  }
  for(let i=0;i<360;i++) real.tick(1/60);    // 6 real seconds at 1x
  for(let i=0;i<180;i++) fast.tick(2/60);    // 3 real seconds at 2x
  assert.deepEqual(real.state,fast.state);
  const snapshot=structuredClone(fast.state);
  for(let i=0;i<360;i++) fast.tick(0);      // no battle time elapses during pause
  assert.deepEqual(fast.state,snapshot);
});

test('Keelmark rejects prep, missing/unsupported units, partial charge and double activation', () => {
  const b=createSliceBattle(),s=b.state;
  const beacon=b.deploy('beacon',748,470),anchor=b.deploy('anchor',530,330);
  assert(beacon.ok&&anchor.ok);
  assert.equal(b.activateSkill(beacon.unitId).code,'phase');
  b.tick(60);
  assert.equal(s.units[0].skillCharge,0);
  b.startWave();
  assert.equal(b.activateSkill(-1).code,'unit');
  assert.equal(b.activateSkill(anchor.unitId).code,'skill');
  assert.equal(b.activateSkill(beacon.unitId).code,'charge');
  for(let i=0;i<89;i++) b.tick(.1);
  assert(s.units[0].skillCharge>.98&&s.units[0].skillCharge<1);
  assert.equal(b.activateSkill(beacon.unitId).code,'charge');
  b.tick(.1);
  const boost=b.activateSkill(beacon.unitId);
  assert.deepEqual(boost,{ok:true,unitId:beacon.unitId,skillId:'keelmark',duration:5});
  assert.equal(s.units[0].skillCharge,0);
  assert.equal(s.units[0].skillRemaining,5);
  assert.equal(b.activateSkill(beacon.unitId).code,'active');
  b.tick(0);
  assert.equal(s.units[0].skillRemaining,5);
  assert(b.retreat(beacon.unitId).ok);
  assert.equal(b.activateSkill(beacon.unitId).code,'unit');
});

test('Keelmark changes actual damage and kills earlier, expires and starts a fresh recharge', () => {
  function run(enabled) {
    const b=createSliceBattle(),s=b.state;
    const beacon=b.deploy('beacon',748,470);
    b.deploy('anchor',530,330);
    b.startWave();
    for(let i=0;i<90;i++) b.tick(.1);
    if(enabled) assert(b.activateSkill(beacon.unitId).ok);
    for(let i=0;i<55;i++) b.tick(.1);
    return { b,s,unit:s.units.find(u=>u.id===beacon.unitId),unitId:beacon.unitId };
  }
  const baseline=run(false), burst=run(true);
  const firstBurst=burst.s.events.find(e=>e.type==='shot'&&e.unitId===burst.unitId&&e.damage>57);
  assert(firstBurst);
  assert.equal(firstBurst.skillId,'keelmark');
  const ordinary=baseline.s.events.find(e=>e.type==='shot'&&e.enemyId===firstBurst.enemyId&&e.time===firstBurst.time);
  assert.equal(ordinary.damage,57);
  assert.equal(firstBurst.damage,74);      // Full drifter HP; boosted damage does not overshoot.
  const earlyKill=burst.s.events.find(e=>e.type==='kill'&&e.enemyId===firstBurst.enemyId);
  const laterKill=baseline.s.events.find(e=>e.type==='kill'&&e.enemyId===firstBurst.enemyId);
  assert.equal(earlyKill.time,firstBurst.time);
  assert(earlyKill.time<laterKill.time);
  assert.equal(burst.s.events.find(e=>e.type==='skill-start').time,9);
  assert.equal(burst.s.events.find(e=>e.type==='skill-end').time,14);
  assert.equal(burst.unit.skillRemaining,0);
  assert(burst.unit.skillCharge>0&&burst.unit.skillCharge<.07);
  assert.equal(burst.b.activateSkill(burst.unitId).code,'charge');
  assert(burst.s.events.some(e=>e.type==='shot'&&e.unitId===burst.unitId&&e.time>14&&e.skillId===null));
});
