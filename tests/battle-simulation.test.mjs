import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createBattle} from '../src/battle-game.js';

function defend({slots=[],dt=1/60}={}) {
 const events=[], g=createBattle(e=>events.push({type:e.type,wave:e.wave}));
 const state=g.state;
 let place=0,time=0;
 for(;time<100&&['prepare','active'].includes(state.phase);time+=dt){
  while(place<slots.length&&state.energy>=state.deployCost)assert.equal(g.deploy(slots[place++]),true);
  if(state.phase==='prepare')assert.equal(g.start(),true);
  g.tick(dt);
 }
 return {g,state,events,time};
}
test('first placement charges supply and duplicate/invalid pads do not',()=>{
 const g=createBattle(),s=g.state;
 const supply=s.energy;
 assert.equal(g.deploy(-1),false);
 assert.equal(g.select(1),true);
 assert.equal(g.deploy(),true);
 assert.equal(g.deploy(1),false);
 assert.equal(s.units.length,1);
 assert.equal(s.energy,supply-s.deployCost);
});
test('no defenders loses at the beacon, double launch is rejected, Retry resets',()=>{
 const {g,state:s,events}=defend();
 assert.equal(s.phase,'defeat');
 assert.equal(s.core,0);
 assert(events.some(e=>e.type==='leak'));
 assert.equal(g.start(),false);
 assert.equal(g.select(0),false);
 g.reset();
 assert.equal(s.phase,'prepare');
 assert.equal(s.wave,1);
 assert.equal(s.kills,0);
 assert.equal(s.core,s.maxCore);
 assert.equal(g.start(),true);
 assert.equal(g.start(),false);
});
test('adding operators at affordable points clears three waves at mobile and desktop deltas',()=>{
 for(const dt of [1/30,1/60,1/120]){
  const {state:s,events,time}=defend({slots:[0,2,1,3,4,5],dt});
  assert.equal(s.phase,'victory','victory never reached at dt '+dt);
  assert.equal(s.wave,3);
  assert(s.core>0&&s.kills>0&&s.enemies.length===0&&time<85);
  assert.deepEqual(events.filter(e=>e.type==='wave').map(e=>e.wave),[1,2,3]);
  for(const type of ['deploy','shot','hit','victory'])assert(events.some(e=>e.type===type),type+' not emitted');
 }
});
