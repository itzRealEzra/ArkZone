/**
 * Tidewatch operator VFX. The simulator owns damage, facing, target selection
 * and slows. This painter reads recent shot records; it has no game clock or
 * combat side effects. All distances below are authored world-space pixels.
 */
const LIFETIME = Object.freeze({anchor:.31,beacon:.19,keelmark:.29,weaver:.42,reduced:.16});
const PALETTES = Object.freeze({
  anchor:['#e29a58','#ffe2ae','#fff5d6'],
  beacon:['#58b9ce','#adf5fa','#ecffff'],
  keelmark:['#d29c56','#ffd894','#fff7cf'],
  weaver:['#423960','#c3aaf5','#efddff']
});
const TAU = Math.PI*2;
const MAX_SHOTS = 26, MAX_HITS = 7;
const hasPoint = (x,y) => Number.isFinite(x) && Number.isFinite(y);
const sat = x => Math.min(1,Math.max(0,x));
const fade = (t,power=1.3) => (1-sat(t)) ** power;
const validShot = e => e?.type==='shot' && Object.hasOwn(PALETTES,e.operatorId)
  && e.operatorId!=='keelmark' && hasPoint(e.x,e.y) && hasPoint(e.targetX,e.targetY) && Number.isFinite(e.time);
const lifetime = (e,reduced) => reduced ? LIFETIME.reduced : e.skillId==='keelmark' && e.operatorId==='beacon' ? LIFETIME.keelmark : LIFETIME[e.operatorId];
const seed = (id,k) => ((Math.imul(((Number(id)||0) + k*97)|0,1103515245)+12345) >>> 0) / 4294967296;

function stroke(ctx,color,alpha,width) {
  ctx.strokeStyle=color;ctx.globalAlpha=sat(alpha);ctx.lineWidth=width;ctx.stroke();
}
function fill(ctx,color,alpha) {ctx.fillStyle=color;ctx.globalAlpha=sat(alpha);ctx.fill();}
function segment(ctx,x0,y0,x1,y1,color,alpha,width) {
  ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);stroke(ctx,color,alpha,width);
}
function ring(ctx,x,y,r,color,alpha,width) {
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);stroke(ctx,color,alpha,width);
}
function disc(ctx,x,y,r,color,alpha) {
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);fill(ctx,color,alpha);
}
function mark(ctx,x,y,angle,r,color,alpha,width) {
  const sx=Math.cos(angle)*r,sy=Math.sin(angle)*r;
  segment(ctx,x-sx,y-sy,x+sx,y+sy,color,alpha,width);
}
function shard(ctx,x,y,angle,length,width,color,alpha) {
  const ux=Math.cos(angle),uy=Math.sin(angle),wx=-uy*width,wy=ux*width;
  ctx.beginPath();
  ctx.moveTo(x+ux*length,y+uy*length);
  ctx.lineTo(x+wx,y+wy);
  ctx.lineTo(x-ux*length*.44,y-uy*length*.44);
  ctx.lineTo(x-wx*.65,y-wy*.65);
  ctx.closePath();
  fill(ctx,color,alpha);
}
function spray(ctx,{x,y,angle,t,eventId,color,light,count=5,scale=1}){
  for(let i=0;i<count;i++){
    const u=seed(eventId,81+i),v=seed(eventId,103+i),theta=angle+(u-.5)*2.5;
    const d=4+(8+v*16)*t,px=x+Math.cos(theta)*d,py=y+Math.sin(theta)*d+t*t*3;
    shard(ctx,px,py,theta,(2.0+v*2.8)*(1-.52*t)*scale,(.6+u*.5)*scale,i%3===0?light:color,fade(t,1.9)*(.64+v*.23));
  }
}
function facing(e) {
  const dx=e.targetX-e.x,dy=e.targetY-e.y,dist=Math.hypot(dx,dy);
  const ux=dist>.01?dx/dist:e.facing<0?-1:1,uy=dist>.01?dy/dist:0;
  return {dist,ux,uy,angle:Math.atan2(uy,ux)};
}

function guard(ctx,e,t) {
  const {dist,angle}=facing(e), [dark,mid,light]=PALETTES.anchor, a=fade(t), swish=angle-.42+.50*t;
  // Open angular cut, anchored at this operator and bracketed around the
  // impacted foe, never a straight ray/muzzle beam.
  const r=Math.max(12,Math.min(158,dist-1)), sweep=.73-.26*t;
  ctx.beginPath();ctx.arc(e.x,e.y,r,swish-sweep,swish+sweep);stroke(ctx,dark,.43*a,8);
  ctx.beginPath();ctx.arc(e.x,e.y,r,swish-sweep*.90,swish+sweep*.68);stroke(ctx,mid,.88*a,3.3);
  ctx.beginPath();ctx.arc(e.x,e.y,r-5,swish-sweep*.76,swish+sweep*.05);stroke(ctx,light,.76*a,1.1);
  // Fine bright ridges recede behind the blade tip.
  for(let i=0;i<3;i++){
    const k=swish-sweep*(.88+i*.10),co=Math.cos(k),si=Math.sin(k);
    segment(ctx,e.x+co*(r-5-i),e.y+si*(r-5-i),e.x+co*(r-20-2*i),e.y+si*(r-20-2*i),mid,a*(.33-i*.07),1.05);
  }
  const x=e.targetX,y=e.targetY,hot=fade(t,2.8);
  disc(ctx,x,y,3.6,light,hot*.83);
  // Small deck-impact wedge and loose, warm-colored metal flecks.
  shard(ctx,x,y,angle,8-4*t,2.4,light,hot*.75);
  spray(ctx,{x,y,angle,t,eventId:e.id,color:mid,light,count:6});

  for(let i=0;i<8;i++){
    const lag=seed(e.id,i)*.10,q=sat((t-lag)/.90), rot=angle+(seed(e.id,i+15)-.50)*2.95;
    const d=2+q*(7+seed(e.id,i+31)*23),len=(8-5*q)*(i%3?.71:1),co=Math.cos(rot),si=Math.sin(rot);
    const drop=q*q*6;
    segment(ctx,x+co*d,y+si*d+drop,x+co*(d+len),y+si*(d+len)+drop,i%3===0?light:mid,.86*fade(q,1.4),i%3===0?1.45:.85);
  }
}

function lantern(ctx,e,t,charged) {
  const {ux,uy,angle}=facing(e),[dark,mid,light]=PALETTES[charged?'keelmark':'beacon'];
  const x=e.x,y=e.y,tx=e.targetX,ty=e.targetY,hot=fade(t,2.1);
  const prior=charged?.60:.52,tail=sat((t-prior)/(1-prior))*.55;
  const lx=x+(tx-x)*tail,ly=y+(ty-y)*tail;
  segment(ctx,lx,ly,tx,ty,dark,hot*(charged?.48:.32),charged?7.2:4.3);
  if(charged){
    // Two slim rails and a white center, all bound to the same shot event.
    for(const side of [-1,1]){
      const edge=(3.3+t*2)*side,nx=-uy*edge,ny=ux*edge;
      segment(ctx,lx+nx,ly+ny,tx+nx*.42,ty+ny*.42,mid,hot*.66,1.5);
    }
  }else{segment(ctx,lx,ly,tx,ty,mid,hot*.73,2.25);}
  segment(ctx,lx,ly,tx,ty,light,hot*.95,charged?2.1:1.15);
  disc(ctx,x,y,charged?4.5:3.1,light,hot*.83);
  mark(ctx,x,y,angle+Math.PI/2,charged?8:5,mid,hot*.64,1.1);
  disc(ctx,tx,ty,charged?5.1:3.5,light,hot*.84);
  ring(ctx,tx,ty,charged?5+t*20:4+t*11,mid,fade(t)*.66,charged?1.6:1.25);
  if(charged)ring(ctx,tx,ty,9+t*22,dark,fade(t)*.48,1.05);
  // Contact flare and pin-point tracer particles. The eyes find the target
  // first; there is no global glow or full-board transition.
  if(charged){
    shard(ctx,tx,ty,angle,8.7-4*t,1.5,light,hot*.91);
    mark(ctx,tx,ty,angle+Math.PI/2,8+t*3,light,hot*.62,1.1);
  }
  spray(ctx,{x:tx,y:ty,angle,t,eventId:e.id,color:mid,light,count:charged?5:3,scale:charged?.91:.65});

  for(let i=0;i<(charged?7:4);i++){
    const rot=(i/(charged?7:4))*TAU+angle+.19,co=Math.cos(rot),si=Math.sin(rot),d=4+t*(charged?19:12);
    segment(ctx,tx+co*d,ty+si*d,tx+co*(d+5),ty+si*(d+5),light,hot*.73,1.05);
  }
}

function inkRing(ctx,x,y,t,primary) {
  const [dark,mid,light]=PALETTES.weaver, a=fade(t,1.8),r=(primary?12:8)+t*(primary?15:12);
  ctx.beginPath();
  const points=44;
  for(let i=0;i<=points;i++){
    const k=i/points*TAU,z=r+Math.sin(k*5+t*3)*1.65+Math.cos(k*8-t*4)*.95;
    const px=x+Math.cos(k)*z,py=y+Math.sin(k)*z*.79;
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.closePath();stroke(ctx,dark,a*.82,6.2);
  stroke(ctx,mid,a*.71,2.45);
  ctx.beginPath();ctx.arc(x,y,r*.68,t*2,t*2+Math.PI*.75);stroke(ctx,light,a*.60,1.15);
  ctx.beginPath();ctx.arc(x,y,r*.40,Math.PI+t,t+Math.PI*1.74);stroke(ctx,mid,a*.25,.85);
  for(let i=0;i<4;i++){
    const k=(i*.25+.12)*TAU,tx=x+Math.cos(k)*(r+3),ty=y+Math.sin(k)*(r*.8+3);
    disc(ctx,tx,ty,1.6,mid,a*.55);
  }
}
function weaver(ctx,e,t,hits) {
  const {ux,uy}=facing(e),[dark,mid,light]=PALETTES.weaver;
  const dx=e.targetX-e.x,dy=e.targetY-e.y,swirl=6*Math.sin(t*Math.PI)+5,nx=-uy*swirl,ny=ux*swirl;
  ctx.beginPath();ctx.moveTo(e.x,e.y);
  ctx.bezierCurveTo(e.x+dx*.27+nx,e.y+dy*.27+ny,e.x+dx*.71-nx,e.y+dy*.71-ny,e.targetX,e.targetY);
  const link=fade(t,3.0);
  stroke(ctx,dark,link*.71,6);
  stroke(ctx,mid,link*.83,2.5);
  ctx.setLineDash([3,6]);stroke(ctx,light,link*.62,1.1);ctx.setLineDash([]);
  // Ink motes travel along the exact source-target vector rather than
  // create a second hit location. Each real recipient gets its own ring.
  for(let i=0;i<4;i++){
    const f=sat(t*.72+.13+i*.17),w=Math.sin(f*Math.PI*2)*swirl*.34;
    const mx=e.x+dx*f-uy*w,my=e.y+dy*f+ux*w;
    disc(ctx,mx,my,1.1+i*.13,i%2?light:mid,link*(.42+i*.09));
  }
  const actualSlows=hits.filter(h=>h.slowRemaining>0&&!h.killed);
  for(const hit of actualSlows)inkRing(ctx,hit.x,hit.y,t,hit.enemyId===e.enemyId);
  // A contact glint is still honest if the hit killed rather than slowed.
  disc(ctx,e.targetX,e.targetY,2+2*t,light,fade(t,2.2)*.68);
}
function reducedMark(ctx,e,t,hits) {
  const role=e.operatorId==='beacon'&&e.skillId==='keelmark'?'keelmark':e.operatorId;
  const [,mid,light]=PALETTES[role], a=fade(t,1.4);
  disc(ctx,e.targetX,e.targetY,role==='keelmark'?4:3,light,a*.69);
  ring(ctx,e.targetX,e.targetY,8,mid,a*.58,1.5);
  if(role==='weaver')for(const hit of hits){
    if(hit.slowRemaining>0&&!hit.killed)ring(ctx,hit.x,hit.y,12,mid,a*.53,1.5);
  }
}

export function paintOperatorVfx(ctx, events, now, {reduceMotion=false,width=960,height=540}={}) {
  if(!ctx||!Array.isArray(events)||!Number.isFinite(now)||!(width>0&&height>0))return 0;
  const visible=[];
  for(let i=events.length-1;i>=0&&visible.length<MAX_SHOTS;i--){
    const e=events[i];
    if(!validShot(e))continue;
    const age=now-e.time, life=lifetime(e,reduceMotion);
    if(age<-.00001||age>=life)continue;
    visible.push([e,sat(age/life)]);
  }
  if(!visible.length)return 0;
  ctx.save();
  try{
    ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
    ctx.lineJoin='round';ctx.lineCap='round';ctx.setLineDash([]);
    for(let i=visible.length-1;i>=0;i--){
      const [e,t]=visible[i];
      const hits=Array.isArray(e.hits)?e.hits.filter(h=>hasPoint(h?.x,h?.y)).slice(0,MAX_HITS):[];
      if(reduceMotion)reducedMark(ctx,e,t,hits);
      else if(e.operatorId==='anchor')guard(ctx,e,t);
      else if(e.operatorId==='beacon')lantern(ctx,e,t,e.skillId==='keelmark');
      else if(e.operatorId==='weaver')weaver(ctx,e,t,hits);
    }
  }finally{ctx.restore();}
  return visible.length;
}
