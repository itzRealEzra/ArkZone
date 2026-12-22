import {createBattle,SLOTS} from './battle-game.js';
import {mountStage} from './battle-stage.js';
import './battle-ui.css';

export function mountPlaytest(host,onExit,{paused:initiallyPaused=false}={}){
 const view=document.createElement('main');
 view.id='ark-battle';view.dataset.phase='prepare';
 view.dataset.paused=String(Boolean(initiallyPaused));
 view.setAttribute('aria-label','Breakwater Training');
 view.innerHTML=`<header class="ark-battle-top">
   <button type="button" data-battle-action="exit" class="ark-battle-back">Back to lobby</button>
   <div class="ark-battle-title"><span>OPERATIONS / TW-01</span><h1>Breakwater Training</h1></div>
   <div class="ark-battle-meters" aria-label="Battle status"><span>WAVE <b data-stat="wave">1 / 3</b></span><span>CORE <b data-stat="core">100</b></span><span>SUPPLY <b data-stat="energy">6</b></span></div>
 </header>
 <div class="ark-battle-viewport"><div class="ark-battle-field"><div id="ark-stage"></div><div class="ark-battle-slots" aria-label="Deployment pads"></div><div class="ark-battle-result" role="status" hidden><strong></strong></div></div></div>
 <footer class="ark-battle-controls"><div class="ark-battle-feed"><span>KESTREL / BEACON PULSE</span><p data-battle-message>Choose a numbered pad, then deploy Kestrel.</p></div><div class="ark-battle-actions">
   <button type="button" data-battle-action="deploy" disabled>Deploy Kestrel</button><button type="button" data-battle-action="launch">Launch wave</button><button type="button" data-battle-action="retry" hidden>Retry mission</button>
 </div></footer>`;
 host.append(view); const field=view.querySelector('#ark-stage');
 const render=mountStage(field);
 let stopped=false,paused=Boolean(initiallyPaused),elapsed=0,last=null,raf=0,visibleKey='';
 const game=createBattle(e=>render.emit(e));
 const slots=view.querySelector('.ark-battle-slots');
 const pads=SLOTS.map((p,i)=>{
   const b=document.createElement('button');b.type='button';b.className='ark-pad';b.dataset.battleSlot=String(i);
   b.setAttribute('aria-label','Deployment pad '+(i+1));b.style.left=(p.x/960*100)+'%';b.style.top=(p.y/540*100)+'%';
   b.innerHTML='<span>'+String(i+1).padStart(2,'0')+'</span>';slots.append(b);return b;
 });
 const core=view.querySelector('[data-stat=core]'),wave=view.querySelector('[data-stat=wave]'), energy=view.querySelector('[data-stat=energy]');
 const deploy=view.querySelector('[data-battle-action=deploy]'), launch=view.querySelector('[data-battle-action=launch]'), retry=view.querySelector('[data-battle-action=retry]');
 const feed=view.querySelector('[data-battle-message]'),result=view.querySelector('.ark-battle-result');
 function paint(){
  const s=game.state;const done=s.phase==='victory'||s.phase==='defeat';const selected=s.selected??null;const cost=s.deployCost??3;
  const key=JSON.stringify([s.phase,s.wave,s.core,s.energy,s.units.map(u=>u.slot),s.message,selected,cost]); 
  if(visibleKey===key)return;visibleKey=key;
  view.dataset.phase=s.phase;view.dataset.units=String(s.units.length);view.dataset.wave=String(s.wave);
  core.textContent=String(Math.max(0,Math.ceil(s.core)));wave.textContent=s.wave+' / '+s.total;energy.textContent=String(s.energy);
  feed.textContent=s.message||'Choose a numbered pad, then deploy Kestrel.';
  const occupied=new Set(s.units.map(u=>u.slot));
  pads.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===selected));b.classList.toggle('ark-pad--used',occupied.has(i));b.disabled=done;});
  deploy.disabled=done||selected===null||occupied.has(selected)||s.energy<cost;deploy.textContent='Deploy Kestrel · '+cost;
  launch.disabled=s.phase!=='prepare';launch.textContent=s.phase==='active'?'Wave in progress':'Launch wave '+s.wave;
  retry.hidden=!done;result.hidden=!done;result.firstElementChild.textContent=s.phase==='victory'?'Breakwater secured':'Breakwater breached';
 }
 function plan(){
   if(!raf&&!paused&&!stopped&&!document.hidden)raf=requestAnimationFrame(frame);
 }
 function halt(){
   if(raf)cancelAnimationFrame(raf);
   raf=0;last=null;
 }
 function frame(now){
   raf=0;
   if(stopped||paused||document.hidden)return;
   // Advance both timers by the same active-time delta. Portrait and background
   // wall time must not affect spawns, charge, recoil, or animation phase.
   const dt=last===null?0:Math.min(.055,Math.max(0,(now-last)/1000));
   last=now;elapsed+=dt;
   game.tick(dt);render.draw(game.state,elapsed,dt);paint();plan();
 }
 function setPaused(value){
   const next=Boolean(value);
   if(stopped||next===paused)return;
   paused=next;view.dataset.paused=String(paused);
   if(paused)halt();else plan();
 }
 function pageVisibility(){
   if(document.hidden)halt();else plan();
 }
 view.addEventListener('click',e=>{
   if(stopped||paused)return;
   const b=e.target instanceof Element?e.target.closest('button'):null;if(!b||b.disabled)return;
   if(b.hasAttribute('data-battle-slot'))game.select(Number(b.dataset.battleSlot));
   switch(b.dataset.battleAction){
    case 'exit':onExit();return;
    case 'deploy':game.deploy();break;
    case 'launch':game.start();break;
    case 'retry':game.reset();elapsed=0;last=null;break;
   }
   paint();
 });
 const keyHandler=e=>{if(!paused&&!stopped&&e.key==='Escape'&&!e.repeat){onExit();e.preventDefault()}};
 window.addEventListener('keydown',keyHandler);
 document.addEventListener('visibilitychange',pageVisibility);
 paint();plan();
 return {setPaused,destroy(){
   if(stopped)return;
   stopped=true;halt();
   window.removeEventListener('keydown',keyHandler);
   document.removeEventListener('visibilitychange',pageVisibility);
   render.destroy();view.remove();
 }};
}

