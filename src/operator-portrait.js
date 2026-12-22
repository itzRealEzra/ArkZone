/** Transparent authored operator portrait, subtle anchored 2.5D idle, not a Cubism rig. */
import * as THREE from 'three';

const CAP_3D=1.65, CAP_2D=1.35, FRAME_MS=1000/30;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function portraitFit(width,height,iw,ih){
 const pad=clamp(Math.min(width,height)*.042,7,18);
 const ratio=Math.min((width-pad*2)/iw,(height-pad*2)/ih);
 return {w:Math.max(0,iw*ratio),h:Math.max(0,ih*ratio),pad};
}
export function portraitPose(time, still=false){
 if(still)return {width:1,height:1,tilt:0,drift:0};
 return {
   width:1+.004*Math.sin(time*1.43),
   height:1+.010*Math.sin(time*1.43),
   tilt:.010*Math.sin(time*.81)+.003*Math.sin(time*1.46),
   drift:3.1*Math.sin(time*.71)
 };
}
function presentation(node){
 node.setAttribute('aria-hidden','true');
 node.className='az-operator-lobby-image';
 node.draggable=false;
 if(node.tagName==='IMG')node.alt='';
}
async function decoded(doc,url){
 if(!url)throw Error('Missing operator art');
 const img=doc.createElement('img');presentation(img);img.decoding='async';
 img.src=url;await img.decode();
 if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty operator art');
 return img;
}

export function mountOperatorPortrait(stage,{portraitURL,chibiURL}){
 const doc=stage.ownerDocument, win=doc.defaultView, motion=win.matchMedia('(prefers-reduced-motion: reduce)');
 let disposed=false, image, node, context, renderer, scene, camera, group, mesh, geometry, material, texture;
 let backend='', frame=0, last=-Infinity, elapsed=0, drawn=false, size='';
 const listeners=[];
 function state(render, engine=backend){
   stage.dataset.operatorPortraitRender=render;
   stage.dataset.operatorPortraitBackend=engine;
 }
 function listen(target,event,fn){
   target.addEventListener(event,fn);listeners.push(()=>target.removeEventListener(event,fn));
 }
 function cancel(){
   if(frame)win.cancelAnimationFrame(frame);
   frame=0;
   last=-Infinity;
 }
 function stopGPU(){
   if(node)node.removeEventListener('webglcontextlost',loseContext);
   if(mesh)group?.remove(mesh);
   geometry?.dispose();material?.dispose();texture?.dispose();scene?.clear();
   if(renderer){renderer.dispose();renderer.forceContextLoss();}
   renderer=scene=camera=group=mesh=geometry=material=texture=undefined;
 }
 function showStill(){
   cancel();
   if(node!==image){stopGPU();node?.remove();node=image;stage.replaceChildren(image);}
   backend='image';state('static');
 }
 function useCanvas2D(){
   stopGPU();node?.remove();
   node=doc.createElement('canvas');presentation(node);
   context=node.getContext('2d',{alpha:true});
   if(!context){showStill();return;}
   backend='canvas2d';drawn=false;size='';forceFrame();
 }
 function loseContext(e){
   e.preventDefault();
   if(!disposed)useCanvas2D();
 }
 function schedule(){
   if(!disposed&&!frame&&backend!=='image'&&!doc.hidden&&image&&stage.isConnected&&stage.clientWidth&&stage.clientHeight)
     frame=win.requestAnimationFrame(draw);
 }
 function forceFrame(){last=-Infinity;schedule();}
 function draw(ts){
   frame=0;
   if(disposed||doc.hidden||(!renderer&&!context))return;
   const w=stage.clientWidth,h=stage.clientHeight;
   if(!w||!h){last=-Infinity;return;}
   const reduce=motion.matches;
   stage.dataset.operatorPortraitMotion=reduce?'reduced':'idle';
   if(!reduce&&ts-last<FRAME_MS-1){schedule();return;}
   const dt=Number.isFinite(last)?(ts-last)/1000:0;
   elapsed+=reduce?0:Math.min(dt,.065);
   last=ts;
   const dpr=clamp(win.devicePixelRatio||1,1,renderer?CAP_3D:CAP_2D);
   const key=[w,h,dpr].join(':');
   const fit=portraitFit(w,h,image.naturalWidth,image.naturalHeight);
   const p=portraitPose(elapsed,reduce);
   try{
     if(key!==size){
       if(renderer){
         renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
         camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();
       }else{node.width=Math.round(w*dpr);node.height=Math.round(h*dpr);}
       size=key;
     }
     if(renderer){
       group.position.set(p.drift,-h/2+fit.pad,0);
       group.rotation.z=-p.tilt;
       mesh.scale.set(fit.w*p.width,fit.h*p.height,1);
       mesh.position.y=(fit.h*p.height)/2;
       renderer.render(scene,camera);
       if(renderer.getContext().isContextLost())throw Error('WebGL context lost');
     }else{
       context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,node.width,node.height);
       context.setTransform(dpr,0,0,dpr,0,0);
       context.save();context.translate(w/2+p.drift,h-fit.pad);context.rotate(p.tilt);
       context.drawImage(image,-fit.w*p.width/2,-fit.h*p.height,fit.w*p.width,fit.h*p.height);
       context.restore();
     }
     if(!drawn){stage.replaceChildren(node);drawn=true;state('animated');}
   }catch{
     if(renderer){useCanvas2D();return;}
     showStill();return;
   }
   if(!reduce)schedule();
 }
 state('loading','');
 void (async()=>{
   let useStatic=false;
   try{image=await decoded(doc,portraitURL);}
   catch{try{image=await decoded(doc,chibiURL);useStatic=true;}catch{if(!disposed)state('failed','');return;}}
   if(disposed)return;
   if(useStatic){showStill();return;}
   try{
     node=doc.createElement('canvas');presentation(node);
     renderer=new THREE.WebGLRenderer({canvas:node,alpha:true,antialias:false,powerPreference:'low-power'});
     renderer.setClearColor(0x000000,0);
     renderer.outputColorSpace=THREE.SRGBColorSpace;
     scene=new THREE.Scene();
     camera=new THREE.OrthographicCamera(-1,1,1,-1,.001,100);camera.position.z=4;
     group=new THREE.Group();scene.add(group);
     texture=new THREE.Texture(image);texture.colorSpace=THREE.SRGBColorSpace;
     texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;
     texture.generateMipmaps=false;texture.needsUpdate=true;
     geometry=new THREE.PlaneGeometry(1,1);
     material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false});
     mesh=new THREE.Mesh(geometry,material);group.add(mesh);
     node.addEventListener('webglcontextlost',loseContext);
     backend='webgl';
   }catch{useCanvas2D();}
   if(backend==='image')return;
   listen(win,'resize',forceFrame);
   listen(win,'arkzoneviewportchange',forceFrame);
   listen(doc,'visibilitychange',()=>doc.hidden?cancel():forceFrame());
   if(motion.addEventListener)listen(motion,'change',forceFrame);
   else {motion.addListener(forceFrame);listeners.push(()=>motion.removeListener(forceFrame));}
   if(win.ResizeObserver){
     const sizeObserver=new win.ResizeObserver(forceFrame);
     sizeObserver.observe(stage);listeners.push(()=>sizeObserver.disconnect());
   }
   forceFrame();
 })();
 return {dispose(){
   if(disposed)return;
   disposed=true;cancel();
   for(const stop of listeners.splice(0))stop();
   stopGPU();node?.remove();node=context=image=undefined;
 }};
}
