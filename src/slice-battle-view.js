import { createSliceTerrain } from './slice-terrain.js';
import { paintOperatorVfx } from './slice-vfx.js';
import { makeOperatorPoseSampler, paintOperatorBody } from './slice-operator-anim.js';
// ArkZone map-coordinate conversion and read-only battle renderer.
const invert=(x,max)=>Math.max(0,Math.min(max,x));
export function pointerToWorld(clientX,clientY,rect,rotation,width=960,height=540){
 if (!rect.width || !rect.height) return null;
 const x=(clientX-rect.left)/rect.width, y=(clientY-rect.top)/rect.height;
 if(x<0||x>1||y<0||y>1)return null;
 return rotation===90?{x:invert(y*width,width),y:invert((1-x)*height,height)}:{x:invert(x*width,width),y:invert(y*height,height)};
}
function safeAsset(s){return typeof s==='string' && /^[\w-]+(?:\/[\w-]+)*\.(?:png|webp)$/i.test(s);}
export function assetPath(value){return safeAsset(value)?`${import.meta.env.BASE_URL}${value.startsWith('assets/')?value:value.startsWith('slice/')?'assets/'+value:'assets/slice/'+value}`:'';}
const oval=(ctx,x,y,rx,ry)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);};
function circle(ctx,x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);}
// Verified source sprites: shield, raised barrel, and lantern hand all point screen-right.
const nativeFacing = Object.freeze({ anchor: 1, beacon: 1, weaver: 1 });
export function operatorSpriteMirror(operatorId, facing) {
  return (facing === -1 ? -1 : 1) * (nativeFacing[operatorId] ?? 1);
}
const opColors={anchor:'#9be2d4',beacon:'#ffd391',weaver:'#bbdce2'};
const sprites={};
function graphic(doc,url){if(!url)return null;if(!sprites[url]){const i=doc.createElement('img');i.decoding='async';i.src=url;sprites[url]=i;}return sprites[url];}
function good(i){return i?.complete&&i.naturalWidth>0;}
function icon(ctx,img,x,y,w,h,mirror=1){
 if(!good(img))return false;
 const fit=Math.min(w/img.naturalWidth,h/img.naturalHeight), iw=img.naturalWidth*fit, ih=img.naturalHeight*fit;
 // Reflect around the same feet-center on the board; no easing through zero, no movement of ranges or hitboxes.
 if(mirror === -1){
   ctx.save();ctx.translate(x,y);ctx.scale(-1,1);
   ctx.drawImage(img,-iw/2,-ih,iw,ih);ctx.restore();
 }else ctx.drawImage(img,x-iw/2,y-ih,iw,ih);
 return true;
}
function pulse(ctx,x,y,r,color){circle(ctx,x,y,r);ctx.strokeStyle=color;ctx.stroke();}
function colorFor(op){return opColors[op]??'#bdedfe';}
export function createBattleView(canvas,{map,operators,enemies,world,backdrop}){
 const ctx=canvas.getContext('2d'), {width:W,height:H}=world;
 const doc=canvas.ownerDocument;
 const terrain=createSliceTerrain(doc,{map,world});
 const motion=doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
 const defaultBackdrop=new URL('assets/battle-bg.webp',doc.baseURI).href;
 const atlas={
   map:graphic(doc,assetPath(map.asset??backdrop??('map-'+map.id.replace(/_/g,'-')+'.webp'))),
   fallback:graphic(doc,defaultBackdrop),
   enemies:Object.fromEntries(Object.values(enemies).map(en=>[en.id,graphic(doc,assetPath(en.asset))])),
   ops:Object.fromEntries(Object.values(operators).map(op=>[op.id,graphic(doc,assetPath(op.asset))]))
 };
 let savedW=0,savedH=0;
 function paint(s,{selected,preview,valid,verify,cursor}={}){
  if(!ctx)return;
  const dpr=Math.min(2,Math.max(1,doc.defaultView.devicePixelRatio||1));
  const cw=Math.max(1,Math.round(canvas.clientWidth*dpr)),ch=Math.max(1,Math.round(canvas.clientHeight*dpr));
  if(savedW!==cw||savedH!==ch){canvas.width=cw;canvas.height=ch;savedW=cw;savedH=ch;}
  ctx.setTransform(cw/W,0,0,ch/H,0,0);ctx.clearRect(0,0,W,H);
  ctx.fillStyle='#293933';ctx.fillRect(0,0,W,H);
  const bg=good(atlas.map)?atlas.map:atlas.fallback;
  if(good(bg)){ctx.globalAlpha=good(atlas.map)?.90:.48;ctx.drawImage(bg,0,0,W,H);ctx.globalAlpha=1;}
  const tint=ctx.createLinearGradient(0,0,0,H);tint.addColorStop(0,'#091d1f4a');tint.addColorStop(.50,'#18363310');tint.addColorStop(1,'#0b161d64');ctx.fillStyle=tint;ctx.fillRect(0,0,W,H);
  // Keep the deck legible at rest. Tiny chart marks, not an all-over tactical lattice.
  ctx.fillStyle='#c9f3d94e';
  for(let x=48;x<W;x+=48)for(let y=54;y<H;y+=48)ctx.fillRect(x-1,y-1,2,2);
  terrain.draw(ctx);
  for(const p of map.paths){
    const [sx,sy]=p.points[0],x=Math.max(12,Math.min(W-12,sx));
    ctx.fillStyle='#3d2429';ctx.fillRect(x-9,sy-12,18,24);ctx.lineWidth=2;ctx.strokeStyle='#f6b7a4';ctx.strokeRect(x-9,sy-12,18,24);
    ctx.beginPath();ctx.moveTo(x-3,sy-5);ctx.lineTo(x+4,sy);ctx.lineTo(x-3,sy+5);ctx.stroke();
  }
  for(const b of map.obstacles){
    ctx.fillStyle='#162724b5';ctx.fillRect(b.x,b.y+4,b.width,b.height);
    ctx.fillStyle='#34504788';ctx.fillRect(b.x,b.y,b.width,b.height);
    ctx.lineWidth=2;ctx.strokeStyle='#72958a90';ctx.strokeRect(b.x,b.y,b.width,b.height);
    ctx.strokeStyle='#d1f2db75';ctx.beginPath();ctx.moveTo(b.x,b.y+b.height);ctx.lineTo(b.x,b.y);ctx.lineTo(b.x+b.width,b.y);ctx.stroke();
  }
  const base=map.base;ctx.lineWidth=3;pulse(ctx,base.x,base.y,27,'#a8e1d2');circle(ctx,base.x,base.y,22);ctx.fillStyle='#1a3935';ctx.fill();
  ctx.fillStyle='#ecfff0';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 16px system-ui';ctx.fillText('HQ',base.x,base.y);
  if(s.telegraph){
    const {x,y,radius,remaining,total}=s.telegraph;circle(ctx,x,y,radius);ctx.fillStyle='#f84c4f42';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#ff8f82';ctx.setLineDash([8,9]);ctx.stroke();ctx.setLineDash([]);
    ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,radius,-Math.PI/2,-Math.PI/2+2*Math.PI*Math.max(.03,1-remaining/total));ctx.strokeStyle='#ffe1bd';ctx.stroke();
  }
  const showRange=(x,y,r,okay,color)=>{
    // This is intentionally the exact full model radius in world coordinates.
    ctx.lineWidth=2.8;circle(ctx,x,y,r);ctx.fillStyle=okay?'#9ae6d62b':'#d95e6936';ctx.fill();
    ctx.strokeStyle=okay?color:'#ff9fa4';ctx.stroke();
  };
  const inspect=s.units.find(x=>x.id===selected);
  if(inspect)showRange(inspect.x,inspect.y,inspect.range||operators[inspect.operatorId]?.range||0,true,colorFor(inspect.operatorId));
  if(preview && preview.id){
    const op=operators[preview.id];
    showRange(preview.x,preview.y,op.range,valid,colorFor(op.id));
    ctx.lineWidth=3;circle(ctx,preview.x,preview.y,op.radius+2);ctx.strokeStyle=valid?colorFor(op.id):'#ff9fa4';ctx.stroke();
    ctx.globalAlpha=valid?.72:.35;
    icon(ctx,atlas.ops[op.id],preview.x,preview.y+8,66,75);
    ctx.globalAlpha=1;
    if(preview.pinned&&valid){
      ctx.strokeStyle='#e0fff2';ctx.lineWidth=1.8;
      for(const angle of [Math.PI*.11,Math.PI*1.11]){
        ctx.beginPath();ctx.arc(preview.x,preview.y,op.radius+7,angle,angle+Math.PI*.58);ctx.stroke();
      }
    }
    circle(ctx,preview.x,preview.y,3);ctx.fillStyle=valid?'#e2fffb':'#ffe4dd';ctx.fill();
    if(!valid){ctx.beginPath();ctx.moveTo(preview.x-9,preview.y-9);ctx.lineTo(preview.x+9,preview.y+9);ctx.moveTo(preview.x+9,preview.y-9);ctx.lineTo(preview.x-9,preview.y+9);ctx.strokeStyle='#fff1ef';ctx.lineWidth=2;ctx.stroke();}
  }else if(cursor){
    ctx.strokeStyle='#d1eceba0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cursor.x-6,cursor.y);ctx.lineTo(cursor.x+6,cursor.y);ctx.moveTo(cursor.x,cursor.y-6);ctx.lineTo(cursor.x,cursor.y+6);ctx.stroke();
  }
  const poseFor=makeOperatorPoseSampler(s.events,s.time,motion.matches);
  for(const u of s.units){
    ctx.lineWidth=2;oval(ctx,u.x,u.y+6,u.radius+5,7);ctx.fillStyle='#020810a0';ctx.fill();
    if(u.skillRemaining>0){ctx.lineWidth=2.5;pulse(ctx,u.x,u.y,u.radius+10,'#ffd391');}
    if(!paintOperatorBody(ctx,atlas.ops[u.operatorId],u,{footY:u.y+10,width:64,height:75,pose:poseFor(u),mirror:operatorSpriteMirror(u.operatorId,u.facing)})){circle(ctx,u.x,u.y,u.radius);ctx.fillStyle=colorFor(u.operatorId);ctx.fill();ctx.strokeStyle='#def6f8';ctx.stroke();ctx.fillStyle='#072133';ctx.font='900 14px system-ui';ctx.fillText(u.operatorId[0].toUpperCase(),u.x,u.y);}
    if(u.hp<u.maxHp){ctx.fillStyle='#0b1b2a';ctx.fillRect(u.x-20,u.y+11,40,4);ctx.fillStyle='#75e6c3';ctx.fillRect(u.x-20,u.y+11,40*u.hp/u.maxHp,4);}
  }
  for(const en of s.enemies){
    if(!Number.isFinite(en.x)||!Number.isFinite(en.y))continue;
    const boss=en.isBoss||/boss|leviathan|raider.*chief|breaker/i.test(en.type), brute=/heavy|brute|armored|guardian/i.test(en.type);
    const asset=atlas.enemies[en.type];
    const rr=en.radius||10,w=boss?92:brute?58:43,h=boss?98:brute?67:51;
    oval(ctx,en.x,en.y+4,rr+5,9);ctx.fillStyle='#12092199';ctx.fill();
    if(!icon(ctx,asset,en.x,en.y+7,w,h)){ctx.lineWidth=2;circle(ctx,en.x,en.y,rr);ctx.fillStyle=boss?'#c35548':brute?'#8b568c':'#bc793d';ctx.fill();ctx.strokeStyle=boss?'#ffefc4':'#e1bad0';ctx.stroke();if(boss){ctx.font='800 16px system-ui';ctx.fillStyle='#fff2dc';ctx.fillText('B',en.x,en.y);}}
    const bw=boss?73:29,hp=Math.max(0,Math.min(1,en.hp/en.maxHp)),barY=en.y-(good(asset)?h-4:rr+9);
    ctx.fillStyle='#2c0f2e';ctx.fillRect(en.x-bw/2,barY,bw,boss?6:4);
    ctx.fillStyle=boss?'#ff947b':'#ffc37c';ctx.fillRect(en.x-bw/2,barY,bw*hp,boss?6:4);
    if(boss){ctx.font='800 15px system-ui';ctx.fillStyle='#fff0d6';ctx.fillText(en.phase===2?'HARBORMAW · FURNACE':'HARBORMAW',en.x,barY-10);}
  }
  paintOperatorVfx(ctx,s.events,s.time,{reduceMotion:motion.matches,width:W,height:H});
 }
 return {paint};
}
