#!/usr/bin/env node
/** Real Chromium touch emulation, not a native iPhone orientation-lock test. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.ARK_TEST_URL||'http://127.0.0.1:5188/';
const dir=process.env.ARK_TEST_EVIDENCE||path.join(__dirname,'orientation-evidence');
const executablePath=process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_EXECUTABLE_PATH;
const viewportChoices=[
 {name:'notch',portrait:{width:390,height:844},landscape:{width:844,height:390},safe:[0,47,21,47]},
 {name:'compact',portrait:{width:320,height:568},landscape:{width:568,height:320},safe:[0,0,0,0]}
];
const gate='#ark-orientation-lock',root='#app',ops='main [data-open="operations"]',mainDialog='#ark-dialog';
const play='#ark-dialog [data-action="start-playtest"]',battleRoot='#ark-battle';
const glow=':root[data-ark-orientation="portrait"]';
const report={url:base,runs:[]};
function fingerprint(){
 const crypto=require('node:crypto'), h=crypto.createHash('sha256'), basePath=path.join(__dirname,'..');
 function walk(relative){
  const p=path.join(basePath,relative),s=fs.statSync(p);
  if(s.isDirectory())fs.readdirSync(p).sort().forEach(n=>walk(relative+'/'+n));
  else h.update(relative).update(String.fromCharCode(0)).update(fs.readFileSync(p));
 }
 ['index.html','package.json','package-lock.json','src','public','vite.config.js'].forEach(walk);
 return h.digest('hex');
}
function write(){fs.writeFileSync(path.join(dir,'orientation-results.json'),JSON.stringify(report,null,2)+'\n');}
function swipe(cdp,x,y,dx,dy){
 const point=(t)=>[{id:1,x:Math.round(x+t*dx),y:Math.round(y+t*dy)}];
 return (async()=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(0)});
 for(let i=1;i<=7;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(i/7)});await new Promise(r=>setTimeout(r,20));}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});})();
}
async function simSafe(page,safe){
 await page.evaluate(values=>['top','right','bottom','left'].forEach((name,i)=>document.documentElement.style.setProperty('--ark-safe-'+name,values[i]+'px','important')),safe);
}
async function noScroll(page,cdp,size){
 const read=()=>page.evaluate(()=>{
  const v=visualViewport;
  const app=document.querySelector('#app');
  return {width:v?.width??innerWidth,height:v?.height??innerHeight,x:scrollX,y:scrollY,
   visualX:v?.offsetLeft??0,visualY:v?.offsetTop??0,scroll:[document.documentElement,document.body,app].map(e=>({id:e.id||e.tagName,w:e.scrollWidth,h:e.scrollHeight,top:e.scrollTop,left:e.scrollLeft}))};
 });
 const a=await read();
 await swipe(cdp,size.width*.44,size.height*.68,0,-size.height*.44);
 await swipe(cdp,size.width*.31,size.height*.62,size.width*.43,0);
 await page.mouse.move(size.width*.52,size.height*.52);await page.mouse.wheel(0,522);await page.waitForTimeout(150);
 const b=await read();
 assert.deepEqual(b,a,'page or viewport moved after touch / wheel');
 assert(Math.abs(b.width-size.width)<=1&&Math.abs(b.height-size.height)<=1,'browser viewport size mismatch');
 assert(Math.abs(b.x)+Math.abs(b.y)+Math.abs(b.visualX)+Math.abs(b.visualY)<1,'viewport not on origin');
 for(const e of b.scroll)
  assert(Math.abs(e.top)+Math.abs(e.left)<1&&e.w<=size.width+1&&e.h<=size.height+1,'page or app overflow '+JSON.stringify(e));
 return b;
}
async function snapBattle(page){
 return page.locator(battleRoot).evaluate(e=>{
  const stats=Object.fromEntries([...e.querySelectorAll('[data-stat]')].map(n=>[n.dataset.stat,n.textContent.trim()]));
  return {phase:e.dataset.phase,wave:e.dataset.wave,units:e.dataset.units,stats,
   pads:[...e.querySelectorAll('[data-battle-slot][aria-pressed="true"]')].map(n=>n.dataset.battleSlot)};
 });
}
async function run(browser,p) {
 const result={name:p.name,viewport:{portrait:p.portrait,landscape:p.landscape},passed:[],errors:[],scroll:{},stage:{}};
 report.runs.push(result);
 const context=await browser.newContext({viewport:p.portrait,isMobile:true,deviceScaleFactor:1,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  window.__qaLoad=String(Date.now())+'-'+Math.random();
  const historyCalls=[];window.__qaHistoryCalls=historyCalls;
  for(const key of ['pushState','replaceState']){
   const original=history[key];
   history[key]=function(...args){historyCalls.push(key);return original.apply(this,args);};
  }
 });
 const page=await context.newPage();page.setDefaultTimeout(8000);
 const cdp=await context.newCDPSession(page);
 const lock=page.locator(gate),app=page.locator(root),opsButton=page.locator(ops),dialog=page.locator(mainDialog),portraitAttr=page.locator(glow);
 const battle=page.locator(battleRoot),start=page.locator(play);
 const save=(name)=>page.screenshot({path:path.join(dir,p.name+'-'+name+'.png')});
 const pass=s=>result.passed.push(s);
 const inside=(locator)=>locator.evaluate(e=>e===document.activeElement||e.contains(document.activeElement));
 const mode=()=>page.locator('html').getAttribute('data-ark-orientation');
 const gated=async(strictFocus=true)=>{
  await portraitAttr.waitFor({state:'attached'});await lock.waitFor({state:'visible'});
  assert.equal(await mode(),'portrait');assert.equal(await lock.evaluate(e=>e.matches(':modal')),true,'rotate gate not in modal top level');
  assert(await app.evaluate(e=>e.inert),'app is not inert in portrait');
  if(strictFocus)assert(await inside(lock),'freshly opened orientation gate did not receive focus');
  assert(!(await inside(app)),'focus entered inert gameplay behind orientation gate');
  assert.equal(await lock.getByRole('button').count(),0,'portrait gate has a bypass button');
 };
 const live=async()=>{
  await page.locator(':root[data-ark-orientation="landscape"]').waitFor({state:'attached'});
  await lock.waitFor({state:'hidden'});assert(!(await app.evaluate(e=>e.inert)),'app still inert after rotating landscape');
 };
 const rotate=async (which)=>{
  await simSafe(page,which==='portrait'?[0,0,34,0]:p.safe);
  await page.setViewportSize(p[which]);if(which==='portrait')await gated();else await live();
 };
 page.on('pageerror',e=>result.errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))result.errors.push(r.status()+' '+r.url());});
 try{
  await page.goto(base,{waitUntil:'networkidle'});
  await simSafe(page,[0,0,34,0]);await gated();
  const load=await page.evaluate(()=>window.__qaLoad);
  // Programmatic focus through the semantic HTML API must still fail for the inert lobby.
  await opsButton.evaluate(e=>e.focus());assert(!(await inside(opsButton)),'inert portrait lobby still keyboard focusable');
  await page.keyboard.press('Escape');await page.keyboard.press('Tab');await gated(false);
  await page.touchscreen.tap(12,p.portrait.height*.82);await gated(false);
  assert(!(await dialog.isVisible()),'portrait taps opened Operations behind gate');
  result.scroll.initialPortrait=await noScroll(page,cdp,p.portrait);await save('portrait-block');
  pass('portrait load cannot start, tab outside, tap through or Escape; document stays fixed');
  await rotate('landscape');await opsButton.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__qaLoad),load,'rotation reloaded the page');
  result.scroll.landscape=await noScroll(page,cdp,p.landscape);await save('landscape-ready');
  pass('rotating unlocks a usable landscape lobby without reloading or scrolling');
  await opsButton.tap();await dialog.waitFor({state:'visible'});await start.focus();
  assert(await inside(start),'Operations play button was not focused before rotation');
  await rotate('portrait');await page.keyboard.press('Escape');await gated(false);
  assert(!(await inside(start)),'game modal kept focus while gated');
  await save('portrait-over-dialog');
  await rotate('landscape');await dialog.waitFor({state:'visible'});
  await page.waitForFunction(sel=>document.querySelector(sel)===document.activeElement,play);
  assert.equal(await dialog.locator('#panel-title').innerText(),'Operations');
  assert(await dialog.evaluate(e=>e.matches(':modal')),'Operations did not resume in native modal state');
  await save('operations-restored');
  pass('open Operations dialog and exact CTA focus survive portrait gate');
  await start.tap();await battle.waitFor({state:'visible'});
  const action=k=>battle.locator('[data-battle-action="'+k+'"]');
  const pad=battle.locator('[data-battle-slot="0"]');
  await pad.tap();await action('deploy').tap();await action('launch').tap();
  await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.phase==='active');
  const initialEnergy=Number((await snapBattle(page)).stats.energy);
  await page.waitForTimeout(650);await save('battle-active');
  const before=await snapBattle(page);assert.equal(before.units,'1');
  await rotate('portrait');await page.keyboard.press('Escape');
  await action('exit').evaluate(e=>e.focus());await gated(false);
  result.scroll.portraitBattle=await noScroll(page,cdp,p.portrait);
  await save('portrait-battle-paused');
  assert.equal(await battle.getAttribute('data-paused'),'true','battle did not acknowledge portrait pause');
  const rest=await snapBattle(page);
  await page.waitForTimeout(4500);
  const after=await snapBattle(page);
  assert.deepEqual(after,rest,'wave clocks or board changed behind portrait gate');
  assert.equal(after.phase,'active','battle exited while gated');
  assert.equal(after.units,before.units);assert.deepEqual(after.pads,before.pads);
  result.stage={before,rest,after};
  pass('portrait blocks battle controls and active wave does not advance for over 4.5 sec');
  await rotate('landscape');
  await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.phase==='active');
  assert.notEqual(await battle.getAttribute('data-paused'),'true','battle remained paused after rotating back');
  const resume=await snapBattle(page);
  assert.equal(resume.units,after.units);assert.equal(resume.wave,after.wave);assert.deepEqual(resume.pads,after.pads);
  // Charge is emitted every 3.5s of *game* time. No test seam advances it.
  await page.waitForFunction(f=>Number(document.querySelector('#ark-battle [data-stat="energy"]')?.textContent)>f,Math.max(initialEnergy,Number(after.stats.energy)),{timeout:12000});
  result.stage.resume=resume;result.stage.resumeAfterCharge=await snapBattle(page);
  result.scroll.resumedBattle=await noScroll(page,cdp,p.landscape);await save('battle-resumed');
  await action('exit').tap();await battle.waitFor({state:'hidden'});await opsButton.waitFor();
  pass('same active battle resumes in place, then simulation advances and Exit works');
  assert.equal(await page.evaluate(()=>window.__qaLoad),load);
  assert.deepEqual(await page.evaluate(()=>window.__qaHistoryCalls),[]);
  assert.deepEqual(result.errors,[]);
  pass('no reload, History API trap, page errors or failed assets');
  result.ok=true;const stale=path.join(dir,p.name+'-FAIL.png');if(fs.existsSync(stale))fs.unlinkSync(stale);
 }catch(e){result.ok=false;result.failure=e.stack||e.message;await save('FAIL').catch(()=>{});}
 finally{await context.close();write();}
}
(async()=>{
 fs.mkdirSync(dir,{recursive:true});report.sourceSha256=fingerprint();
 const browser=await chromium.launch({headless:true,executablePath,args:['--disable-webgl','--disable-gpu']});
 report.browser=browser.version();report.renderMode='forced Canvas 2D';
 try{
  const only=process.env.ARK_TEST_PROFILES?.split(',')||viewportChoices.map(p=>p.name);
  for(const p of viewportChoices)if(only.includes(p.name))await run(browser,p);
 }finally {await browser.close();}
 for(const r of report.runs)console.log(r.name+': '+(r.ok?'PASS':'FAIL '+r.failure)+' ('+r.passed.length+' groups)');
 if(!report.runs.length||report.runs.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
