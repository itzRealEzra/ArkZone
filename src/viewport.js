import {landscapeFrame,logicalDragPoint} from './orientation-lock.js';

const root=document.documentElement;
const viewport=window.visualViewport;
const portraitLayout=matchMedia('(orientation: portrait)');
const app=document.getElementById('app');
let frame=0, lastFit='', angle=0, drag;

function sync(){
 frame=0;
 // Pinching is a browser accessibility feature, not a new game viewport.
 if(viewport&&Math.abs(viewport.scale-1)>.015)return;
 const physicalHeight=Math.floor(viewport?.height??window.innerHeight);
 const physicalWidth=Math.floor(viewport?.width??window.innerWidth);
 if(physicalHeight<=0||physicalWidth<=0)return;
 const fit=landscapeFrame(physicalWidth,physicalHeight,portraitLayout.matches);
 const key=[physicalWidth,physicalHeight,fit.angle].join(':');
 if(key===lastFit)return;
 lastFit=key;
 if(angle!==fit.angle)drag=undefined;
 angle=fit.angle;
 root.style.setProperty('--ark-physical-height',physicalHeight+'px');
 root.style.setProperty('--ark-physical-width',physicalWidth+'px');
 root.dataset.arkRotation=String(angle);
 window.dispatchEvent(new Event('arkzoneviewportchange'));
}
function queue(){if(!frame)frame=requestAnimationFrame(sync)}
sync();
window.addEventListener('resize',queue,{passive:true});
window.addEventListener('orientationchange',queue,{passive:true});
window.addEventListener('pageshow',queue,{passive:true});
if(portraitLayout.addEventListener)portraitLayout.addEventListener('change',queue);
else portraitLayout.addListener(queue);
viewport?.addEventListener('resize',queue,{passive:true});
viewport?.addEventListener('scroll',queue,{passive:true});

app?.addEventListener('touchstart',e=>{
 if(e.touches.length!==1){drag=undefined;return;}
 const touch=e.touches[0];
 const source=e.target instanceof Element?e.target:null;
 const point=logicalDragPoint(touch.clientX,touch.clientY,angle);
 drag={id:touch.identifier,x:point.x,y:point.y,lastY:point.y,
  scroller:source?.closest('.azd-body, [data-allow-scroll]'),axis:null};
},{passive:true});

app?.addEventListener('touchmove',e=>{
 if(!drag||e.touches.length!==1||!e.cancelable||(viewport&&Math.abs(viewport.scale-1)>.015))return;
 const touch=e.touches[0];if(touch.identifier!==drag.id)return;
 const point=logicalDragPoint(touch.clientX,touch.clientY,angle);
 const dx=point.x-drag.x,dy=point.y-drag.y;
 const box=drag.scroller;
 if(!drag.axis){
  if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
  drag.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
 }
 const change=point.y-drag.lastY;drag.lastY=point.y;
 if(drag.axis==='x'){e.preventDefault();return;}
 if(angle){
  // In the rotated coordinate space only the bounded reading pane may pan.
  // Use the local delta: WebKit otherwise interprets it on the physical axis.
  if(box&&box.scrollHeight>box.clientHeight+1)box.scrollTop-=change;
  e.preventDefault();
  return;
 }
 const cap=box?box.scrollHeight-box.clientHeight:0;
 const canRead=box&&cap>2&&((change>0&&box.scrollTop>0)||(change<0&&box.scrollTop<cap-1));
 if(!canRead)e.preventDefault();
},{passive:false});
for(const name of ['touchend','touchcancel']) app?.addEventListener(name,()=>{drag=undefined},{passive:true});
