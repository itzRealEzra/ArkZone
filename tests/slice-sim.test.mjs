import test from 'node:test';
import assert from 'node:assert/strict';
import { createSliceBattle } from '../src/slice-sim.js';
import { MAPS, DIFFICULTIES, OPERATORS, ENEMIES, WORLD } from '../src/slice-data.js';

const PLANS = {
  harbor: [
    ['beacon',480,213],['anchor',530,330],['weaver',575,213],['beacon',760,330],
    ['anchor',440,321],['weaver',635,240],['beacon',820,346],['anchor',686,299],
    ['weaver',330,159],['beacon',690,470],['anchor',390,222]
  ],
  split_docks: [
    ['beacon',470,205],['anchor',529,319],['beacon',748,242],['weaver',580,207],
    ['anchor',454,320],['beacon',829,400],['weaver',620,334],['anchor',698,365],
    ['weaver',320,252],['anchor',380,351]
  ]
};

function play(mapId,difficultyId,deploy=true) {
  const battle=createSliceBattle({ mapId,difficultyId });
  const s=battle.state;
  let lastEvent=0,maxUnits=0;
  const seen={ events:[],waves:[],routes:new Set(),operatorIds:new Set() };
  function record(){
    for(const e of s.events) if(e.id>lastEvent) { seen.events.push(e); lastEvent=e.id; }
    for(const e of s.enemies) { seen.routes.add(e.routeId); }
    for(const u of s.units) seen.operatorIds.add(u.operatorId);
    maxUnits=Math.max(maxUnits,s.units.length);
  }
  function grow(){
    if(!deploy) return;
    for(const point of PLANS[mapId]) {
      if(s.units.some(u=>u.x===point[1]&&u.y===point[2])) continue;
      const check=battle.placement(...point);
      if(check.code==='dp'||check.code==='limit') return;
      if(check.ok) assert(battle.deploy(...point).ok);
    }
  }
  for(let i=0;i<4800&&!['won','lost'].includes(s.phase);i++){
    if(s.phase==='prepare'){grow();seen.waves.push(s.wave);assert(battle.startWave().ok);}
    else {
      if(i%10===0&&!s.telegraph) grow();
      battle.tick(.05);
    }
    record();
    assert(s.dp>=-1e-7&&s.dp<=s.maxDp+1e-7);
    assert(s.units.length<=s.unitCap);
  }
  return { battle,s,seen,maxUnits };
}

test('catalog defines a 960×540 board, routed obstacles and three meaningfully different roles', () => {
  assert.deepEqual([WORLD.width,WORLD.height],[960,540]);
  assert.equal(MAPS.harbor.paths.length,1);
  assert.equal(MAPS.split_docks.paths.length,2);
  for(const m of Object.values(MAPS)) {
    assert.equal(m.waves.length,4);
    assert(m.obstacles.length>=3);
    assert(m.waves[3].some(g=>g.type==='boss'));
  }
  assert(OPERATORS.beacon.range>OPERATORS.anchor.range);
  assert(OPERATORS.anchor.hp>OPERATORS.beacon.hp);
  assert(OPERATORS.weaver.splash>0&&OPERATORS.weaver.slowFactor<1);
  assert(DIFFICULTIES.veteran.maxIntegrity<DIFFICULTIES.standard.maxIntegrity);
  assert(ENEMIES.runner.speed>ENEMIES.drifter.speed);
});

test('placement is free-coordinate and transactional, excluding route, obstacles and shoulders', () => {
  const b=createSliceBattle();
  const s=b.state;
  for(const [x,y,code] of [[-1,22,'bounds'],[480,270,'track'],[120,239,'obstacle'],[Infinity,230,'bounds']]) {
    assert.equal(b.placement('anchor',x,y).code,code);
    assert.equal(b.deploy('anchor',x,y).code,code);
    assert.equal(s.dp,24);
  }
  const first=b.deploy('anchor',480.375,206.125);
  assert(first.ok);
  assert.equal(s.units[0].x,480.375);
  assert.equal(s.units[0].y,206.125);
  assert.equal(s.units[0].range,OPERATORS.anchor.range);
  assert.equal(b.deploy('beacon',490,207).code,'overlap');
  assert.equal(s.dp,14);
  assert(b.deploy('weaver',529,327).ok);
  assert.equal(s.dp,1);
  assert.equal(b.deploy('beacon',720,312).code,'dp');
  const back=b.retreat(first.unitId);
  assert.equal(back.refund,4);
  assert.equal(s.dp,5);
  assert.equal(b.retreat(first.unitId).code,'unit');
  assert.equal(s.stats.retreats,1);
  assert.equal(s.stats.spent,23);
});

test('selection validates the squad and difficulties, then deploy/retreat stays enabled during combat', () => {
  assert.throws(()=>createSliceBattle({ rosterIds:[] }), RangeError);
  assert.throws(()=>createSliceBattle({ rosterIds:['anchor','anchor'] }), RangeError);
  assert.throws(()=>createSliceBattle({ mapId:'__proto__' }), RangeError);
  assert.throws(()=>createSliceBattle({ difficultyId:'impossible' }), RangeError);
  const b=createSliceBattle({ rosterIds:['anchor'] });
  assert.equal(b.deploy('beacon',480,211).code,'roster');
  assert(b.startWave().ok);
  assert.equal(b.startWave().code,'phase');
  const unit=b.deploy('anchor',480,208);
  assert(unit.ok);
  assert(b.retreat(unit.unitId).ok);
});

test('fixed-step motion/DP is deterministic at 10 or 60 calls per second; prep does not farm DP', () => {
  const a=createSliceBattle(), b=createSliceBattle();
  a.tick(100);
  assert.equal(a.state.time,0);
  assert.equal(a.state.dp,24);
  for(const sim of [a,b]) {
    assert(sim.deploy('anchor',480,213).ok);
    assert(sim.startWave().ok);
  }
  for(let i=0;i<40;i++) a.tick(.1);
  for(let i=0;i<240;i++) b.tick(1/60);
  assert.deepEqual(a.state,b.state);
  assert(a.state.waveSpawned>0);
  assert(a.state.dp>14);
  const t=a.state.time;
  a.tick(NaN);a.tick(-1);
  assert.equal(a.state.time,t);
});

for(const mapId of Object.keys(MAPS)) for(const difficultyId of Object.keys(DIFFICULTIES)) {
  test(`playthrough: ${mapId}/${difficultyId} beats all waves and both boss phases`, () => {
    const { s,seen,maxUnits }=play(mapId,difficultyId);
    assert.equal(s.phase,'won');
    assert.equal(s.outcomeReason,'quay-secured');
    assert.deepEqual(seen.waves,[1,2,3,4]);
    assert.equal(s.stats.bossPhaseSeen,2);
    assert(s.stats.defeatedBoss);
    assert.equal(s.stats.leaks,0);
    assert.equal(s.integrity,s.maxIntegrity);
    assert.equal(seen.routes.size,MAPS[mapId].paths.length);
    assert.deepEqual([...seen.operatorIds].sort(),['anchor','beacon','weaver']);
    assert(maxUnits>=6&&maxUnits<=s.unitCap);
    assert(seen.events.some(e=>e.type==='boss-phase'&&e.phase===2));
    assert(seen.events.some(e=>e.type==='telegraph'&&e.total>=1.18));
    assert(seen.events.some(e=>e.type==='impact'));
    assert(seen.events.some(e=>e.type==='shot'&&e.splash>0));
    const impact=seen.events.find(e=>e.type==='impact');
    const prior=seen.events.find(e=>e.type==='telegraph'&&e.enemyId===impact.enemyId&&e.time<impact.time);
    assert(prior&&impact.time-prior.time>1.14);
    console.log(JSON.stringify({mapId,difficultyId,waves:seen.waves.length,seconds:s.time,integrity:s.integrity,
      kills:s.stats.kills,leaks:s.stats.leaks,maxUnits,telegraphs:seen.events.filter(e=>e.type==='telegraph').length,
      bossPhase:s.stats.bossPhaseSeen}));
  });
}

test('undefended battle loses, then retry starts an untouched board and roster', () => {
  const { battle,s,seen }=play('harbor','standard',false);
  assert.equal(s.phase,'lost');
  assert.equal(s.integrity,0);
  assert.equal(s.outcomeReason,'integrity-depleted');
  assert(s.stats.leaks>=12);
  assert(seen.events.some(e=>e.type==='battle-end'&&e.phase==='lost'));
  assert.equal(battle.deploy('anchor',480,210).code,'ended');
  const retry=createSliceBattle({mapId:s.mapId,difficultyId:s.difficultyId,rosterIds:s.rosterIds});
  assert.equal(retry.state.phase,'prepare');
  assert.equal(retry.state.wave,1);
  assert.equal(retry.state.dp,24);
  assert.equal(retry.state.integrity,12);
  assert.deepEqual(retry.state.units,[]);
  assert.notEqual(retry.state.rosterIds,s.rosterIds);
  console.log(JSON.stringify({result:'lost',mapId:s.mapId,wave:s.wave,seconds:s.time,leaks:s.stats.leaks}));
});

test('both routes on Twin Sluices are excluded and Veteran spawns stronger, faster units', () => {
  const base=createSliceBattle({mapId:'split_docks'});
  const hard=createSliceBattle({mapId:'split_docks',difficultyId:'veteran'});
  assert.equal(base.placement('anchor',110,110).code,'track');
  assert.equal(base.placement('anchor',110,430).code,'track');
  for(const b of [base,hard]){b.startWave();b.tick(.9);}
  assert(hard.state.enemies[0].hp>base.state.enemies[0].hp);
  assert(hard.state.enemies[0].distance>base.state.enemies[0].distance);
  assert(hard.state.dpRate<base.state.dpRate);
});

test('Harbormaw escaping is a distinct loss even with positive base integrity', () => {
  const b=createSliceBattle({mapId:'split_docks',difficultyId:'veteran'}),s=b.state;
  const wideButShallow=[
    ['beacon',470,205],['anchor',529,319],['weaver',580,207],['beacon',722,260],
    ['anchor',454,320],['weaver',620,334],['beacon',829,400],['anchor',720,378],
    ['weaver',320,252],['anchor',380,351]
  ];
  function grow(){for(const point of wideButShallow) b.deploy(...point);}
  grow();
  for(let i=0;i<4800&&!['won','lost'].includes(s.phase);i++){
    if(s.phase==='prepare'){grow();b.startWave();}
    else {if(i%12===0&&!s.telegraph) grow();b.tick(.05);}
  }
  assert.equal(s.phase,'lost');
  assert.equal(s.outcomeReason,'boss-escaped');
  assert.equal(s.wave,4);
  assert.equal(s.integrity,9);
  assert.equal(s.stats.bossPhaseSeen,2);
  assert.equal(s.stats.defeatedBoss,false);
  assert.equal(s.stats.leaks,1);
  assert(s.events.some(e=>e.type==='boss-escaped'));
  assert(s.events.some(e=>e.type==='battle-end'&&e.reason==='boss-escaped'));
  console.log(JSON.stringify({result:'lost',reason:s.outcomeReason,mapId:s.mapId,
    difficulty:s.difficultyId,wave:s.wave,integrity:s.integrity,seconds:s.time}));
});
