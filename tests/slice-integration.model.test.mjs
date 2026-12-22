import test from 'node:test';
import assert from 'node:assert/strict';
import { createSliceBattle } from '../src/slice-sim.js';
import { DIFFICULTIES, MAPS, OPERATORS } from '../src/slice-data.js';

const OPENERS = [['anchor',439,316],['weaver',541,192]];
const WAVE_REINFORCEMENTS = [['anchor',606,329],['anchor',748,397],['beacon',706,351],['beacon',847,405],['weaver',789,263]];
function pack(s) { return {dp:s.dp,units:s.units.length,spent:s.stats.spent,phase:s.phase}; }
function run(allow, input={}, budget=130){
  const battle=createSliceBattle(input), state=battle.state;
  const events=[], entries=[]; let last=0;
  function read(){for(const e of state.events)if(e.id>last){events.push(e);last=e.id;}}
  for(let i=0;i<budget*8&&!['won','lost'].includes(state.phase);i++){
    for(const op of allow){
      const result=battle.deploy(...op);
      if(result.ok) entries.push({wave:state.wave,time:state.time,placement:op});
    }
    if(state.phase==='prepare') assert.equal(battle.startWave().ok,true);
    read();battle.tick(.125);read();
  }
  return {state,events,entries};
}
test('deployment preserves free fractional coordinates and actual operator ranges',()=>{
  const b=createSliceBattle({mapId:'split_docks'});
  const chosen=[['anchor',439.28,316.61],['weaver',541.27,192.83]];
  for (const [id,x,y] of chosen) {
    const p=b.placement(id,x,y);assert.equal(p.ok,true);
    assert.deepEqual([p.x,p.y,p.range],[x,y,OPERATORS[id].range]);
    assert.equal(b.deploy(id,x,y).ok,true);
    const unit=b.state.units.at(-1);
    assert.deepEqual([unit.x,unit.y,unit.range],[x,y,OPERATORS[id].range]);
  }
  assert.deepEqual(pack(b.state),{dp:1,units:2,spent:23,phase:'prepare'});
});
test('blocked paths, obstacles, edges, excluded operator, overlap and low DP do not debit resources',()=>{
  const b=createSliceBattle({mapId:'split_docks',rosterIds:['anchor','beacon']});
  assert.equal(b.deploy('anchor',439,316).ok,true);
  for(const [id,x,y,reason] of [
    ['anchor',520,260,'track'],['beacon',151,248,'obstacle'],['anchor',-1,75,'bounds'],
    ['weaver',541,192,'roster'],['anchor',440.3,316.9,'overlap']
  ]){
    const before=pack(b.state);const result=b.deploy(id,x,y);assert.equal(result.ok,false);
    assert.equal(result.code,reason);assert.deepEqual(pack(b.state),before);
  }
  assert.equal(b.deploy('beacon',847,405).ok,true);
  const before=pack(b.state);
  assert.equal(b.deploy('anchor',748,397).code,'dp'); assert.deepEqual(pack(b.state),before);
});
test('all four waves, authored two-route Standard scenario, actual boss defeat and clean result',()=>{
  const r=run([...OPENERS,...WAVE_REINFORCEMENTS],{mapId:'split_docks',difficultyId:'standard'});
  assert.deepEqual(r.events.filter(e=>e.type==='wave-start').map(e=>e.wave),[1,2,3,4]);
  assert.deepEqual(r.events.filter(e=>e.type==='wave-clear').map(e=>e.wave),[1,2,3,4]);
  assert.ok(r.events.some(e=>e.type==='spawn'&&e.enemyType==='boss'));
  assert.ok(r.events.some(e=>e.type==='boss-phase'&&e.phase===2));
  assert.ok(r.events.some(e=>e.type==='telegraph'&&e.radius>=68));
  assert.ok(r.events.some(e=>e.type==='impact'));
  assert.ok(r.events.some(e=>e.type==='kill'&&e.enemyType==='boss'));
  assert.equal(r.state.stats.defeatedBoss,true);
  assert.equal(r.state.phase,'won'); assert.equal(r.state.integrity,12);
  assert.deepEqual(r.events.filter(e=>e.type==='battle-end').map(e=>e.phase),['won']);
});
test('an undefended Veteran lane loses from actual leaks; retry factory resets campaign state',()=>{
  const trial=run([],{mapId:'harbor',difficultyId:'veteran'});
  assert.equal(trial.state.phase,'lost'); assert.equal(trial.state.integrity,0);
  assert.ok(trial.events.filter(e=>e.type==='leak').length>=4);
  assert.deepEqual(trial.events.filter(e=>e.type==='battle-end').map(e=>e.phase),['lost']);
  const fresh=createSliceBattle({mapId:'harbor',difficultyId:'veteran',rosterIds:['beacon']});
  assert.equal(fresh.state.phase,'prepare');assert.equal(fresh.state.wave,1);
  assert.equal(fresh.state.dp,DIFFICULTIES.veteran.startDp);
  assert.equal(fresh.state.integrity,DIFFICULTIES.veteran.maxIntegrity);
  assert.deepEqual(fresh.state.rosterIds,['beacon']);assert.deepEqual(fresh.state.units,[]);
  assert.deepEqual(fresh.state.enemies,[]);assert.deepEqual(fresh.state.events,[]);
});
test('mission configuration rejects unknown maps, tiers, and duplicate or empty rosters',()=>{
  assert.notDeepEqual(Object.values(MAPS).map(m=>m.paths.length),[1,1]);
  assert.throws(()=>createSliceBattle({mapId:'does_not_exist'}),RangeError);
  assert.throws(()=>createSliceBattle({difficultyId:'does_not_exist'}),RangeError);
  assert.throws(()=>createSliceBattle({rosterIds:[]}),RangeError);
  assert.throws(()=>createSliceBattle({rosterIds:['anchor','anchor']}),RangeError);
});
test('a Harbormaw escape is a loss even when relay integrity remains positive',()=>{
  const r=run([
    ['anchor',208,182],['weaver',432,206],['anchor',556,337],['anchor',725,471],
    ['beacon',848,344],['weaver',794,471]
  ],{mapId:'harbor',difficultyId:'standard'},160);
  assert.ok(r.state.integrity>0);
  assert.equal(r.state.stats.defeatedBoss,false);
  assert.ok(r.events.some(e=>e.type==='boss-escaped'));
  assert.equal(r.state.phase,'lost');
  assert.equal(r.events.find(e=>e.type==='battle-end')?.reason,'boss-escaped');
});
