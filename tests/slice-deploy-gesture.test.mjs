import test from 'node:test';
import assert from 'node:assert/strict';
import {placementGesture,waveClock} from '../src/slice-deploy-gesture.js';
import {createSliceBattle} from '../src/slice-sim.js';

const viewport={width:640,height:360,rotation:0,worldWidth:960,worldHeight:540,pointerType:'mouse'};
const pinned=Object.freeze({x:230.43,y:350.17});

test('first map click previews; second on footing or visible ghost confirms exact staged world coordinates',()=>{
  const first=placementGesture(null,pinned,viewport);
  assert.deepEqual(first,{kind:'preview',point:pinned});
  for(const tap of [pinned,{x:pin(10),y:350.17},{x:230.43,y:320}]){
    const result=placementGesture(first.point,tap,viewport);
    assert.equal(result.kind,'commit');assert.strictEqual(result.point,pinned);
  }
  const far={x:285.5,y:350.17};
  assert.deepEqual(placementGesture(first.point,far,viewport),{kind:'preview',point:far});
  assert.deepEqual(placementGesture(first.point,null,viewport),{kind:'ignore'});
  assert.deepEqual(placementGesture(first.point,{x:Infinity,y:350},viewport),{kind:'ignore'});
});
const pin=n=>pinned.x+n;

test('touch forgiveness preserves the same logical behavior at 0° and 90° without snapping',()=>{
  const normal={...viewport,pointerType:'touch'};
  const sideways={...normal,width:360,height:640,rotation:90};
  const near={x:pin(29),y:pinned.y};
  const far={x:pin(38),y:pinned.y};
  assert.equal(placementGesture(pinned,near,viewport).kind,'preview','mouse hit box is smaller');
  for(const box of [normal,sideways]){
    assert.deepEqual(placementGesture(pinned,near,box),{kind:'commit',point:pinned});
    assert.deepEqual(placementGesture(pinned,far,box),{kind:'preview',point:far});
  }
});

test('keyboard uses second Enter exactly, and first preview leaves the live battle completely unchanged',()=>{
  const battle=createSliceBattle({mapId:'harbor',difficultyId:'standard',rosterIds:['anchor']});
  const legal=[];
  for(let x=35;x<930&&legal.length<2;x+=30)for(let y=36;y<500&&legal.length<2;y+=40){
    if(battle.placement('anchor',x,y).ok)legal.push({x,y});
  }
  assert.equal(legal.length,2);
  const [p,q]=legal, init=battle.state.dp;
  const first=placementGesture(null,p,{pointerType:'keyboard'});
  assert.deepEqual(first,{kind:'preview',point:p});
  assert.equal(battle.state.units.length,0);assert.equal(battle.state.dp,init);
  assert.equal(placementGesture(first.point,q,{pointerType:'keyboard'}).kind,'preview');
  const second=placementGesture(first.point,p,{pointerType:'keyboard'});
  assert.equal(second.kind,'commit');
  const action=battle.deploy('anchor',second.point.x,second.point.y);
  assert.equal(action.ok,true);
  assert.deepEqual({x:battle.state.units[0].x,y:battle.state.units[0].y},p);
  assert.equal(battle.state.dp,init-10);
});

test('wave readout rounds remaining seconds upward, retains prep while paused, then becomes status',()=>{
  assert.deepEqual(waveClock('prepare',1,11.999),{kind:'ready',label:'Wave 1 in',clock:'0:12',summary:'Wave 1 in 0:12'});
  assert.equal(waveClock('prepare',2,6.991).summary,'Wave 2 in 0:07');
  assert.equal(waveClock('prepare',1,.03).clock,'0:01');
  assert.deepEqual(waveClock('prepare',2,3.05,true),{kind:'hold',label:'Clock paused',clock:'0:04',summary:'Wave 2 in 0:04 (paused)'});
  assert.deepEqual(waveClock('wave',2,0),{kind:'active',label:'Live wave',clock:'',summary:'Wave 2 in progress'});
  assert.equal(waveClock('won',4,0).kind,'done');
});
