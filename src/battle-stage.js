import * as THREE from 'three';
import { WIDTH as W, HEIGHT as H, PATH, SLOTS, PULSE_RANGE } from './battle-game.js';
import { CHIBI_HEIGHT, CHIBI_PARTS, chibiBeaconPoint, drawChibi, makeChibi } from './chibi.js';

const CHIBI_SIZE = 78;
const asset = (name) => './assets/' + name + '.webp';
const ENEMY = {
  wisp: { w: 55, h: 58, color: '#f4a16c', peak: '#fff0c5' },
  sprinter: { w: 54, h: 48, color: '#ff821f', peak: '#fff1a4' },
  guardian: { w: 80, h: 77, color: '#e9656a', peak: '#ffe3c3' },
};
const EFFECT = {
  deploy: { ttl: .44, color: '#84e8dc', count: 7 },
  hit: { ttl: .24, color: '#ffcb86', count: 5 },
  shot: { ttl: .15, color: '#ffd88e', count: 0 },
  leak: { ttl: .52, color: '#ff8868', count: 7 },
  wave: { ttl: .68, color: '#ffac72', count: 4 },
  victory: { ttl: .74, color: '#b9ffdf', count: 7 },
  defeat: { ttl: .58, color: '#ff9376', count: 7 },
};
const makeCanvas = (w = W, h = H) =>
  Object.assign(document.createElement('canvas'), { width: w, height: h });
const damp = (v) => Math.max(0, Math.min(1, v));
const root = () => document.documentElement.dataset;
const sizeFor = (enemy) => ENEMY[enemy.kind] || ENEMY.wisp;

function shape(ctx, points, fill, stroke, width = 1, close = true) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (close) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function ellipse(ctx, x, y, rx, ry, fill, stroke, lineWidth = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function path(ctx, width, color, dash = []) {
  ctx.beginPath();
  PATH.forEach(({x,y}, i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}
function label(ctx, title, note, x, y, color='#e5edf0') {
  ctx.font = '700 13px ui-monospace, monospace';
  const w = Math.max(102, ctx.measureText(title).width + 19);
  ctx.fillStyle = 'rgba(6, 16, 24, .85)';
  ctx.fillRect(x, y, w, 33);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 2, 33);
  ctx.fillText(title, x + 9, y + 13);
  ctx.font = '500 10px ui-monospace, monospace';
  ctx.fillStyle = '#c1cfd3';
  ctx.fillText(note, x + 9, y + 26);
}
function deckMark(ctx, x, y) {
  ellipse(ctx, x, y+7, 32, 16, '#08161dde');
  ellipse(ctx, x, y+3, 29, 15, '#142934', '#4a6773', 2);
  ellipse(ctx, x, y, 27, 14, '#152832', '#769aa0', 1);
  ctx.strokeStyle = '#79e9dbad';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * i / 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 25, 12, 0, a + .22, a + 1.17);
    ctx.stroke();
  }
  ctx.fillStyle = '#b2f6df42';
  ctx.fillRect(x-8,y-1,16,2);
  ctx.fillRect(x-1,y-6,2,12);
}
function drawBeacon(ctx, x, y) {
  ellipse(ctx, x, y+8, 45, 21, '#080d17df');
  const local = (p) => p.map(([a,b]) => [a+x,b+y]);
  shape(ctx,local([[-32,2],[-19,-13],[15,-16],[32,-8],[36,6],[21,15],[-21,15]]),'#152a34','#869ba3',1.2);
  shape(ctx,local([[-29,0],[-15,-11],[16,-13],[30,-6],[32,2],[20,11],[-19,11]]),'#29414b','#546a74');
  shape(ctx,local([[-14,-5],[-14,-33],[-8,-45],[8,-45],[14,-34],[14,-6],[7,1],[-7,1]]),'#0c232d','#7ec9c3',1.8);
  shape(ctx,local([[-8,-8],[-8,-34],[0,-40],[8,-34],[8,-8],[0,-4]]),'#0e4d53','#c3ffee',.8);
  const light = ctx.createRadialGradient(x,y-30,0,x,y-30,57);
  light.addColorStop(0,'#a2ffee56'); light.addColorStop(1,'#90ffee00');
  ellipse(ctx,x,y-30,57,57,light);
  shape(ctx,local([[0,-49],[6,-28],[0,-14],[-6,-28]]),'#bcffed','#e4fff7',1);
  shape(ctx,local([[-22,-8],[-22,-25],[-13,-30]]),null,'#76bab4',2,false);
  shape(ctx,local([[22,-8],[22,-25],[13,-30]]),null,'#76bab4',2,false);
}
function drawEntry(ctx,x,y) {
  const local = (p) => p.map(([a,b]) => [a+x,b+y]);
  ellipse(ctx,x,y+7,39,22,'#0c131be6');
  shape(ctx,local([[-23,5],[-23,-18],[-11,-31],[21,-31],[31,-19],[31,4],[21,10],[21,-14],[13,-19],[-5,-19],[-14,-12],[-14,9]]),'#2e2a2b','#bc8653',1.3);
  shape(ctx,local([[-19,-20],[-10,-29],[19,-29],[26,-22]]),null,'#fec599',2,false);
  shape(ctx,local([[-22,-10],[-22,3]]),null,'#e88b4b',3,false);
  shape(ctx,local([[28,-9],[28,3]]),null,'#e88b4b',3,false);
}
function boardArt(canvas, bg) {
  const c = canvas.getContext('2d');
  const dusk = c.createLinearGradient(0, 0, 0, H);
  dusk.addColorStop(0,'#132732'); dusk.addColorStop(1,'#10222b');
  c.fillStyle = dusk; c.fillRect(0,0,W,H);
  if (bg?.naturalWidth) {
    const sc = Math.max(W/bg.naturalWidth, H/bg.naturalHeight);
    const bw=bg.naturalWidth*sc, bh=bg.naturalHeight*sc;
    c.drawImage(bg,(W-bw)/2,(H-bh)/2,bw,bh);
  }
  const veil = c.createLinearGradient(0, 0, 0, H);
  veil.addColorStop(0,'#07192518'); veil.addColorStop(.6,'#07192327'); veil.addColorStop(1,'#04131ac9');
  c.fillStyle = veil; c.fillRect(0,0,W,H);
  if (!bg?.naturalWidth) {
    c.strokeStyle = '#87b9c02a'; c.lineWidth = 1;
    for(let y=112;y<H;y+=44) { c.beginPath(); c.moveTo(0,y); c.lineTo(W,y); c.stroke(); }
    for(let x=-300;x<W+260;x+=58) { c.beginPath(); c.moveTo(x,H); c.lineTo(x+286,106); c.stroke(); }
  }
  const vignette = c.createRadialGradient(505,281,144,505,281,570);
  vignette.addColorStop(0,'#091c2500'); vignette.addColorStop(1,'#08131d82');
  c.fillStyle=vignette; c.fillRect(0,0,W,H);
  c.lineJoin='round'; c.lineCap='butt';
  c.save(); c.translate(0,7); path(c,69,'#050c116f'); c.restore();
  path(c,53,'#10212ce6');
  path(c,49,'#8197a2a0');
  path(c,45,'#213843');
  path(c,39,'#425d68');
  path(c,35,'#253d49');
  path(c,31,'#26404b');
  path(c,2.5,'#d8c3a385',[10,12]);
  for (let i=0;i<PATH.length-1;i++) {
    const a=PATH[i], b=PATH[i+1], angle=Math.atan2(b.y-a.y,b.x-a.x);
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    for(let d=30;d+25<length;d+=40) {
      c.save();
      c.translate(a.x+Math.cos(angle)*d,a.y+Math.sin(angle)*d);
      c.rotate(angle);
      shape(c,[[-3,-7],[5,0],[-3,7]],null,'#f1bf8dcf',2,false);
      c.fillStyle='#adc1c6ad'; c.fillRect(-1,-24,2,5); c.fillRect(-1,19,2,5);
      c.restore();
    }
  }
  SLOTS.forEach(({x,y}) => deckMark(c,x,y));
  const entry=PATH[0], exit=PATH[PATH.length-1];
  drawEntry(c,entry.x+1,entry.y);
  drawBeacon(c,exit.x,exit.y);
  label(c,'BREACH','HOSTILE ENTRY',Math.max(15,entry.x+7),entry.y+31,'#ffbd87');
  label(c,'BEACON','KEEP ONLINE',Math.min(W-120,exit.x-57),exit.y+28,'#a6f7e5');
  c.fillStyle='#7ab1b65d'; c.fillRect(25,H-41,44,1); c.fillRect(W-69,H-41,44,1);
  c.font='600 12px ui-monospace, monospace'; c.fillStyle='#e3e9e8c9';
  c.fillText('TIDEWATCH  /  BREAKWATER',25,H-16);
  c.textAlign='right'; c.fillText('SECTOR  01',W-25,H-16); c.textAlign='left';
}

function enemyArt(kind) {
  const canvas=makeCanvas(128,128), c=canvas.getContext('2d'), color=ENEMY[kind].color;
  const shell=c.createLinearGradient(0,4,0,88);
  shell.addColorStop(0,'#70444a'); shell.addColorStop(1,'#191b26');
  const rim = '#ffbf92';
  // Front-readable chitin silhouette. Each kind has a different profile, not just a palette.
  if(kind==='guardian'){
    shape(c,[[12,74],[12,57],[28,47],[32,31],[42,23],[55,9],[64,20],[75,9],[90,25],[100,38],[102,48],[117,57],[115,76],[102,88],[93,104],[82,108],[69,101],[57,109],[42,106],[31,94],[18,91]],shell,rim,3);
    shape(c,[[31,69],[40,39],[54,29],[64,34],[76,27],[92,39],[99,68],[85,82],[67,80],[50,84]],'#372636',color,2.5);
    shape(c,[[45,78],[50,65],[62,57],[72,60],[81,65],[85,79],[66,95]],'#131c27',color,2);
    shape(c,[[27,66],[21,78],[30,86],[39,82]],'#3f2932','#a5525b',2);
    shape(c,[[100,64],[108,77],[102,87],[92,84]],'#3f2932','#a5525b',2);
  }else if(kind==='sprinter'){
    shape(c,[[8,62],[35,55],[27,35],[46,43],[61,32],[69,38],[85,27],[82,44],[117,35],[105,57],[89,69],[91,83],[70,89],[56,108],[48,93],[27,94],[15,84],[29,73]],shell,rim,3);
    shape(c,[[32,62],[48,50],[65,43],[80,47],[91,58],[67,69],[47,77]],'#713f36',color,2);
    shape(c,[[48,77],[62,71],[79,72],[66,83]],'#191822',color,2);
  }else{
    shape(c,[[23,74],[22,52],[29,42],[32,23],[45,30],[59,14],[64,23],[82,13],[89,40],[101,53],[106,69],[100,85],[101,102],[86,98],[84,114],[72,104],[63,113],[53,103],[38,111],[29,92]],shell,rim,3);
    shape(c,[[31,58],[40,38],[56,29],[65,35],[79,28],[90,43],[98,60],[84,68],[68,66],[51,71]],'#70404a',color,2);
    shape(c,[[35,66],[54,59],[73,59],[95,66],[88,77],[68,89],[49,86]],'#151b28',color,2);
  }
  const shine=c.createRadialGradient(65,71,3,65,71,32);
  shine.addColorStop(0,color+'80'); shine.addColorStop(1,color+'00');
  ellipse(c,65,71,32,32,shine);
  shape(c,[[50,71],[59,66],[68,69],[75,65],[82,67],[77,73],[69,77],[57,75]],ENEMY[kind].peak);
  return canvas;
}

function reducedMotion() {
  return root().motion === 'off' || (root().motion !== 'on' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function getSlot(state) {
  const n = Number.isInteger(state.selectedSlot) ? state.selectedSlot : state.selected;
  return Number.isInteger(n) && n >= 0 ? n : -1;
}
function timeFor(time) {
  return reducedMotion() ? 0 : time;
}
function enemyBob(enemy, time) {
  if (!time) return 0;
  const id = typeof enemy.id==='number' ? enemy.id : String(enemy.id).length;
  return Math.sin(time * (enemy.kind==='sprinter'?9.7:6.8) + id*.76) * 3.1;
}
function fxPos(f) {
  return [f.x || 0,f.y || 0];
}
function groundShadow(ctx,x,y,w) {
  ellipse(ctx,x,y+3,w*.38,7,'#070e17ac');
  ellipse(ctx,x,y+2,w*.30,4.4,'#050c13de');
}
function drawEnemy2D(c, e, time, art) {
  const k=sizeFor(e), bob=enemyBob(e,time);
  groundShadow(c,e.x,e.y,k.w);
  c.drawImage(art[e.kind] || art.wisp,e.x-k.w/2,e.y-k.h+bob,k.w,k.h);
  if(e.hp<e.maxHp){
    const x=e.x-15,y=e.y-k.h-5+bob;
    c.fillStyle='#0c1a24'; c.fillRect(x-1,y-1,32,5);
    c.fillStyle='#f7bb86'; c.fillRect(x,y,30*damp(e.hp/e.maxHp),3);
  }
}
function shotSource(f,time) {
  return chibiBeaconPoint(f.x,f.y+28,CHIBI_SIZE,time,f.age,f.tx<f.x?-1:1);
}
function drawFx2D(c,f,time) {
  const [x,y]=f.type==='shot' ? shotSource(f,time) : fxPos(f), spec=EFFECT[f.type], age=damp(f.age/spec.ttl);
  c.save();
  if(f.type==='shot'){
    c.globalAlpha = 1-age;
    c.lineCap='round';
    shape(c,[[x,y],[f.tx??x,f.ty??y]],null,'#4c2d20aa',8,false);
    shape(c,[[x,y],[f.tx??x,f.ty??y]],null,spec.color,3,false);
    c.restore();
    return;
  }
  const px = f.type === 'deploy' ? 25 : (f.type === 'hit' ? 9 : 22);
  const py = y;
  const r = px + age * 26;
  c.globalAlpha = (1-age) * .9;
  ellipse(c,x,py,r,r*.45,null,spec.color,2.5);
  for(let i=0;i<spec.count;i++){
    const u=i*Math.PI*2/spec.count, xx=x+Math.cos(u)*(r+3), yy=py+Math.sin(u)*r*.53;
    shape(c,[[xx,yy],[xx+Math.cos(u)*6,yy+Math.sin(u)*5-3]],null,spec.color,1.6,false);
  }
  c.restore();
}

export function mountStage(host) {
  let mode, canvas, aspect, ready = false, isDestroyed = false;
  const board = makeCanvas(), enemySprites=Object.fromEntries(Object.keys(ENEMY).map((kind)=>[kind, enemyArt(kind)]));
  const sources = new Map(), cleanups = [];
  const fx=[];
  const docImgs = new Map();
  const image = (name, uri, load) => {
    const value=new Image();
    const finish=()=> { if(!isDestroyed) load(value); };
    value.addEventListener('load',finish,{once:true});
    cleanups.push(()=>value.removeEventListener('load',finish));
    value.src=uri;
    docImgs.set(name,value);
    return value;
  };
  const display = () => {
    const c = makeCanvas();
    c.className = 'ark-stage-canvas';
    c.setAttribute('aria-hidden','true');
    Object.assign(c.style,{position:'absolute',inset:'0',width:'100%',height:'100%',display:'block',pointerEvents:'none'});
    return c;
  };
  const contents = () => {
    // The frame can rotate in CSS, but its backing canvas and native pads
    // share unrotated, logical board dimensions.
    return {w:Math.max(1,host.clientWidth),h:Math.max(1,host.clientHeight),dpr:Math.min(devicePixelRatio||1,1.5)};
  };
  const resize = () => {
    const next=contents();
    if (aspect && next.w===aspect.w && next.h===aspect.h && next.dpr===aspect.dpr) return;
    aspect=next;
    mode?.resize(aspect);
  };
  boardArt(board);
  image('board',asset('battle-bg'),(value) => { boardArt(board,value); mode?.refresh(); });
  for(const name of CHIBI_PARTS) image(name,asset('rigs/'+name),()=>{});
  if(getComputedStyle(host).position==='static') host.style.position='relative';

  function install(force2D=false) {
    mode?.destroy();
    canvas?.remove();
    canvas=display();
    if(!force2D){
      let context=null;
      try { context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'}); } catch {}
      if(context){
        try { mode=threeMode(canvas,context); } catch { mode=null; }
      }
    }
    if(!mode||force2D){
      canvas=display();
      mode=canvasMode(canvas);
    }
    host.dataset.renderer=mode.name;
    canvas.dataset.renderer=mode.name;
    host.prepend(canvas);
    aspect=null; resize();
    ready=true;
  }

  function canvasMode(c) {
    const ctx=c.getContext('2d',{alpha:false});
    return {
      name:'canvas2d', destroy(){}, refresh(){},
      resize({w,h,dpr}){ c.width=Math.max(1,Math.round(w*dpr)); c.height=Math.max(1,Math.round(h*dpr)); },
      draw(state,time){
        ctx.setTransform(c.width/W,0,0,c.height/H,0,0);
        ctx.drawImage(board,0,0);
        const s=SLOTS[getSlot(state)];
        if(s){
          ellipse(ctx,s.x,s.y,PULSE_RANGE,PULSE_RANGE,'#6cdeca11','#92edca5c',2);
          ellipse(ctx,s.x,s.y,29,17,null,'#b5ffee',3);
        }
        const order=state.enemies.concat(state.units).sort((a,b)=>a.y-b.y);
        for(const e of order){
          if('hp' in e){ drawEnemy2D(ctx,e,time,enemySprites); continue; }
          groundShadow(ctx,e.x,e.y,45);
          drawChibi(ctx,e.x,e.y,CHIBI_SIZE,time,e.attack,e.facing,(name)=>docImgs.get(name));
        }
        for(const f of fx) drawFx2D(ctx,f,time);
      }
    };
  }

  function threeMode(c,context) {
    const renderer=new THREE.WebGLRenderer({canvas:c,context,alpha:false,antialias:true,powerPreference:'low-power'});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,450);
    cam.position.z=220;
    const geo = new THREE.PlaneGeometry(1,1);
    const ring = new THREE.RingGeometry(.90,1,40);
    const rangeRing = new THREE.RingGeometry(.988,1,64);
    const disk = new THREE.CircleGeometry(1,48);
    const materials = new Set(), tiles = new Set(), menuUnits = new Map(), mobs = new Map();
    let fallbackPending = false;
    const material = (options) => {
      const m=new THREE.MeshBasicMaterial(options); materials.add(m); return m;
    };
    const mesh = (geom,options) => new THREE.Mesh(geom,material(options));
    const texture=(pixels)=>{
      const t=new THREE.CanvasTexture(pixels); t.colorSpace=THREE.SRGBColorSpace;
      t.generateMipmaps=false; t.minFilter=THREE.LinearFilter; t.magFilter=THREE.LinearFilter;
      tiles.add(t); return t;
    };
    const boardTex = texture(board);
    const stage = mesh(geo,{map:boardTex});
    stage.scale.set(W,H,1); scene.add(stage);
    const setPos=(m,x,y,z)=>m.position.set(x-W/2,H/2-y,z);
    const skins = Object.fromEntries(Object.entries(enemySprites).map(([k,v])=>[k,texture(v)]));
    const loadRig=(name)=>{
      if(sources.has(name)) return sources.get(name);
      const t=new THREE.Texture();
      t.colorSpace=THREE.SRGBColorSpace; t.generateMipmaps=true;
      t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter;
      const value=docImgs.get(name);
      const load=()=>{ if(value?.naturalWidth){t.image=value;t.needsUpdate=true;} };
      if(value?.complete) load(); else value?.addEventListener('load',load,{once:true});
      cleanups.push(()=>value?.removeEventListener('load',load));
      sources.set(name,t); tiles.add(t); return t;
    };
    const shadowCanvas=makeCanvas(128,32), sc=shadowCanvas.getContext('2d');
    const shade=sc.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'#000910ea'); shade.addColorStop(1,'#00091000');
    sc.translate(64,16); sc.scale(60,13); sc.fillStyle=shade; sc.fillRect(-1,-1,2,2);
    const shadeTex=texture(shadowCanvas);
    const shadow=()=>{const m=mesh(geo,{map:shadeTex,transparent:true,depthWrite:false});scene.add(m);return m;};
    const selected = mesh(disk,{color:'#77efce',opacity:.095,transparent:true,depthWrite:false});
    const rim=mesh(ring,{color:'#8bf5db',opacity:.65,transparent:true,depthWrite:false});
    const selectionOutline=mesh(rangeRing,{color:'#92edca',opacity:.36,transparent:true,depthWrite:false});
    scene.add(selected,rim,selectionOutline);
    const effectMeshes=Array.from({length:18},()=>{
      const line=mesh(geo,{transparent:true,depthWrite:false});
      const halo=mesh(ring,{transparent:true,depthWrite:false});
      const rays=Array.from({length:7},()=>mesh(geo,{transparent:true,depthWrite:false}));
      scene.add(line,halo,...rays);
      line.renderOrder=30; halo.renderOrder=30;
      for(const ray of rays) ray.renderOrder=31;
      return {line,halo,rays};
    });
    function drawUnit(u,time) {
      let model=menuUnits.get(u.id);
      if(!model){
        model = { rig:makeChibi(THREE,loadRig), shade:shadow() };
        menuUnits.set(u.id,model);
        scene.add(model.rig.group);
        model.rig.group.scale.setScalar(CHIBI_SIZE/CHIBI_HEIGHT);
      }
      model.rig.group.visible=true; model.shade.visible=true;
      setPos(model.rig.group,u.x,u.y,20+u.y*.015);
      setPos(model.shade,u.x,u.y+4,2);
      model.shade.scale.set(48,17,1);
      model.rig.pose({time,attack:u.attack,facing:u.facing});
    }
    function drawMob(e,time){
      let model=mobs.get(e.id);
      const kind=e.kind in ENEMY?e.kind:'wisp', s=ENEMY[kind], bob=enemyBob(e,time);
      if(!model){
        model={body:mesh(geo,{map:skins[kind],alphaTest:.03,transparent:true,depthWrite:false}),
          shade:shadow(),hp:mesh(geo,{color:'#efbd91'}),bar:mesh(geo,{color:'#081723'}) };
        scene.add(model.body,model.hp,model.bar); mobs.set(e.id,model);
      }
      model.body.visible=model.shade.visible=true;
      model.body.material.map=skins[kind];
      model.hp.visible=model.bar.visible=e.hp<e.maxHp;
      const z=18+e.y*.015, y=e.y-s.h-4+bob;
      setPos(model.body,e.x,e.y-s.h/2+bob,z); model.body.scale.set(s.w,s.h,1);
      setPos(model.shade,e.x,e.y+4,2); model.shade.scale.set(s.w,18,1);
      const hp=Math.max(.001,30*damp(e.hp/e.maxHp));
      setPos(model.hp,e.x-15+hp/2,y,z+1); model.hp.scale.set(hp,3,1);
      setPos(model.bar,e.x,y,z+.8); model.bar.scale.set(32,5,1);
    }
    function removeParts(item,...names){
      names.forEach(n=>{const m=item[n];scene.remove(m);m.material.dispose();materials.delete(m.material);});
    }
    function drawEffect(m,f,time){
      m.line.visible=m.halo.visible=false;
      for(const ray of m.rays) ray.visible=false;
      if(!f)return;
      const [x,y]=f.type==='shot' ? shotSource(f,time) : fxPos(f), s=EFFECT[f.type], progress=damp(f.age/s.ttl);
      const color=s.color;
      if(f.type==='shot'){
        const x1=f.tx??x, y1=f.ty??y, y0=y;
        m.line.visible=true; m.line.material.opacity=1-progress; m.line.material.color.set(color);
        setPos(m.line,(x+x1)/2,(y0+y1)/2,44);
        m.line.rotation.z=Math.atan2(y0-y1,x1-x);
        m.line.scale.set(Math.hypot(x1-x,y1-y0),3,1);
        return;
      }
      const r = (f.type==='deploy'?25:f.type==='hit'?9:22)+progress*26;
      const cy=y;
      m.halo.visible=true;
      m.halo.material.opacity=(1-progress)*.85; m.halo.material.color.set(color);
      setPos(m.halo,x,cy,43); m.halo.scale.set(r,r*.45,1);
      for(let i=0;i<s.count;i++){
        const a=i*Math.PI*2/s.count, ray=m.rays[i]; ray.visible=true;
        ray.material.opacity=(1-progress)*.85; ray.material.color.set(color);
        setPos(ray,x+Math.cos(a)*(r+3),cy+Math.sin(a)*r*.53,44);
        ray.scale.set(6,1.5,1); ray.rotation.z=-a;
      }
    }
    const contextLoss=(e)=>{
      e.preventDefault();
      if(fallbackPending)return;
      fallbackPending=true;
      queueMicrotask(()=>{if(!isDestroyed) install(true);});
    };
    c.addEventListener('webglcontextlost',contextLoss);
    return {
      name:'threejs',
      refresh(){boardTex.needsUpdate=true;},
      resize({w,h,dpr}){ renderer.setSize(Math.max(1,Math.round(w*dpr)),Math.max(1,Math.round(h*dpr)),false); },
      draw(state,time){
        const modeSlot=SLOTS[getSlot(state)];
        selected.visible=rim.visible=selectionOutline.visible=Boolean(modeSlot);
        if(modeSlot){
          setPos(selected,modeSlot.x,modeSlot.y,1.15); selected.scale.set(PULSE_RANGE,PULSE_RANGE,1);
          setPos(selectionOutline,modeSlot.x,modeSlot.y,1.18); selectionOutline.scale.set(PULSE_RANGE,PULSE_RANGE,1);
          setPos(rim,modeSlot.x,modeSlot.y,1.2); rim.scale.set(29,17,1);
        }
        for(const u of menuUnits.values()){u.shade.visible=false;u.rig.group.visible=false;}
        for(const u of state.units)drawUnit(u,time);
        for(const [id,u] of menuUnits)if(!u.rig.group.visible){
          scene.remove(u.rig.group);u.rig.dispose();removeParts(u,'shade');menuUnits.delete(id);
        }
        for(const e of mobs.values())e.body.visible=false;
        for(const e of state.enemies)drawMob(e,time);
        for(const [id,e] of mobs)if(!e.body.visible){removeParts(e,'body','shade','hp','bar');mobs.delete(id);}
        for(let i=0;i<effectMeshes.length;i++)drawEffect(effectMeshes[i],fx[i],time);
        renderer.render(scene,cam);
      },
      destroy(){
        c.removeEventListener('webglcontextlost',contextLoss);
        for(const value of menuUnits.values())value.rig.dispose();
        for(const m of materials)m.dispose();
        for(const texture of tiles)texture.dispose();
        sources.clear();geo.dispose();ring.dispose();rangeRing.dispose();disk.dispose();
        scene.clear();renderer.dispose();
      }
    };
  }
  install();
  const onResize=()=>{if(ready&&!isDestroyed)resize();};
  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(onResize) : null;
  observer?.observe(host);
  window.addEventListener('resize',onResize);
  window.addEventListener('arkzoneviewportchange',onResize);
  return {
    emit(event){
      if(isDestroyed||!Object.hasOwn(EFFECT,event.type))return;
      if(fx.length>=18)fx.shift();
      fx.push({...event,age:0});
    },
    draw(state,time=0,dt=0){
      if(isDestroyed||!state)return;
      for(let i=fx.length-1;i>=0;i--){
        fx[i].age+=Math.min(.1,Math.max(0,dt));
        if(fx[i].age>EFFECT[fx[i].type].ttl)fx.splice(i,1);
      }
      mode.draw(state,timeFor(time));
    },
    destroy(){
      if(isDestroyed)return; isDestroyed=true;
      observer?.disconnect();window.removeEventListener('resize',onResize);
      window.removeEventListener('arkzoneviewportchange',onResize);
      for(const clear of cleanups)clear();
      mode.destroy();canvas.remove();delete host.dataset.renderer;
      fx.length=0;
    }
  };
}
