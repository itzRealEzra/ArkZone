#!/usr/bin/env node
/** Chromium viewport/safe-area QA, not native iOS browser chrome testing. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.ARK_TEST_URL||'http://127.0.0.1:5188/';
const out=process.env.ARK_TEST_EVIDENCE||path.join(__dirname,'iphone-evidence');
const bin=process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_EXECUTABLE_PATH;
const phones=[
 {name:'844x390-notch',width:844,height:390,safe:{top:0,right:47,bottom:21,left:47},portrait:true,chromeShrink:24},
 {name:'812x375-notch',width:812,height:375,safe:{top:0,right:44,bottom:21,left:44}},
 {name:'667x375',width:667,height:375,safe:{top:0,right:0,bottom:0,left:0}},
 {name:'568x320',width:568,height:320,safe:{top:0,right:0,bottom:0,left:0}}
];
const report={url:base,runs:[]};
const snap=(page,name)=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const delay=(page,n=150)=>page.waitForTimeout(n);
const pageRoot='#app';
const navbar='nav[aria-label="Station navigation"]';
const operations='main [data-open="operations"]';
const dialogSel='#ark-dialog';
const stageSel='#ark-stage';
function props(safe){return Object.entries(safe).map(([k,v])=>['--ark-physical-safe-'+k,v+'px']);}
async function setSafe(page,value){
 await page.evaluate(p=>{for(const [key,v] of p)document.documentElement.style.setProperty(key,v,'important');},props(value));
}
async function swipe(cdp,x,y,dx,dy) {
 const point=(t)=>[{id:1,x:Math.round(x+t*dx),y:Math.round(y+t*dy)}];
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(0)});
 for(let i=1;i<=7;i++){
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(i/7)});
  await new Promise(r=>setTimeout(r,22));
 }
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function assertFit(page,profile,selectors,label,{fitReach=true,internals=false}={}){
 const metric=await page.evaluate(({selectors,internals})=>{
  const q=e=>{
   const b=e.getBoundingClientRect();
   return {left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height};
  };
  const scroll=e=>({id:e.id||e.tagName,width:e.clientWidth,height:e.clientHeight,scrollWidth:e.scrollWidth,scrollHeight:e.scrollHeight,scrollLeft:e.scrollLeft,scrollTop:e.scrollTop,rect:q(e)});
  const html=document.documentElement,vv=window.visualViewport,app=document.querySelector('#app'),style=getComputedStyle(html);
  const seen=[...new Set(selectors.flatMap(s=>Array.from(document.querySelectorAll(s))))];
  return {
   viewport:{width:innerWidth,height:innerHeight,visualWidth:vv?.width??innerWidth,visualHeight:vv?.height??innerHeight,visualLeft:vv?.offsetLeft??0,visualTop:vv?.offsetTop??0,scrollX,scrollY,scale:vv?.scale??1},
   safe:Object.fromEntries(['top','right','bottom','left'].map(s=>[s,Number.parseFloat(style.getPropertyValue('--ark-safe-'+s))])),
   heightVariable:style.getPropertyValue('--ark-height').trim(),
   scroll:[html,document.body,app].map(scroll),
   panels:internals?Array.from(document.querySelectorAll('#ark-dialog[open],#ark-dialog[open] .azd-body')).map(scroll):[],
   targets:seen.filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>{
    const r=q(e), x=(r.left+r.right)/2, y=(r.top+r.bottom)/2;
    const hit=e.contains(document.elementFromPoint(x,y));
    return {key:e.dataset.open||e.dataset.battleAction||e.dataset.battleSlot||e.getAttribute('aria-label')||e.id||e.tagName,...r,hit,enabled:!e.disabled,control:e instanceof HTMLButtonElement};
   })
  };
 },{selectors,internals});
 const v=metric.viewport;
 assert(Math.abs(v.visualHeight-profile.height)<=1&&Math.abs(v.visualWidth-profile.width)<=1,label+' responsive viewport mismatch: '+JSON.stringify(v));
 assert(Math.abs(v.visualTop)<=1&&Math.abs(v.visualLeft)<=1&&Math.abs(v.scrollX)<=1&&Math.abs(v.scrollY)<=1,label+' visual viewport was panned: '+JSON.stringify(v));
 assert.deepEqual(metric.safe,profile.safe,label+' CSS safe insets were not applied');
 assert(metric.heightVariable,label+' missing shared --ark-height');
 for(const el of metric.scroll){
  assert(Math.abs(el.scrollTop)<=1&&Math.abs(el.scrollLeft)<=1,label+' page/shell panned: '+JSON.stringify(el));
  assert(el.scrollHeight<=v.visualHeight+1&&el.scrollWidth<=v.visualWidth+1,label+' page/shell overflows: '+JSON.stringify(el));
  assert(el.rect.height<=v.visualHeight+1,label+' shell exceeds visible viewport: '+JSON.stringify(el));
 }
 const safe=profile.safe;
 assert(metric.targets.length>0,label+' matched no controls');
 for(const t of metric.targets){
  assert(t.left>=safe.left-1&&t.right<=v.visualWidth-safe.right+1&&t.top>=safe.top-1&&t.bottom<=v.visualHeight-safe.bottom+1,
   label+' clipped or in the notch/home indicator: '+JSON.stringify(t));
  if(t.control){assert(t.width>=43.9&&t.height>=43.9,label+' touch target below 44px: '+JSON.stringify(t));if(fitReach&&t.enabled)assert(t.hit,label+' covered/unreachable: '+JSON.stringify(t));}
 }
 return metric;
}
async function gestures(page,cdp,profile){
 const x=profile.width*.35,y=profile.height*.54;
 await swipe(cdp,x,y,0,-profile.height*.37);await delay(page,110);
 await swipe(cdp,x,y,profile.width*.23,0);await delay(page,100);
 await page.mouse.move(x,y);await page.mouse.wheel(0,619);await page.mouse.wheel(-432,-151);
 await delay(page,120);
}
async function run(browser,profile){
 const {name,width,height,portrait,chromeShrink,safe}=profile;
 const result={name,width,height,safe,passes:[],errors:[],metrics:{}};
 report.runs.push(result);
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(({vars})=>{
  const instrument={calls:[],pop:[]};Object.defineProperty(window,'__arkHistoryProbe',{value:instrument});
  for(const key of ['pushState','replaceState']){
   const original=history[key];
   history[key]=function(...args){instrument.calls.push({key,url:args[2]??null});return original.apply(this,args);};
  }
  window.addEventListener('popstate',()=>instrument.pop.push(location.href),true);
  const inject=()=>{
   if(!document.documentElement)return false;
   for(const [key,value] of vars)document.documentElement.style.setProperty(key,value,'important');return true;
  };
  if(!inject()){
   const obs=new MutationObserver(()=>{if(inject())obs.disconnect();});obs.observe(document,{childList:true});
  }
 },{vars:props(safe)});
 const page=await context.newPage();page.setDefaultTimeout(8000);
 const cdp=await context.newCDPSession(page);
 const pass=s=>result.passes.push(s);
 const save=(state)=>snap(page,name+'-'+state);
 const historyProbe=()=>page.evaluate(()=>({href:location.href,length:history.length,...window.__arkHistoryProbe}));
 const nav=page.locator(navbar);
 const modal=page.locator(dialogSel);
 const play=modal.locator('[data-action="start-playtest"]');
 const head=page.getByRole('heading',{name:/^arkzone$/i,level:1});
 const battle=page.locator('#ark-battle');
 const action=(a)=>battle.locator('[data-battle-action="'+a+'"]');
 const close=modal.locator('[data-close]').first();
 page.on('pageerror',e=>result.errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))result.errors.push(r.status()+' '+r.url());});
 try{
  const visit=new URL(base), previous=new URL(base);previous.searchParams.set('qa-previous','true');
  await page.goto(previous.href,{waitUntil:'domcontentloaded'});
  await head.waitFor();
  if(portrait)await page.setViewportSize({width:height,height:width});
  await page.goto(visit.href,{waitUntil:'networkidle'});
  const before=await historyProbe();
  if(portrait){
   await page.locator('html[data-ark-rotation="90"]').waitFor({state:'attached'});
   await head.waitFor();await save('portrait-sideways-lobby');
   await page.setViewportSize({width,height});
   await page.locator('html[data-ark-rotation="0"]').waitFor({state:'attached'});await head.waitFor();
   pass('sideways landscape game stays live in portrait and reorients in landscape without reload');
  }
  await head.waitFor();
  const expectMode=process.env.ARK_TEST_IPHONE_NATIVE==='1'?'threejs':'canvas2d';
  const lobbyCanvas=page.locator('.az-showcase canvas[data-renderer]');
  await lobbyCanvas.waitFor({state:'visible'});
  result.lobbyRenderer=await lobbyCanvas.getAttribute('data-renderer');assert.equal(result.lobbyRenderer,expectMode);
  const lobby=['main h1','main button','nav button','header button'];
  result.metrics.lobby=await assertFit(page,profile,lobby,'lobby before gestures');
  await gestures(page,cdp,profile);result.metrics.lobbyAfter=await assertFit(page,profile,lobby,'lobby after touch and wheel');
  pass('landscape lobby headline, CTAs and nav fit display and safe insets; no page scrolling');
  await save('lobby');
  await page.locator(operations).tap();await modal.waitFor({state:'visible'});
  result.metrics.operations=await assertFit(page,profile,['#ark-dialog','#ark-dialog [data-close]'],'operations modal',{internals:true});
  await close.tap();await modal.waitFor({state:'hidden'});
  await nav.locator('[data-open="operations"]').tap();await modal.waitFor({state:'visible'});
  // Content may scroll inside the sheet at short viewport heights; the root never does.
  await play.scrollIntoViewIfNeeded();
  result.metrics.operationsCTA=await assertFit(page,profile,['#ark-dialog','#ark-dialog [data-close]','#ark-dialog [data-action="start-playtest"]'],'operations modal CTA',{internals:true});
  await save('operations');
  await play.tap();await battle.waitFor({state:'visible'});
  await page.locator(stageSel+' canvas').waitFor({state:'visible'});
  result.battleRenderer=await page.locator(stageSel).getAttribute('data-renderer');assert.equal(result.battleRenderer,expectMode);
  const battleTargets=['#ark-stage','#ark-battle .ark-battle-top','#ark-battle .ark-battle-title h1','#ark-battle .ark-battle-meters',
   '#ark-battle .ark-battle-controls','#ark-battle [data-battle-slot]','#ark-battle [data-battle-action]'];
  result.metrics.battle=await assertFit(page,profile,battleTargets,'battle before gestures');
  await gestures(page,cdp,profile);
  result.metrics.battleAfter=await assertFit(page,profile,battleTargets,'battle after touch and wheel');
  const pad=battle.locator('[data-battle-slot="0"]');
  await pad.tap();await action('deploy').tap();assert.equal(await battle.getAttribute('data-units'),'1');
  await action('launch').tap();await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.phase==='active');
  await delay(page,630);
  result.metrics.active=await assertFit(page,profile,battleTargets,'active battle');
  await save('battle-active');
  await action('exit').tap();await battle.waitFor({state:'hidden'});await head.waitFor();
  pass('modal close and start reachable; real touch deployment/launch/exit works; no page scrolling in battle');
  if(chromeShrink){
   // Collapse visual room to approximate a toolbar-visible viewport, not Safari UI behavior itself.
   const withChrome={...profile,height:height-chromeShrink};await page.setViewportSize({width,height:withChrome.height});
   await delay(page,200);
   result.metrics.resizedLobby=await assertFit(page,withChrome,lobby,'resized lobby');
   await page.locator(operations).tap();await play.tap();await battle.waitFor();
   result.metrics.resizedBattle=await assertFit(page,withChrome,battleTargets,'resized battle');
   await action('exit').tap();await battle.waitFor({state:'hidden'});
   pass('24 px less available height triggers fresh lobby and battle fit');
  }
  const after=await historyProbe();result.history={before,after};
  assert.equal(after.href,visit.href);assert.equal(after.length,before.length);
  assert.deepEqual(after.calls,[],'application mutates History API');assert.deepEqual(after.pop,[]);
  await page.goBack({waitUntil:'domcontentloaded'});
  assert.equal(page.url(),previous.href,'browser Back was trapped or redirected');
  pass('app does not mutate history; browser Back reaches prior same-origin page');
  assert.deepEqual(result.errors,[]);
  pass('no JS or resource errors');result.ok=true;
  const oldFailure=path.join(out,name+'-FAIL.png');if(fs.existsSync(oldFailure))fs.unlinkSync(oldFailure);
 }catch(e){result.ok=false;result.failure=e.stack||e.message;await save('FAIL').catch(()=>{});}
 finally{await context.close();fs.writeFileSync(path.join(out,'iphone-results.json'),JSON.stringify(report,null,2)+'\n');}
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const native=process.env.ARK_TEST_IPHONE_NATIVE==='1';
 const args=native?['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl','--disable-gpu'];
 const browser=await chromium.launch({headless:true,executablePath:bin,args});
 report.renderer=native?'WebGL2 via Chromium SwiftShader':'Chromium Canvas 2D forced';report.browser=browser.version();
 try{
  const wanted=process.env.ARK_TEST_PROFILES?.split(',')||phones.map(p=>p.name);
  for(const profile of phones.filter(p=>wanted.includes(p.name)))await run(browser,profile);
 }finally{await browser.close();}
 for(const r of report.runs)console.log(r.name+': '+(r.ok?'PASS':'FAIL '+r.failure)+' ('+r.passes.length+' groups)');
 if(!report.runs.length||report.runs.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
