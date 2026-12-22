/**
 * Attack body poses for commissioned chibi art. These are render-only.
 * A unit's most recent real shot supplies the animation onset and direction.
 * The world point, range, collision, hit times and art-facing flag never move.
 */
const durations=Object.freeze({anchor:.34,beacon:.27,weaver:.47,keelmark:.34});
const BASE=Object.freeze({kind:'idle',phase:0,lead:0,vertical:0,lean:0,flare:0,recovery:0});
const sat=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const a=sat(x);return a*a*(3-2*a);};
const envelope=(t,a,b)=>(t<a?ease(t/a):1-ease((t-a)/(b-a)));
const finite=(...a)=>a.every(Number.isFinite);
const dir=(e,u)=>Math.sign(e.targetX-e.x)||e.facing||u.facing||1;

export function poseForOperatorShot(event, unit, now, reduced=false){
 if(reduced||!event||event.type!=='shot'||event.operatorId!==unit?.operatorId||event.unitId!==unit?.id||
   !finite(now,event.time,event.x,event.y,event.targetX,event.targetY))return BASE;
 const kind=event.operatorId==='beacon'&&event.skillId==='keelmark'?'keelmark':event.operatorId, life=durations[kind];
 const age=now-event.time;
 if(!life||age<-.00001||age>=life)return BASE;
 const t=sat(age/life),direction=dir(event,unit);
 const dz=event.targetY-event.y;
 const verticalAim=Math.max(-1,Math.min(1,dz/100));
 // Three different silhouettes: guard leans into the hit, sharpshooter
 // kicks backward, and caster raises the mantle with a slower follow-through.
 if(kind==='anchor'){
   const drive=.35*envelope(t,.018,.18)+envelope(Math.min(1,t+.11),.20,1)*.88;
   const recoil=envelope(t,.77,.99)*.28;
   return {kind,phase:t,lead:direction*(13.3*drive-4*recoil),vertical:(5.3+1.8*verticalAim)*drive,
     lean:direction*(6.5*drive-2.8*recoil),flare:.10*drive,recovery:recoil*.8};
 }
 if(kind==='beacon'||kind==='keelmark'){
   const heavy=kind==='keelmark',kick=(1-t)**4, settle=envelope(t,.40,1);
   return {kind,phase:t,lead:direction*(-(heavy?15.8:10.6)*kick+(heavy?2.8:1.85)*settle),
     vertical:-(heavy?7.1:4.6)*kick+1.4*settle,lean:direction*(-(heavy?6.8:4.1)*kick+1.2*settle),flare:.05*kick,recovery:settle*.5};
 }
 const rise=envelope(Math.min(1,t+.14),.33,1),trail=envelope(t,.56,1);
 return {kind,phase:t,lead:direction*(6.3*rise+2.0*trail),vertical:-(11.5+.8*verticalAim)*rise+1.5*trail,
    lean:direction*(-4.8*rise+2.4*trail),flare:.09*rise,recovery:trail*.7};
}

// Do one bounded event pass per board frame, not per deployable. Nothing is
// stored across frames, rewinds or Retry. Future/stale records cannot pose.
export function makeOperatorPoseSampler(events, now, reduced=false){
 if(reduced||!Array.isArray(events)||!Number.isFinite(now))return ()=>BASE;
 const latest=new Map();
 const low=Math.max(0,events.length-100);
 for(let i=events.length-1;i>=low;i--){
   const e=events[i];
   if(e?.type!=='shot'||!Number.isFinite(e.unitId)||!Number.isFinite(e.time)||e.time>now+.00001||now-e.time>=.48)continue;
   if(!latest.has(e.unitId)||latest.get(e.unitId).time<e.time)latest.set(e.unitId,e);
 }
 return u=>poseForOperatorShot(latest.get(u?.id),u,now);
}

const smooth=(v,a,b)=>ease((v-a)/(b-a));
export function operatorBodyPoint(pose, v, artHeight){
 const q=sat(v);
 if(q===1)return {x:0,y:0,stretch:1};
 const body=1-smooth(q,.42,.94), foot=1-smooth(q,.72,1);
 // lead starts at the hips; extra lean only affects head and shoulders.
 const head=1-smooth(q,.04,.63);
 const cloth=Math.sin(q*Math.PI)*body*pose.recovery;
 return {x:pose.lead*foot+pose.lean*head+Math.sign(pose.lead)*cloth*2.1,
   y:-artHeight*(1-q)+pose.vertical*body,
   stretch:1+pose.flare*smooth(q,.10,.33)*(1-smooth(q,.43,.86))};
}

// Raster-strip warp of the actual sprite, not a spark overlay. Bands meet at
// shared vertices. At rest one draw; only recently attacking units bend.
export function paintOperatorBody(ctx,image,unit,{footY=unit?.y,width=64,height=75,pose=BASE,mirror=1}={}){
 if(!ctx||!image?.complete||!finite(image.naturalWidth,image.naturalHeight,unit?.x,footY,width,height)||
    !(image.naturalWidth>0&&image.naturalHeight>0&&width>0&&height>0))return false;
 const w=image.naturalWidth,h=image.naturalHeight,k=Math.min(width/w,height/h),iw=w*k,ih=h*k;
 const sign=mirror===-1?-1:1;
 ctx.save();
 try{
  ctx.translate(unit.x,footY);
  if(pose.kind==='idle'){
   if(sign<0)ctx.scale(-1,1);
   ctx.drawImage(image,-iw/2,-ih,iw,ih);
   return true;
  }
  const bands=Math.min(12,h);
  for(let i=0;i<bands;i++){
   const y0=Math.floor(h*i/bands),y1=Math.floor(h*(i+1)/bands), rows=y1-y0;
   const top=operatorBodyPoint(pose,y0/h,ih),end=operatorBodyPoint(pose,y1/h,ih),dh=rows*k;
   const stretch=(top.stretch+end.stretch)*.5;
   ctx.save();
   try{
    // One affine transform per strip, retaining world-space facing and
    // the exact shared endpoints through the Y shear.
    ctx.transform(sign,0,(end.x-top.x)/dh,(end.y-top.y)/dh,top.x,top.y);
    ctx.drawImage(image,0,y0,w,rows,-iw*stretch/2,0,iw*stretch,dh);
   }finally{ctx.restore();}
  }
  return true;
 }catch{
  return false;
 }finally{ctx.restore();}
}
