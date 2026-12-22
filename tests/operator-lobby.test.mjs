import assert from 'node:assert/strict';
import {test} from 'node:test';
import { OPERATORS } from '../src/slice-data.js';
import { createLobbyOperatorPreference, localPreferenceStorage, LOBBY_OPERATOR_KEY, starterOwnedIds, operatorArtURL } from '../src/lobby-operator.js';
import { portraitFit, portraitPose } from '../src/operator-portrait.js';

function storage(value){
 const data=new Map(value===undefined?[]:[[LOBBY_OPERATOR_KEY,value]]);
 return {data,getItem:key=>data.get(key)??null,setItem:(key,next)=>data.set(key,next)};
}
test('all three original starters are owned once and retain battle IDs, stats and same-unit art paths',()=>{
 assert.deepEqual(starterOwnedIds,['anchor','beacon','weaver']);
 assert.deepEqual(starterOwnedIds.map(id=>[OPERATORS[id].id,OPERATORS[id].name,OPERATORS[id].cost,OPERATORS[id].range]),[
  ['anchor','Breakwater',10,139],['beacon','Far Lantern',12,222],['weaver','Thread Ferry',13,171]
 ]);
 const versions={"anchor":["d4442cc6f284","b929bca98f73"],"beacon":["61013621a528","e4d3d16fbbce"],"weaver":["60048a508ba0","c1daa4482216"]};
 for(const id of starterOwnedIds){
  const a=OPERATORS[id];
  assert.equal(a.portrait,`assets/operators/${id}-portrait-${versions[id][0]}.webp`);
  assert.equal(a.asset,`assets/operators/${id}-chibi-${versions[id][1]}.webp`);
  assert.equal(operatorArtURL(a.portrait,'./','https://itzrealezra.github.io/ArkZone/'),
    `https://itzrealezra.github.io/ArkZone/assets/operators/${id}-portrait-${versions[id][0]}.webp`);
 }
 assert.throws(()=>operatorArtURL('https://images.example.com/weaver-portrait.webp','./','https://itzrealezra.github.io/ArkZone/'));
 assert.throws(()=>operatorArtURL('assets/operators/../weaver-portrait.webp','./','https://itzrealezra.github.io/ArkZone/'));
});
test('selection persisted across new profiles; invalid and nonowned IDs cannot become selected',()=>{
 const disk=storage('unexpected');
 const p=createLobbyOperatorPreference(disk);
 assert.equal(p.id,'anchor');assert.equal(disk.data.get(LOBBY_OPERATOR_KEY),'anchor');
 assert(p.select('weaver'));assert.equal(createLobbyOperatorPreference(disk).id,'weaver');
 assert(!p.select('__proto__'));assert(!p.select('boss'));assert.equal(p.id,'weaver');
 const restricted=createLobbyOperatorPreference(disk,['beacon']);
 assert.equal(restricted.id,'beacon');assert(!restricted.select('weaver'));assert(restricted.owns('beacon'));
 assert.equal(disk.data.get(LOBBY_OPERATOR_KEY),'beacon');
});
test('the session remains usable when storage getters or writes are denied',()=>{
 const win={get localStorage(){throw Error('blocked');}};
 assert.equal(localPreferenceStorage(win),null);
 const p=createLobbyOperatorPreference({getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}});
 assert.equal(p.id,'anchor');assert(p.select('beacon'));assert.equal(p.operator.name,'Far Lantern');
});
test('GPU and Canvas shared portrait size preserves silhouette, fit and neutral reduced-motion pose',()=>{
 for(const [w,h] of [[696,857],[398,323],[404,344]]){
   const fit=portraitFit(w,h,525,930);
   assert(Math.abs(fit.w/fit.h-525/930)<1e-8);
   assert(fit.w+2*fit.pad<=w+1e-8 && fit.h+2*fit.pad<=h+1e-8);
 }
 assert.deepEqual(portraitPose(28,true),{width:1,height:1,tilt:0,drift:0});
 assert.notDeepEqual(portraitPose(.5),portraitPose(1.5));
});
