import './app.css';
import {header} from './header.js';
import {lobby} from './lobby.js';
import {nav} from './nav.js';
import {panels,panelContent} from './panels.js';
import {ROSTER} from './roster.js';
import {mountLobbyRig} from './lobby-rig.js';
import {mountPlaytest} from './battle-ui.js';
import './landscape.css';
import './iphone-viewport.css';
import './iphone-lobby.css';
import './iphone-battle.css';
import './viewport.js';

const load=(key,fallback)=>{ try {return JSON.parse(localStorage.getItem(key))??fallback} catch {return fallback} };
const set=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const restored=load('arkzone.settings.v1',{});
const settings={motion:typeof restored?.motion==='boolean'?restored.motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,contrast:restored?.contrast===true};
let selected=load('arkzone.operator.v1','kestrel');
if(!ROSTER.some(x=>x.id===selected))selected='kestrel';
let active='home', origin=null;
const known=['home','operations','operators','journal','settings'];
const app=document.getElementById('app');
app.innerHTML='<div class="ark-shell"><div aria-hidden="true" class="ark-atmosphere"></div><div class="ark-layout">'+header()+lobby()+nav()+'</div></div>'+panels()+'<aside class="ark-orientation" role="note" aria-label="Screen orientation"><div class="ark-orientation__copy"><strong>Landscape recommended</strong><p>Turn your phone sideways for the full station view.</p></div><button type="button" data-dismiss-rotate>Keep portrait</button></aside>';
const dialog=document.querySelector('#ark-dialog'), content=document.querySelector('#panel-content');
const shell=document.querySelector('.ark-shell');
const portrait=document.querySelector('.az-showcase');
const orientation=document.querySelector('.ark-orientation');
let playtest=null, lobbyRig=null;
orientation.hidden=load('arkzone.rotation-dismissed.v2',false);
function loadRig(){
 if(lobbyRig)return;
 try{lobbyRig=mountLobbyRig(portrait)}catch(e){console.warn('Portrait rig unavailable',e)}
}
function leaveBattle(){
 if(!playtest)return;
 playtest.destroy();playtest=null;shell.hidden=false;loadRig();
 document.querySelector('.az-dispatch-primary')?.focus({preventScroll:true});
}
function startBattle(){
 if(playtest)return;
 if(dialog.open)dialog.close();
 lobbyRig?.destroy();lobbyRig=null;shell.hidden=true;
 try{playtest=mountPlaytest(app,leaveBattle);document.querySelector('[data-battle-action=exit]')?.focus({preventScroll:true});}
 catch(e){shell.hidden=false;loadRig();console.error(e);}
}
loadRig();
const apply=()=>{document.documentElement.dataset.motion=settings.motion?'on':'off';document.documentElement.dataset.contrast=settings.contrast?'high':'normal'};
apply();
function selectNav(id){document.querySelectorAll('.ark-layout [data-open]').forEach(b=>{if(b.closest('nav')){id===b.dataset.open?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');}});}
function redraw(focusSel){
 content.innerHTML=panelContent(active,selected,settings);
 if(focusSel)content.querySelector(focusSel)?.focus({preventScroll:true});
}
function openPanel(kind,btn){
 if(!known.includes(kind))return;
 if(kind==='home'){if(dialog.open)dialog.close();else selectNav('home');return;}
 origin=btn;
 active=kind;
 redraw();
 selectNav(kind);
 if(!dialog.open)dialog.showModal();
 content.querySelector('[data-close]')?.focus({preventScroll:true});
}
dialog.addEventListener('close',()=>{active='home';selectNav('home');if(origin&&origin.isConnected)origin.focus({preventScroll:true});origin=null;});
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=content.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}});
document.addEventListener('click',e=>{
 const b=e.target instanceof Element?e.target.closest('[data-open],[data-close],[data-operator],[data-action=start-playtest],[data-dismiss-rotate]'):null;
 if(!b)return;
 if(b.hasAttribute('data-dismiss-rotate')){orientation.hidden=true;set('arkzone.rotation-dismissed.v2',true);return;}
 if(b.dataset.action==='start-playtest'){startBattle();return;}
 if(b.hasAttribute('data-close')){dialog.close();return}
 if(b.dataset.open){openPanel(b.dataset.open,b);return}
 if(active==='operators'&&ROSTER.some(x=>x.id===b.dataset.operator)){
  selected=b.dataset.operator;set('arkzone.operator.v1',selected);redraw('[data-operator="'+selected+'"]');
 }
});
document.addEventListener('change',e=>{
 const n=e.target;
 if(!(n instanceof HTMLInputElement)||!['motion','contrast'].includes(n.dataset.setting))return;
 settings[n.dataset.setting]=n.checked;
 set('arkzone.settings.v1',settings);apply();
});
document.querySelectorAll('.ark-layout button').forEach(b=>{if(!b.hasAttribute('type'))b.type='button'});

