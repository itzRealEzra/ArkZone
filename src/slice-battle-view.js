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
function route(ctx,points){if(!points.length)return;ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);}
const opColors={anchor:'#6fe8d9',beacon:'#ffca85',weaver:'#b6bfff'};
const sprites={};
function graphic(doc,url){if(!url)return null;if(!sprites[url]){const i=doc.createElement('img');i.decoding='async';i.src=url;sprites[url]=i;}return sprites[url];}
function good(i){return i?.complete&&i.naturalWidth>0;}
function icon(ctx,img,x,y,w,h){if(!good(img))return false;const f=Math.min(w/img.naturalWidth,h/img.naturalHeight);const iw=img.naturalWidth*f,ih=img.naturalHeight*f;ctx.drawImage(img,x-iw/2,y-ih,iw,ih);return true;}
function pulse(ctx,x,y,r,color){circle(ctx,x,y,r);ctx.strokeStyle=color;ctx.stroke();}
function colorFor(op){return opColors[op]??'#bdedfe';}
export function createBattleView(canvas,{map,operators,enemies,world,backdrop}){
 const ctx=canvas.getContext('2d'), {width:W,height:H}=world;
 const doc=canvas.ownerDocument;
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
  ctx.fillStyle='#12273c';ctx.fillRect(0,0,W,H);
  const bg=good(atlas.map)?atlas.map:atlas.fallback;
  if(good(bg)){ctx.globalAlpha=good(atlas.map)?.85:.55;ctx.drawImage(bg,0,0,W,H);ctx.globalAlpha=1;}
  let tint=ctx.createLinearGradient(0,0,0,H);tint.addColorStop(0,'#07172855');tint.addColorStop(1,'#06101d55');ctx.fillStyle=tint;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#b6ddea17';ctx.lineWidth=1;
  for(let x=40;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=40;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  for(const p of map.paths){
    ctx.lineJoin='round';ctx.lineCap='round';route(ctx,p.points);ctx.strokeStyle='#071421c9';ctx.lineWidth=map.trackWidth+5;ctx.stroke();
    route(ctx,p.points);ctx.strokeStyle='#6d537c';ctx.lineWidth=map.trackWidth-5;ctx.stroke();
    route(ctx,p.points);ctx.strokeStyle='#ffc986ad';ctx.lineWidth=2;ctx.setLineDash([7,11]);ctx.stroke();ctx.setLineDash([]);
    const [sx,sy]=p.points[0];ctx.fillStyle='#ff9f8a';circle(ctx,Math.max(10,Math.min(W-10,sx)),sy,10);ctx.fill();
  }
  for(const b of map.obstacles){
    ctx.fillStyle='#162734dc';ctx.fillRect(b.x,b.y,b.width,b.height);ctx.lineWidth=2;ctx.strokeStyle='#8bafbc83';ctx.strokeRect(b.x,b.y,b.width,b.height);
    ctx.strokeStyle='#c6e2e730';for(let xx=b.x+8;xx<b.x+b.width;xx+=12){ctx.beginPath();ctx.moveTo(xx,b.y+2);ctx.lineTo(xx,b.y+b.height-2);ctx.stroke();}
  }
  const base=map.base;ctx.lineWidth=4;pulse(ctx,base.x,base.y,25,'#5de3d6');circle(ctx,base.x,base.y,20);ctx.fillStyle='#12384c';ctx.fill();ctx.fillStyle='#cefef7';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 18px system-ui';ctx.fillText('HQ',base.x,base.y);
  if(s.telegraph){
    const {x,y,radius,remaining,total}=s.telegraph;circle(ctx,x,y,radius);ctx.fillStyle='#f84c4f42';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#ff8f82';ctx.setLineDash([8,9]);ctx.stroke();ctx.setLineDash([]);
    ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,radius,-Math.PI/2,-Math.PI/2+2*Math.PI*Math.max(.03,1-remaining/total));ctx.strokeStyle='#ffe1bd';ctx.stroke();
  }
  const showRange=(x,y,r,okay,color)=>{ctx.lineWidth=3;circle(ctx,x,y,r);ctx.fillStyle=okay?'#4adce126':'#fa665d28';ctx.fill();ctx.strokeStyle=okay?color:'#ff8074';ctx.stroke();};
  const inspect=s.units.find(x=>x.id===selected);
  if(inspect)showRange(inspect.x,inspect.y,inspect.range||operators[inspect.operatorId]?.range||0,true,colorFor(inspect.operatorId));
  if(preview && preview.id){
    const op=operators[preview.id];
    showRange(preview.x,preview.y,op.range,valid,colorFor(op.id));
    ctx.lineWidth=3;circle(ctx,preview.x,preview.y,op.radius+2);ctx.strokeStyle=valid?colorFor(op.id):'#ff8074';ctx.stroke();
    ctx.globalAlpha=valid?.72:.35;
    icon(ctx,atlas.ops[op.id],preview.x,preview.y+8,66,75);
    ctx.globalAlpha=1;
    circle(ctx,preview.x,preview.y,3);ctx.fillStyle=valid?'#e2fffb':'#ffe4dd';ctx.fill();
  }else if(cursor){
    ctx.strokeStyle='#d1eceba0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cursor.x-6,cursor.y);ctx.lineTo(cursor.x+6,cursor.y);ctx.moveTo(cursor.x,cursor.y-6);ctx.lineTo(cursor.x,cursor.y+6);ctx.stroke();
  }
  for(const u of s.units){
    ctx.lineWidth=2;oval(ctx,u.x,u.y+6,u.radius+5,7);ctx.fillStyle='#020810a0';ctx.fill();
    if(!icon(ctx,atlas.ops[u.operatorId],u.x,u.y+10,64,75)){circle(ctx,u.x,u.y,u.radius);ctx.fillStyle=colorFor(u.operatorId);ctx.fill();ctx.strokeStyle='#def6f8';ctx.stroke();ctx.fillStyle='#072133';ctx.font='900 14px system-ui';ctx.fillText(u.operatorId[0].toUpperCase(),u.x,u.y);}
    if(u.hp<u.maxHp){ctx.fillStyle='#0b1b2a';ctx.fillRect(u.x-20,u.y+11,40,4);ctx.fillStyle='#75e6c3';ctx.fillRect(u.x-20,u.y+11,40*u.hp/u.maxHp,4);}
  }
  for(const en of s.enemies){
    if(!Number.isFinite(en.x)||!Number.isFinite(en.y))continue;
    const boss=en.isBoss||/boss|leviathan|raider.*chief|breaker/i.test(en.type), brute=/heavy|brute|armored|guardian/i.test(en.type);
    const asset=atlas.enemies[en.type];
    const rr=en.radius||10,w=boss?95:brute?52:42,h=boss?115:brute?64:52;
    oval(ctx,en.x,en.y+4,rr+5,9);ctx.fillStyle='#12092199';ctx.fill();
    if(!icon(ctx,asset,en.x,en.y+7,w,h)){ctx.lineWidth=2;circle(ctx,en.x,en.y,rr);ctx.fillStyle=boss?'#c35548':brute?'#8b568c':'#bc793d';ctx.fill();ctx.strokeStyle=boss?'#ffefc4':'#e1bad0';ctx.stroke();if(boss){ctx.font='800 16px system-ui';ctx.fillStyle='#fff2dc';ctx.fillText('B',en.x,en.y);}}
    const bw=boss?73:29,hp=Math.max(0,Math.min(1,en.hp/en.maxHp)),barY=en.y-(good(asset)?h-4:rr+9);
    ctx.fillStyle='#2c0f2e';ctx.fillRect(en.x-bw/2,barY,bw,boss?6:4);
    ctx.fillStyle=boss?'#ff947b':'#ffc37c';ctx.fillRect(en.x-bw/2,barY,bw*hp,boss?6:4);
    if(boss){ctx.font='800 15px system-ui';ctx.fillStyle='#fff0d6';ctx.fillText(en.phase===2?'HARBORMAW · FURNACE':'HARBORMAW',en.x,barY-10);}
  }
  if(!motion.matches)for(const e of s.events){
    if(e.type!=='shot'||!Number.isFinite(e.targetX)||s.time-e.time>.14)continue;
    ctx.lineWidth=2;ctx.strokeStyle=colorFor(e.operatorId);ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.lineTo(e.targetX,e.targetY);ctx.stroke();
  }
 }
 return {paint};
}
