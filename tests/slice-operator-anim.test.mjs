import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOperatorPoseSampler, operatorBodyPoint, paintOperatorBody, poseForOperatorShot } from '../src/slice-operator-anim.js';
import { createSliceBattle } from '../src/slice-sim.js';

const unit=(operatorId,options={})=>({id:10,operatorId,x:410,y:260,facing:1,range:139,...options});
const shot=(operatorId,options={})=>({type:'shot',unitId:10,operatorId,time:7,x:410,y:260,targetX:526,targetY:275,...options});
function context(){
 let depth=0;
 const calls=[];
 const add=name=>(...args)=>calls.push([name,...args]);
 const ctx={ save(){depth++;calls.push(['save']);},restore(){depth--;calls.push(['restore']);},
   translate:add('translate'),scale:add('scale'),transform:add('transform'),drawImage:add('image') };
 return {ctx,calls,balance:()=>depth};
}
const image={complete:true,naturalWidth:182,naturalHeight:242};
test('guard crouches/lunges, marksman recoils, and controller lifts the actual body',()=>{
 const anchor=poseForOperatorShot(shot('anchor'),unit('anchor'),7.054);
 const beacon=poseForOperatorShot(shot('beacon'),unit('beacon'),7.03);
 const keel=poseForOperatorShot(shot('beacon',{skillId:'keelmark'}),unit('beacon'),7.03);
 const weaver=poseForOperatorShot(shot('weaver'),unit('weaver'),7.085);
 assert(anchor.lead>10&&anchor.vertical>2&&anchor.lean>2);
 assert(beacon.lead< -3&&beacon.lean<0);
 assert(keel.lead<beacon.lead&&keel.vertical<beacon.vertical);
 assert(weaver.vertical< -7&&weaver.lead>2&&weaver.lean<0);
 for(const pose of [anchor,beacon,keel,weaver]){
   assert.deepEqual(operatorBodyPoint(pose,1,75),{x:0,y:0,stretch:1});
   const top=operatorBodyPoint(pose,0,75);
   assert(Math.abs(top.x)>2||Math.abs(top.y+75)>2);
 }
});

test('only the actual shooter poses, in its real direction; stale, future and reduced-motion samples are neutral',()=>{
 const a=shot('anchor',{targetX:275,targetY:281,facing:-1}), other=unit('anchor',{id:23});
 const latest=makeOperatorPoseSampler([a,shot('beacon',{unitId:77}),shot('anchor',{time:99,targetX:100})],7.058);
 assert(latest(unit('anchor')).lead<0);
 assert.equal(latest(other).kind,'idle');
 assert.equal(makeOperatorPoseSampler([a],6.5)(unit('anchor')).kind,'idle');
 assert.equal(makeOperatorPoseSampler([a],7.5)(unit('anchor')).kind,'idle');
 assert.equal(makeOperatorPoseSampler([a],7.058,true)(unit('anchor')).kind,'idle');
 assert.equal(poseForOperatorShot({...a,type:'skill-start'},unit('anchor'),7.058).kind,'idle');
});

test('strips transform real sprite pixels with shared seams and a fixed final feet anchor',()=>{
 const {ctx,calls,balance}=context(),u=unit('anchor',{facing:-1}),e=shot('anchor',{targetX:278,facing:-1});
 const pose=poseForOperatorShot(e,u,7.054),k=Math.min(64/image.naturalWidth,75/image.naturalHeight);
 assert.equal(paintOperatorBody(ctx,image,u,{footY:270,pose,mirror:-1}),true);
 assert.deepEqual(calls.find(x=>x[0]==='translate'),['translate',410,270]);
 const transforms=calls.filter(x=>x[0]==='transform'),draws=calls.filter(x=>x[0]==='image');
 assert.equal(transforms.length,12);
 assert.equal(draws.length,12);
 assert(draws.every(d=>d[1]===image));
 assert(transforms.every(t=>t[1]===-1&&t[4]>.5&&t[4]<1.5));
 for(let i=0;i<transforms.length;i++){
  const [_,,,dx,dy,x,y]=transforms[i],h=draws[i][9];
  const endX=x+dx*h, endY=y+dy*h;
  if(i===transforms.length-1){assert(Math.abs(endX)<1e-9&&Math.abs(endY)<1e-9,'feet exactly planted');}
  else{assert(Math.abs(endX-transforms[i+1][5])<1e-9&&Math.abs(endY-transforms[i+1][6])<1e-9,'shared band edge');}
 }
 assert.equal(balance(),0);
 const idle=context();
 assert.equal(paintOperatorBody(idle.ctx,image,u,{footY:270,mirror:-1}),true);
 assert.equal(idle.calls.filter(c=>c[0]==='image').length,1);
 assert.deepEqual(idle.calls.find(c=>c[0]==='scale'),['scale',-1,1]);
 assert.equal(idle.calls.find(c=>c[0]==='image')[3],-(image.naturalHeight*k));
 assert.equal(idle.balance(),0);
});

test('decoded art failures return false and restore the transform for the legacy marker',()=>{
 const t=context(),u=unit('weaver');
 assert.equal(paintOperatorBody(t.ctx,{complete:false},u),false);
 assert.equal(t.calls.length,0);
 const pose=poseForOperatorShot(shot('weaver'),u,7.05);
 t.ctx.drawImage=()=>{throw Error('decode invalidated')};
 assert.equal(paintOperatorBody(t.ctx,image,u,{pose}),false);
 assert.equal(t.balance(),0);
});

test('simulated routed attacks produce per-unit visible poses without any new combat events',()=>{
 const game=createSliceBattle({mapId:'split_docks',difficultyId:'standard'}), {state}=game;
 const points=[['beacon',470,205],['anchor',529,319],['beacon',748,242],['weaver',580,207],
  ['anchor',454,320],['beacon',829,400],['weaver',620,334],['anchor',698,365],['weaver',320,252]];
 const seen=new Set(), want=['anchor','beacon','weaver','keelmark'];
 let last=0;
 for(let i=0;i<1800&&seen.size<4;i++){
  for(const p of points)game.deploy(...p);
  if(state.phase==='prepare')game.startWave();
  for(const u of state.units)if(u.skillCharge>=1&&!u.skillRemaining)game.activateSkill(u.id);
  game.tick(.10);
  for(const e of state.events){
   if(e.id<=last)continue;
   last=e.id;
   if(e.type!=='shot')continue;
   const u=state.units.find(u=>u.id===e.unitId)??{id:e.unitId,operatorId:e.operatorId,facing:e.facing,x:e.x,y:e.y};
   const count=state.events.length;
   const p=makeOperatorPoseSampler([e],e.time+.046)(u);
   assert.equal(p.kind,e.skillId==='keelmark'?'keelmark':e.operatorId);
   assert.notDeepEqual(operatorBodyPoint(p,.22,75),{x:0,y:-75*(1-.22),stretch:1});
   assert.equal(state.events.length,count);
   seen.add(p.kind);
  }
 }
 assert.deepEqual([...seen].sort(),want.sort());
});
