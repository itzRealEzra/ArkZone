/** Baked, scenery-only treatment for the exact route capsules in slice-sim. */
const QUAY = {
  wall:'#171d20d9', rim:'#a4987ec9', bevel:'#3f413ccf',
  floor:['#78817ab5','#676d62bd','#666c61d6','#444b47bd'],
  joint:'#151a1dcc', litJoint:'#cec4a566',
  lightChip:'#c0b58b3d', darkChip:'#11181855',
  sign:'#e4c78ba8', signRelief:'#1d2422c0', plates:false,
};
const SLUICE = {
  wall:'#111a1fd9', rim:'#9caeaaa8', bevel:'#3a4a4bdc',
  floor:['#7a938cc4','#678285cd','#535f63dc','#495f61bf'],
  joint:'#12232bd8', litJoint:'#c5d7c66e',
  lightChip:'#88b4ae52', darkChip:'#0c1d2b62',
  sign:'#b0d0b4aa', signRelief:'#152824c2', plates:true,
};

function trace(ctx, paths) {
  ctx.beginPath();
  for (const {points} of paths) {
    if (points.length < 2) continue;
    ctx.moveTo(...points[0]);
    for (let i=1;i<points.length;i++) ctx.lineTo(...points[i]);
  }
}

function seam(ctx, paths, width, color) {
  if (width <= 0) return;
  trace(ctx, paths);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}

function stencil(ctx, color, width, a, b, c) {
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);
  if (c) ctx.lineTo(...c);
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}

function finishDeck(ctx, map, palette) {
  const width=map.trackWidth, half=width/2;
  const seen=new Set();
  let seed=palette.plates?2081:617;
  const sample=() => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  for (const {points} of map.paths) {
    for (let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], [bx,by]=points[i];
      const key=[x,y,bx,by].join(',');
      if (seen.has(key)) continue; // Merged approaches share hardware; don't double-paint.
      seen.add(key);
      const dx=bx-x,dy=by-y,L=Math.hypot(dx,dy);
      if (!L) continue;
      const ux=dx/L,uy=dy/L;
      const project=(along,across) => [x+ux*along-uy*across,y+uy*along+ux*across];
      ctx.lineCap='butt';ctx.lineJoin='round';

      // Keep corners clear of straight edge trim. Their bend is defined by the shared bevel.
      if(L>width*1.25){
        for(const side of [-1,1]){
          const cross=side*(half-6);
          stencil(ctx,palette.joint,1.4,project(width*.36,cross),project(L-width*.36,cross));
          stencil(ctx,palette.litJoint,.8,project(width*.36,cross+side*1.4),project(L-width*.36,cross+side*1.4));
        }
      }
      // Scattering is reproducible and is run once. Long rain scuffs sit close to the surface.
      for (let d=5;d<L;d+=5.5) {
        const a=Math.min(L,d+(sample()-.5)*5), s=(sample()-.5)*(width-12);
        const [px,py]=project(a,s);
        ctx.beginPath();ctx.ellipse(px,py,1.5+sample()*(palette.plates?6:9),.4+sample()*1.4,Math.atan2(uy,ux),0,2*Math.PI);
        ctx.fillStyle=sample()>.53?palette.lightChip:palette.darkChip;ctx.fill();
      }
      // Pier pours have broad joints with broken faces; sluice slabs use finer hardware.
      const span=palette.plates?37:54;
      for(let d=width*.64+(sample()-.5)*6;d<L-width*.55;d+=span+(sample()-.5)*9){
        const edge=half-6.5;
        stencil(ctx,palette.joint,palette.plates?1.25:1.9,project(d,-edge),project(d+1.4,edge));
        stencil(ctx,palette.litJoint,.85,project(d+1.6,-edge),project(d+3,edge));
        if(palette.plates){
          for(const side of [-1,1]){
            const [cx,cy]=project(d+5,side*(half-10));
            ctx.beginPath();ctx.arc(cx,cy,1.65,0,2*Math.PI);ctx.fillStyle=palette.joint;ctx.fill();
            ctx.beginPath();ctx.arc(cx-.55,cy-.55,.75,0,2*Math.PI);ctx.fillStyle=palette.litJoint;ctx.fill();
          }
        }else if(sample()>.4){
          stencil(ctx,palette.darkChip,1,project(d+1,-edge*.45),project(d+8,-edge*.36),project(d+11,-edge*.55));
        }
      }
      // Direction inlaid like old deck markings, not an always-on luminous centerline.
      const signs=L>=144?[L*.40,L*.70]:L>=77?[L*.52]:[];
      for(const d of signs){
        const n=palette.plates?2:1;
        for(let j=0;j<n;j++){
          const off=d+(j-(n-1)/2)*9, halfMarker=palette.plates?5.5:7.2;
          stencil(ctx,palette.signRelief,2.7,project(off-6,-halfMarker),project(off+1,0),project(off-6,halfMarker));
          stencil(ctx,palette.sign,1.65,project(off-5,-halfMarker),project(off+2,0),project(off-5,halfMarker));
        }
      }
    }
  }
}

export function createSliceTerrain(doc, {map, world}) {
  const tile = doc.createElement('canvas'), marks = doc.createElement('canvas');
  tile.width=marks.width=world.width;
  tile.height=marks.height=world.height;
  const ctx=tile.getContext('2d'), ink=marks.getContext('2d');
  if(!ctx || !ink) return {draw(){}};
  const palette=map.id==='split_docks'?SLUICE:QUAY, width=map.trackWidth;
  // These bands all fit inside the nominal track. The extra spacing enforced by
  // the simulation is untouched, and the entrance/relay still belong to its view.
  seam(ctx,map.paths,width,palette.wall);
  seam(ctx,map.paths,width-2.6,palette.rim);
  seam(ctx,map.paths,width-5.4,palette.bevel);
  const material=ctx.createLinearGradient(0,0,world.width*.22,world.height);
  for(let i=0;i<palette.floor.length;i++) material.addColorStop(i/(palette.floor.length-1),palette.floor[i]);
  seam(ctx,map.paths,width-8.8,material);

  finishDeck(ink,map,palette);
  ink.globalCompositeOperation='destination-in';
  seam(ink,map.paths,width-7,'#fff');
  ctx.drawImage(marks,0,0);
  return {draw(target){ target.drawImage(tile,0,0); }};
}
