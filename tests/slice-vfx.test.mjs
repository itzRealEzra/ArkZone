import assert from 'node:assert/strict';
import test from 'node:test';
import { paintOperatorVfx } from '../src/slice-vfx.js';

function painter() {
  const trace=[];
  const ctx={
    path:[],globalAlpha:1,strokeStyle:'',fillStyle:'',lineWidth:1,
    save(){trace.push({type:'save'});},
    restore(){trace.push({type:'restore'});},
    beginPath(){this.path=[];},
    moveTo(...m){this.path.push(['move',...m]);},
    lineTo(...m){this.path.push(['line',...m]);},
    bezierCurveTo(...m){this.path.push(['curve',...m]);},
    closePath(){this.path.push(['close']);},
    arc(...m){this.path.push(['arc',...m]);},
    rect(...m){this.path.push(['rect',...m]);},
    clip(){trace.push({type:'clip',path:[...this.path]});},
    setLineDash(){},
    fill(){trace.push({type:'fill',path:[...this.path],alpha:this.globalAlpha,color:this.fillStyle});},
    stroke(){trace.push({type:'stroke',path:[...this.path],alpha:this.globalAlpha,color:this.strokeStyle,width:this.lineWidth});}
  };
  return {ctx,trace};
}
const shot=(op,extras={})=>({id:7,type:'shot',operatorId:op,time:12,x:411,y:225,targetX:535,targetY:252,
  enemyId:9,damage:42,...extras});
const world={width:960,height:540};
function snapshot(e,now=12.05,opts=world) {
  const {ctx,trace}=painter(), count=paintOperatorVfx(ctx,[e],now,opts);
  return {trace,count};
}
const drawing=lines=>lines.filter(x=>x.type==='fill'||x.type==='stroke');
const path=(lines,part)=>drawing(lines).map(x=>x.path).flat().filter(y=>y[0]===part);
const arcAt=(lines,x,y)=>path(lines,'arc').filter(a=>a[1]===x&&a[2]===y);

test('guard reads the actual target but draws angled cut and local sparks, no beam',()=>{
  const e=shot('anchor');
  const {trace,count}=snapshot(e);
  assert.equal(count,1);
  assert(trace.some(x=>x.type==='clip'&&x.path[0].slice(1).join()===['0','0','960','540'].join()));
  const swings=arcAt(trace,e.x,e.y);
  assert(swings.length>=3);
  assert(swings.every(a=>a[4]!==0 && a[5]-a[4]<Math.PI));
  assert(arcAt(trace,e.targetX,e.targetY).length>0);
  assert(!drawing(trace).some(x=>x.path.some(p=>p.join()===['move',e.x,e.y].join())&&
    x.path.some(p=>p.join()===['line',e.targetX,e.targetY].join())));
  assert(trace.at(-1).type==='restore');
});

test('Far Lantern one exact normal tracer and charged double rail/core anchored to the event',()=>{
  const e=shot('beacon'), normal=snapshot(e).trace, charged=snapshot({...e,skillId:'keelmark'}).trace;
  const from=['move',e.x,e.y].join(),to=['line',e.targetX,e.targetY].join();
  assert(drawing(normal).some(x=>x.path[0].join()===from&&x.path[1].join()===to));
  assert(drawing(charged).some(x=>x.path[0].join()===from&&x.path[1].join()===to));
  assert(drawing(charged).some(x=>x.width===1.5&&x.path.length===2&&x.path[0].join()!==from));
  assert(arcAt(charged,e.targetX,e.targetY).length>arcAt(normal,e.targetX,e.targetY).length);
  const moved={...e,x:630,y:350,targetX:538,targetY:320,facing:-1};
  const reversed=drawing(snapshot(moved).trace);
  assert(reversed.some(x=>x.path[0].join()===['move',630,350].join()&&x.path[1].join()===['line',538,320].join()));
});

test('Thread Ferry tethers the exact hit and ink rings only surviving enemies actually slowed',()=>{
  const hit={enemyId:9,x:535,y:252,slowRemaining:.92,killed:false};
  const collateral={enemyId:10,x:550,y:283,slowRemaining:.92,killed:false};
  const missOrKill={enemyId:11,x:501,y:285,slowRemaining:0,killed:true};
  const e=shot('weaver',{hits:[hit,collateral,missOrKill]});
  const {trace}=snapshot(e);
  assert(path(trace,'curve').some(x=>x.at(-2)===535&&x.at(-1)===252));
  assert(arcAt(trace,535,252).length>=1);
  assert(arcAt(trace,550,283).length>=1);
  assert(!arcAt(trace,501,285).length);
  assert(!arcAt(snapshot({...e,hits:[]}).trace,550,283).length);
});

test('expiry, reset, invalid events and separate boss/charge records never draw phantom attacks',()=>{
  const {ctx,trace}=painter();
  const events=[shot('anchor'),shot('beacon',{skillId:'keelmark'}),shot('weaver'),
    shot('weaver',{type:'impact'}),shot('boss'),shot('beacon',{type:'skill-start'}),
    shot('anchor',{targetX:Infinity})];
  assert.equal(paintOperatorVfx(ctx,events,13,world),0);
  assert.equal(paintOperatorVfx(ctx,events,0,world),0);
  assert.equal(paintOperatorVfx(ctx,events,12.30,world),2);
  assert(trace.length>0);
  assert.equal(snapshot(shot('anchor'),12.19,{...world,reduceMotion:true}).count,0);
});

test('reduced motion keeps a stable non-flashing impact with no moving beam or blade trail',()=>{
  for(const op of ['anchor','beacon','weaver']){
    const e=shot(op);
    const a=snapshot(e,12.02,{...world,reduceMotion:true}),b=snapshot(e,12.08,{...world,reduceMotion:true});
    assert.deepEqual(path(a.trace,'arc'),path(b.trace,'arc'));
    assert.equal(path(a.trace,'curve').length,0);
    assert.equal(path(a.trace,'line').length,0);
    assert(drawing(b.trace)[0].alpha<drawing(a.trace)[0].alpha);
  }
});

test('deterministic style, world coordinates independent of device hints and bounded concurrency',()=>{
  const e=Object.freeze(shot('anchor'));
  assert.deepEqual(snapshot(e,12.08,{...world,dpr:1}),snapshot(e,12.08,{...world,dpr:3}));
  const {ctx,trace}=painter();
  const swarm=Object.freeze(Array.from({length:90},(_,i)=>Object.freeze({...e,id:i})));
  assert.equal(paintOperatorVfx(ctx,swarm,12.080,world),26);
  assert.equal(trace[0].type,'save');
  assert.equal(trace.at(-1).type,'restore');
  assert(drawing(trace).every(x=>x.alpha<=1 && x.alpha>=0));
});

import { createSliceBattle } from '../src/slice-sim.js';

test('actual routed combat emits effect positions, controller slows and charged Lantern shots',()=>{
  const game=createSliceBattle({mapId:'split_docks',difficultyId:'standard'});
  const {state}=game;
  const plan=[['beacon',470,205],['anchor',529,319],['beacon',748,242],['weaver',580,207],
    ['anchor',454,320],['beacon',829,400],['weaver',620,334],['anchor',698,365],['weaver',320,252]];
  const seen=new Map(), required=['anchor','beacon','weaver','keelmark'];
  let last=0;
  for(let i=0;i<2000 && required.some(k=>!seen.has(k));i++){
    for(const placement of plan)game.deploy(...placement);
    if(state.phase==='prepare')assert.equal(game.startWave().ok,true);
    for(const u of state.units){
      if(u.skillCharge>=1&&!u.skillRemaining)game.activateSkill(u.id);
    }
    game.tick(.1);
    for(const e of state.events){
      if(e.id<=last)continue;
      last=e.id;
      if(e.type!=='shot')continue;
      const key=e.skillId==='keelmark'?'keelmark':e.operatorId;
      if(!seen.has(key)&&(key!=='weaver'||e.hits.some(h=>h.slowRemaining>0)))seen.set(key,structuredClone(e));
    }
  }
  for(const key of required){
    const e=seen.get(key);
    assert(e,`no real ${key} event`);
    assert(e.hits.some(h=>h.enemyId===e.enemyId&&h.x===e.targetX&&h.y===e.targetY&&h.damage>0));
    assert.equal(snapshot(e,e.time+.04).count,1);
  }
  const e=seen.get('weaver'), trace=snapshot(e,e.time+.04).trace;
  for(const h of e.hits.filter(h=>h.slowRemaining>0&&!h.killed))assert(arcAt(trace,h.x,h.y).length>0);
});
