import {createSliceBattle} from './slice-sim.js';
import {WORLD, MAPS, DIFFICULTIES, OPERATORS, ENEMIES} from './slice-data.js';
import {assetPath,createBattleView,pointerToWorld} from './slice-battle-view.js';
import './slice-battle.css';

const cue={
 track:'Enemy route. Pick clear ground.',overlap:'Leave room around the deployed operator.',limit:'Deployment limit reached.',charge:'Keelmark is still charging.',active:'Keelmark is already active.',skill:'That operator has no charged action.',copies:'All copies of this operator are deployed.',ended:'This defense has ended.', bounds:'Too close to the edge.',path:'Enemy route. Pick clear ground.',route:'Enemy route. Pick clear ground.',occupied:'Too close to a deployed operator.',obstacle:'Blocked by cargo.',base:'The relay occupies this ground.',dp:'Not enough deployment points.',roster:'This operator is not in your squad.',phase:'Deployment is closed.',count:'All copies of this operator are deployed.'
};
const label=(reason)=>cue[reason]??(reason?String(reason).replace(/[_-]+/g,' ').replace(/^./,x=>x.toUpperCase())+'.':'Pick another spot.');
const n=(value)=>Math.max(0,Math.floor(value??0));

export function mountSliceBattle(host,{mapId,difficultyId,rosterIds,onExit,onResult,onRetry}={}){
 const doc=host.ownerDocument, win=doc.defaultView;
 const map=MAPS[mapId], difficulty=DIFFICULTIES[difficultyId];
 let battle=createSliceBattle({mapId,difficultyId,rosterIds});
 const root=doc.createElement('section');
 root.className='slice-battle';root.setAttribute('aria-label','Tidewatch battle');
 root.innerHTML=`
   <header class="sb-header">
     <div class="sb-heading">
       <button class="sb-back" type="button" data-battle-action="exit" aria-label="Back">Back</button>
       <div class="sb-title"><small><span class="sb-status-dot" aria-hidden="true"></span> Tidewatch / <span data-difficulty></span></small><strong data-map></strong></div>
     </div>
     <div class="sb-stats" aria-label="Mission status">
       <div class="sb-status"><span>Wave</span><strong data-battle-wave>1</strong></div>
       <div class="sb-status sb-status--relay"><span>Relay</span><strong data-battle-integrity></strong></div>
       <div class="sb-status sb-status--dp"><span>DP</span><strong data-battle-dp></strong></div>
     </div>
     <div class="sb-playback" aria-label="Battle timing">
       <button type="button" data-battle-action="pause" aria-pressed="false" aria-label="Pause battle">Pause</button>
       <button type="button" data-battle-action="speed" aria-pressed="false" aria-label="Battle speed, 1×">1×</button>
       <button class="sb-primary" type="button" data-battle-action="wave">Start wave</button>
     </div>
   </header>
   <div class="sb-body">
     <div class="sb-intel" data-battle-intel><span>Lane monitor</span><strong data-battle-intel-text>Awaiting orders</strong></div>
     <div class="sb-arena"><canvas class="sb-field" data-battle-field tabindex="0" aria-label="Battle map. Tap or click a point to preview placement. Arrow keys move the placement cursor; Enter previews the current location." width="960" height="540"></canvas></div>
     <div class="sb-paused" aria-hidden="true" hidden><span>Simulation paused</span></div>
     <section class="sb-result" role="status" hidden>
       <div><small>Tidewatch / operation report</small><strong data-battle-result-heading></strong><p data-battle-result-message></p>
       <button class="sb-primary" type="button" data-battle-action="retry">Play again</button>
       <button type="button" data-battle-action="exit">Back</button></div>
     </section>
   </div>
   <footer class="sb-footer">
     <div class="sb-report"><p data-battle-cue aria-live="polite">Choose an operator, then tap clear ground.</p><small data-battle-detail></small></div>
     <div class="sb-roster" role="group" aria-label="Your squad"></div>
     <div class="sb-choose"><button class="sb-skill" type="button" data-battle-action="skill" hidden disabled><span>Keelmark</span><small data-battle-skill-charge></small></button><button class="sb-primary" type="button" data-battle-action="deploy" disabled>Deploy</button><button type="button" data-battle-action="retreat" disabled>Retreat</button></div>
   </footer>`;
 host.append(root);
 const $=(q)=>root.querySelector(q);
 const field=$('[data-battle-field]'), board=createBattleView(field,{map,operators:OPERATORS,enemies:ENEMIES,world:WORLD});
 const wave=$('[data-battle-wave]'), integrity=$('[data-battle-integrity]'), dp=$('[data-battle-dp]'), detail=$('[data-battle-detail]');
 const pauseButton=$('[data-battle-action=pause]'),speedButton=$('[data-battle-action=speed]'),pauseOverlay=$('.sb-paused'),intel=$('[data-battle-intel-text]');
 const confirm=$('[data-battle-action="deploy"]'), retreat=$('[data-battle-action="retreat"]'), launch=$('[data-battle-action="wave"]');
 const skillButton=$('[data-battle-action=skill]'),skillCharge=$('[data-battle-skill-charge]');
 const feed=$('[data-battle-cue]'), result=$('.sb-result'), resultsHeading=$('[data-battle-result-heading]');
 const resultsMessage=$('[data-battle-result-message]');
 $('[data-map]').textContent=map.name;$('[data-difficulty]').textContent=difficulty.name;
 let active=null, placed=null, hover=null, unitId=null, cursor=null, navRaf=0,last=null,renderStamp=-Infinity,paintKey='',finished=false,stopped=false,paused=false,speed=1;
 const roster=$('.sb-roster');
 const picks=new Map();
 for(const id of rosterIds){
   const op=OPERATORS[id];if(!op||picks.has(id))continue;
   const b=doc.createElement('button'); b.type='button'; b.dataset.operatorId=id;b.setAttribute('aria-pressed','false');
   b.className='sb-pick';b.style.setProperty('--sb-operator',op.color);
   const img=doc.createElement('img');img.alt='';img.draggable=false;img.src=assetPath(op.asset);
   img.addEventListener('error',()=>{img.hidden=true;},{once:true});b.append(img);
   const strip=doc.createElement('span');
   const name=doc.createElement('strong');name.textContent=op.name;strip.append(name);
   const micro=doc.createElement('small');micro.textContent=op.role;strip.append(micro);b.append(strip);
   const cost=doc.createElement('b');cost.className='sb-cost';cost.textContent=String(op.cost);cost.setAttribute('aria-label',`${op.cost} deployment points`);b.append(cost);
   roster.append(b);picks.set(id,b);
 }
 const state=()=>battle.state;
 const terminal=()=>['won','lost'].includes(state().phase);
 const msg=(value)=>{if(feed.textContent!==value)feed.textContent=value;};
 function currentPoint(e){return pointerToWorld(e.clientX,e.clientY,field.getBoundingClientRect(),Number(doc.documentElement.dataset.arkRotation),WORLD.width,WORLD.height);}
 function placementAt(p){if(!active||!p||terminal())return {ok:false};return battle.placement(active,p.x,p.y);}
 function pick(id){
  if(terminal())return;
  active=active===id?null:id;placed=null;hover=null;unitId=null;
  msg(active?`Tap clear ground for ${OPERATORS[active].name}, then confirm Deploy.`:'Choose an operator, or tap a deployed ally to inspect.');
  paint();
 }
 function selectPoint(p){
  if(!p||terminal())return;
  if(active){
   placed={x:p.x,y:p.y};hover=null;
   const check=placementAt(placed);
   msg(check.ok?`Ready to deploy ${OPERATORS[active].name}. Confirm Deploy.`:label(check.code??check.reason));
  }else{
   const u=state().units.find(x=>Math.hypot(p.x-x.x,p.y-x.y)<=Math.max(24,x.radius+8));
   unitId=u?.id??null;
   msg(u?`${OPERATORS[u.operatorId].name} is selected. Retreat returns part of its cost.`:'Select an operator to prepare a placement.');
  }
  paint();
 }
 function paint(){
  const s=state(), finishedPhase=terminal(), picked=s.units.find(x=>x.id===unitId);
  const target=placed??hover;
  const check=placementAt(target);
  const valid=Boolean(target&&active&&check.ok);
  const confirmed=Boolean(placed&&active&&placementAt(placed).ok);
  const op=OPERATORS[active??picked?.operatorId];
  const prep=s.phase==='prepare'?battle.previewWave?.():null;
  const boss=s.enemies.find(e=>e.type==='boss');
  const runtimePaused=paused&&s.phase==='wave';
  const skill=picked&&OPERATORS[picked.operatorId]?.skill;
  const charged=skill?Math.floor((picked.skillCharge??0)*100+1e-6):0;
  const skillReady=charged>=100; const skillActive=(picked?.skillRemaining??0)>0;
  board.paint(s,{selected:picked?.id,preview:target&&active?{id:active,...target}:null,valid,cursor});
  const k=JSON.stringify([s.phase,s.outcomeReason,s.wave,n(s.dp),n(s.integrity),s.units.length,s.waveSpawned,s.waveTotal,s.enemies.length,n(boss?.hp),boss?.phase,runtimePaused,speed,active,picked?.id,n(picked?.hp),charged,Math.ceil(picked?.skillRemaining??0),valid,confirmed,placed?.x,placed?.y,s.enemies.filter(e=>/boss|leviathan|breaker/i.test(e.type)).length]);
  if(k===paintKey)return;paintKey=k;
  root.dataset.phase=s.phase;root.dataset.wave=String(s.wave);root.dataset.units=String(s.units.length);
  root.dataset.placementValid=String(confirmed);
  root.dataset.preview=active&&target?(valid?'valid':'blocked'):'none';
  root.dataset.paused=String(runtimePaused);root.dataset.speed=String(speed);
  if(op&&(target||picked))root.dataset.previewRadius=String(op.range);else delete root.dataset.previewRadius;
  if(placed){root.dataset.worldX=placed.x.toFixed(2);root.dataset.worldY=placed.y.toFixed(2);}
  else{delete root.dataset.worldX;delete root.dataset.worldY;}
  wave.textContent=`${s.wave}/${s.totalWaves}`;dp.textContent=String(n(s.dp));integrity.textContent=`${n(s.integrity)}/${n(s.maxIntegrity)}`;
  for(const [id,b] of picks){b.setAttribute('aria-pressed',String(active===id));b.dataset.affordable=String(s.dp+1e-6>=OPERATORS[id].cost);}
  const intelText=prep?`Incoming ${prep.total} · ${prep.routeCounts.length} ${prep.routeCounts.length===1?'route':'routes'}${prep.boss?' · Harbormaw':''}`:boss?`Harbormaw · ${Math.ceil(boss.hp)}/${boss.maxHp} HP${boss.phase===2?' · Furnace':''}`:s.phase==='wave'?`${s.enemies.length} on field · ${s.waveSpawned??0}/${s.waveTotal??0} deployed`:finishedPhase?'Operation complete':'Set the line';
  if(intel.textContent!==intelText)intel.textContent=intelText;
  pauseButton.disabled=s.phase!=='wave';pauseButton.textContent=runtimePaused?'Resume':'Pause';pauseButton.setAttribute('aria-label',runtimePaused?'Resume battle':'Pause battle');pauseButton.setAttribute('aria-pressed',String(runtimePaused));
  speedButton.disabled=finishedPhase;speedButton.textContent=`${speed}×`;speedButton.setAttribute('aria-label',`Battle speed, ${speed}×`);speedButton.setAttribute('aria-pressed',String(speed===2));
  pauseOverlay.hidden=!runtimePaused;
  skillButton.hidden=!skill||typeof battle.activateSkill!=='function';
  skillButton.disabled=skillButton.hidden||s.phase!=='wave'||runtimePaused||!skillReady||skillActive;
  skillButton.dataset.ready=String(skillReady&&!skillActive);
  skillButton.style.setProperty('--sb-charge',`${skillActive?100:charged}%`);
  const skillState=skillActive?`${Math.ceil(picked.skillRemaining)}s`:skillReady?'Ready':`${charged}%`;
  skillCharge.textContent=skillState;skillButton.setAttribute('aria-label',`Keelmark: ${skillState}`);
  detail.textContent=op?`${op.name}: ${op.damage} damage · ${op.range} range · ${op.attackInterval.toFixed(1)}s interval${picked?` · ${n(picked.hp)}/${n(picked.maxHp)} HP`:''}`:'Tap a deployed operator to see stats or retreat.';
  confirm.disabled=!confirmed||finishedPhase||runtimePaused;retreat.disabled=!picked||finishedPhase||runtimePaused;
  launch.disabled=s.phase!=='prepare';launch.textContent=s.phase==='wave'?'Wave active':'Start wave';
  result.hidden=!finishedPhase;
  if(finishedPhase){
   const won=s.phase==='won', escaped=s.outcomeReason==='boss-escaped';
   resultsHeading.textContent=won?'Relay secured':escaped?'Harbormaw escaped':'Relay lost';
   resultsMessage.textContent=won?`All ${s.totalWaves} waves cleared.`:escaped?'Harbormaw reached the gate before your squad could stop it.':`The relay fell during wave ${s.wave}.`;
   if(!finished){finished=true;onResult?.({phase:s.phase,reason:s.outcomeReason,wave:s.wave,mapId,difficultyId,rosterIds:[...rosterIds]});}
  }
 }
 function wake(){if(!navRaf&&!stopped&&!doc.hidden)navRaf=win.requestAnimationFrame(tick);}
 function sleep(){if(navRaf)win.cancelAnimationFrame(navRaf);navRaf=0;last=null;}
 function tick(now){navRaf=0;if(stopped||doc.hidden)return;const dt=last===null?0:Math.max(0,Math.min(.06,(now-last)/1000));last=now;if(!terminal()&&!paused)battle.tick(dt*speed);if(now-renderStamp>=31){paint();renderStamp=now;}wake();}
 function action(e){
  const b=e.target.closest?.('button');if(!b||b.disabled)return;
  if(b.dataset.operatorId){pick(b.dataset.operatorId);return;}
  switch(b.dataset.battleAction){
    case 'exit': onExit?.();return;
    case 'pause':
      if(state().phase==='wave'){paused=!paused;last=null;msg(paused?'Battle paused. Resume when ready.':'Battle resumed.');}break;
    case 'speed': speed=speed===2?1:2;last=null;break;
    case 'retry':
      if(onRetry){onRetry();return;}
      battle=createSliceBattle({mapId,difficultyId,rosterIds});
      active=null;placed=null;hover=null;unitId=null;cursor=null;finished=false;paused=false;speed=1;last=null;paintKey='';msg('Choose an operator, then tap clear ground.');break;
    case 'wave': {paused=false;last=null;const out=battle.startWave();msg(out?.ok===false?label(out.code??out.reason):`Wave ${state().wave} started.`);break;}
    case 'deploy':{
      if(!active||!placed)return;
      const op=OPERATORS[active], check=battle.deploy(active,placed.x,placed.y);
      if(check.ok){unitId=check.unitId??null;active=null;placed=null;hover=null;msg(`${op.name} deployed.`);}else msg(label(check.code??check.reason));
      break;
    }
    case 'skill': {if(unitId===null||typeof battle.activateSkill!=='function'||paused)return;const r=battle.activateSkill(unitId);msg(r.ok?'Keelmark active. Far Lantern fires a charged burst.':label(r.code??r.reason));break;}
    case 'retreat': {if(unitId===null)return;const r=battle.retreat(unitId);if(r.ok){unitId=null;msg('Operator retreated.');}else msg(label(r.code??r.reason));break;}
  }
  paint();
 }
 const track=(e)=>{if(e.pointerType==='touch'||placed||!active||terminal())return;hover=currentPoint(e);paint();};
 const depart=()=>{hover=null;paint();};
 const point=(e)=>selectPoint(currentPoint(e));
 const keyboard=(e)=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();selectPoint(cursor??{x:WORLD.width/2,y:WORLD.height/2});return;}
   const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!d)return;e.preventDefault();
   cursor??={x:WORLD.width/2,y:WORLD.height/2};
   const hop=e.shiftKey?40:10;
   cursor.x=Math.max(0,Math.min(WORLD.width,cursor.x+d[0]*hop));cursor.y=Math.max(0,Math.min(WORLD.height,cursor.y+d[1]*hop));
   if(active){placed=null;hover={...cursor};}paint();
 };
 const visibility=()=>doc.hidden?sleep():wake();
 root.addEventListener('click',action);field.addEventListener('pointermove',track);field.addEventListener('pointerleave',depart);
 field.addEventListener('click',point);field.addEventListener('keydown',keyboard);doc.addEventListener('visibilitychange',visibility);
 paint();wake();
 return {dispose(){if(stopped)return;stopped=true;sleep();doc.removeEventListener('visibilitychange',visibility);root.remove();}};
}
