// Fixed game viewport, leaving browser history and pinch zoom untouched.
const root=document.documentElement;
const viewport=window.visualViewport;
let frame=0;
function sync(){
 frame=0;
 if(viewport&&Math.abs(viewport.scale-1)>.015)return;
 const h=Math.floor(viewport?.height??window.innerHeight);
 const w=Math.floor(viewport?.width??window.innerWidth);
 if(h>0&&w>0){root.style.setProperty('--ark-height',h+'px');root.style.setProperty('--ark-width',w+'px');window.dispatchEvent(new Event('arkzoneviewportchange'));}
}
function queue(){if(!frame)frame=requestAnimationFrame(sync)}
sync();
window.addEventListener('resize',queue,{passive:true});
window.addEventListener('orientationchange',queue,{passive:true});
window.addEventListener('pageshow',queue,{passive:true});
viewport?.addEventListener('resize',queue,{passive:true});
viewport?.addEventListener('scroll',queue,{passive:true});

const app=document.getElementById('app');
let drag;
app?.addEventListener('touchstart',e=>{
 if(e.touches.length!==1){drag=undefined;return;}
 const touch=e.touches[0];
 const source=e.target instanceof Element?e.target:null;
 drag={id:touch.identifier,x:touch.clientX,y:touch.clientY,lastY:touch.clientY,
  scroller:source?.closest('.azd-body, [data-allow-scroll]'),axis:null};
},{passive:true});
app?.addEventListener('touchmove',e=>{
 if(!drag||e.touches.length!==1||!e.cancelable||(viewport&&viewport.scale>1.015))return;
 const touch=e.touches[0];if(touch.identifier!==drag.id)return;
 const dx=touch.clientX-drag.x,dy=touch.clientY-drag.y;
 const change=touch.clientY-drag.lastY;drag.lastY=touch.clientY;
 if(!drag.axis){if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;drag.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';}
 if(drag.axis==='x'){e.preventDefault();return;}
 const box=drag.scroller;
 const cap=box?box.scrollHeight-box.clientHeight:0;
 const canRead=box&&cap>2&&((change>0&&box.scrollTop>0)||(change<0&&box.scrollTop<cap-1));
 if(!canRead)e.preventDefault();
},{passive:false});
for(const name of ['touchend','touchcancel']) app?.addEventListener(name,()=>{drag=undefined},{passive:true});

