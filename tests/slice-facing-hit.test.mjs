import assert from 'node:assert/strict';
import test from 'node:test';
import { createSliceBattle } from '../src/slice-sim.js';

const TICK = 1/60;

test('a real lane target crosses Breakwater, then a real replacement turns him back', () => {
  const battle=createSliceBattle(),s=battle.state;
  assert(battle.deploy('anchor',25,177).ok);
  const [unit]=s.units;
  assert.equal(unit.facing,1);
  assert.equal(unit.targetId,null);
  assert(battle.startWave().ok);
  let left,center,right,back,idleAfter;
  for(let i=0;i<600;i++){
    const previous=unit.facing;
    battle.tick(TICK);
    const sample={id:unit.targetId,x:unit.targetX,facing:unit.facing,time:s.time};
    if(unit.targetId===null) {
      assert.equal(unit.targetX,null);
      assert.equal(unit.targetY,null);
      assert.equal(unit.facing,previous,'no enemy must not reset or flip stance');
      if(back) idleAfter=sample;
      continue;
    }
    // Null/coords refer to the end of this tick, never a dead/escaped snapshot.
    const tracked=s.enemies.find(e=>e.id===unit.targetId);
    assert(tracked&&tracked.hp>0);
    assert.equal(tracked.x,unit.targetX);
    assert.equal(tracked.y,unit.targetY);
    assert(Math.hypot(tracked.x-unit.x,tracked.y-unit.y)<unit.range+tracked.radius*.42+1e-6);
    if(!left&&sample.facing===-1) left=sample;
    if(left&&unit.targetId===left.id&&unit.targetX>unit.x&&unit.targetX<unit.x+6) {
      assert.equal(unit.facing,-1,'sub-six-pixel crossing is in the hysteresis band');
      center=sample;
    }
    if(!right&&left&&sample.id===left.id&&sample.facing===1&&sample.x>unit.x+6) right=sample;
    if(!back&&right&&sample.id!==right.id&&sample.facing===-1&&sample.x<unit.x-6) back=sample;
  }
  assert(left&&center&&right&&back&&idleAfter);
  assert(left.time<center.time&&center.time<right.time&&right.time<back.time);
  assert.equal(left.id,right.id,'a different target could not explain the body crossing');
  assert.notEqual(left.id,back.id,'the later flip is from a real target replacement');
  console.log(JSON.stringify({left,center,right,back,idleAfter}));
});

test('real Controller impacts expose exact hit locations, damaging only in-radius recipients', () => {
  const battle=createSliceBattle({mapId:'split_docks'}),s=battle.state;
  assert(battle.deploy('weaver',470,205).ok);
  battle.startWave();
  let multi,noEnemyFrame,last=0;
  for(let i=0;i<1000&&s.phase==='wave';i++){
    const before=new Map(s.enemies.map(e=>[e.id,{x:e.x,y:e.y,hp:e.hp}]));
    const inactive=s.units.every(u=>u.targetId===null);
    battle.tick(TICK);
    const events=s.events.filter(e=>e.id>last);
    last=s.events.at(-1)?.id ?? last;
    if(inactive&&s.units.every(u=>u.targetId===null)&&!s.enemies.length) {
      assert(!events.some(e=>e.type==='shot'),'idle frames must not emit simulated misses');
      noEnemyFrame=true;
    }
    for(const shot of events.filter(e=>e.type==='shot')){
      assert.equal(shot.operatorId,'weaver');
      assert(shot.hits.length>=1);
      const direct=shot.hits.find(hit=>hit.enemyId===shot.enemyId);
      assert.equal(direct.damage,shot.damage);
      assert.deepEqual([direct.x,direct.y],[shot.targetX,shot.targetY]);
      for(const hit of shot.hits) {
        assert(Math.hypot(hit.x-shot.targetX,hit.y-shot.targetY)<=shot.splash+1e-6);
        const old=before.get(hit.enemyId), remaining=s.enemies.find(e=>e.id===hit.enemyId);
        assert(old);
        assert.deepEqual([hit.x,hit.y],[old.x,old.y]);
        assert(Math.abs(old.hp-(remaining?.hp??0)-hit.damage)<1e-5);
        assert.equal(hit.killed,!remaining);
        assert.equal(hit.slowRemaining,hit.killed ? 0 : .92);
        assert.equal(hit.slowFactor,hit.killed ? 1 : .57);
      }
      if(shot.hits.length>1) multi=shot;
    }
  }
  assert(noEnemyFrame&&multi);
  assert(multi.hits.some(hit=>hit.enemyId!==multi.enemyId));
  console.log(JSON.stringify({splashRecipients:multi.hits.length,impactTime:multi.time}));
});

test('Keelmark marks only real Far Lantern impacts and never invents slow', () => {
  const b=createSliceBattle(),s=b.state;
  const beacon=b.deploy('beacon',748,470);
  b.deploy('anchor',530,330);
  b.startWave();
  for(let i=0;i<90;i++) b.tick(.1);
  assert(b.activateSkill(beacon.unitId).ok);
  for(let i=0;i<51;i++) b.tick(.1);
  const burst=s.events.filter(e=>e.type==='shot'&&e.skillId==='keelmark');
  assert(burst.length>0);
  for(const shot of burst){
    assert.equal(shot.unitId,beacon.unitId);
    assert.equal(shot.hits.length,1);
    assert.equal(shot.hits[0].damage,shot.damage);
    assert.equal(shot.hits[0].enemyId,shot.enemyId);
    assert.equal(shot.hits[0].slowRemaining,0);
    assert.equal(shot.hits[0].slowFactor,1);
    assert([1,-1].includes(shot.facing));
  }
  assert(burst.some(e=>e.hits[0].killed));
});
