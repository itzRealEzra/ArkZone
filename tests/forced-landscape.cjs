#!/usr/bin/env node
/** Verify the website's physical touch coordinates in rotated mobile portrait. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.ARK_TEST_URL||'http://127.0.0.1:5188/';
const out=process.env.ARK_TEST_EVIDENCE||path.join(__dirname,'orientation-evidence','forced-landscape');
const binary=process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_EXECUTABLE_PATH;
const profiles=[
 {name:'notch',portrait:{width:390,height:844},landscape:{width:844,height:390},ps:[47,0,34,0],ls:[0,47,21,47]},
 {name:'compact',portrait:{width:320,height:568},landscape:{width:568,height:320},ps:[0,0,0,0],ls:[0,0,0,0]},
 {name:'desktop',portrait:{width:1280,height:800},landscape:{width:1440,height:900},ps:[0,0,0,0],ls:[0,0,0,0],desktop:true}
];
const sel={frame:'#ark-frame',app:'#app',dialog:'#ark-dialog',ops:'main [data-open="operations"]',roster:'main [data-open="operators"]',
 close:'#ark-dialog [data-close]',cta:'#ark-dialog [data-action="start-playtest"]',dossier:'#az-dossier',battle:'#ark-battle',stage:'#ark-stage',
 head:'.az-lobby h1',controls:'nav button,header button,main [data-open]','battle-controls':'#ark-battle [data-battle-action],#ark-battle [data-battle-slot]'};
const report={url:base,results:[]};
function sha(){
 const h=require('node:crypto').createHash('sha256'),src=path.join(__dirname,'..');
 function walk(rel){const f=path.join(src,rel);if(fs.statSync(f).isDirectory())fs.readdirSync(f).sort().forEach(n=>walk(rel+'/'+n));else h.update(rel).update('\0').update(fs.readFileSync(f));}
 ['index.html','package.json','package-lock.json','src','public','vite.config.js'].forEach(walk);
 return h.digest('hex');
}
function safeFor(page,s){return page.evaluate(vals=>['top','right','bottom','left'].forEach((k,i)=>document.documentElement.style.setProperty('--ark-physical-safe-'+k,vals[i]+'px','important')),s);}
async function rotate(page,profile,o){
 const angle=o==='portrait'&&!profile.desktop?'90':'0';
 const size=profile[o];await safeFor(page,angle==='90'?profile.ps:profile.ls);
 await page.setViewportSize(size);
 await page.waitForFunction(({w,h,angle})=>document.documentElement.dataset.arkRotation===angle&&
   Math.abs((visualViewport?.width??innerWidth)-w)<=1&&Math.abs((visualViewport?.height??innerHeight)-h)<=1,
  {w:size.width,h:size.height,angle});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function metrics(page,targets){
 return page.evaluate(selectors=>{
  const box=e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top,right:r.right,bottom:r.bottom,w:r.width,h:r.height};};
  const frame=document.querySelector('#ark-frame'), app=document.querySelector('#app'), html=document.documentElement;
  const area=e=>({client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight],pos:[e.scrollLeft,e.scrollTop],box:box(e)});
  const style=getComputedStyle(frame), matrix=new DOMMatrixReadOnly(style.transform==='none'?undefined:style.transform);
  const angle=html.dataset.arkRotation;
  const nodes=[...new Set(selectors.flatMap(s=>[...document.querySelectorAll(s)]))].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible');
  return {angle,matrix:[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f],w:visualViewport?.width??innerWidth,h:visualViewport?.height??innerHeight,
   scroll:[scrollX,scrollY,visualViewport?.offsetLeft??0,visualViewport?.offsetTop??0],
   safe:['top','right','bottom','left'].map(s=>Number.parseFloat(getComputedStyle(html).getPropertyValue('--ark-physical-safe-'+s))),
   html:area(html),body:area(document.body),frame:area(frame),app:area(app),inert:app.inert,
   nodes:nodes.map(e=>{const b=box(e),x=b.x+b.w/2,y=b.y+b.h/2;return {...b,key:e.dataset.action||e.dataset.operator||e.dataset.open||e.dataset.battleSlot||e.dataset.battleAction||e.id||e.textContent.trim().slice(0,42),
    control:e instanceof HTMLButtonElement,enabled:!e.disabled,hit:e.contains(document.elementFromPoint(x,y))};})};
 },targets);
}
function expectLayout(layout,size,angle,safe,label,{minTouch=true}={}){
 assert.equal(layout.angle,angle,label+' wrong angle');
 const [a,b,c,d]=layout.matrix;
 if(angle==='90')assert(Math.abs(a)<.01&&b>.99&&c<-.99&&Math.abs(d)<.01,label+' not actually rotated +90° '+layout.matrix);
 else assert(Math.abs(a-1)<.01&&Math.abs(b)<.01&&Math.abs(c)<.01&&Math.abs(d-1)<.01,label+' landscape frame transformed');
 assert.deepEqual(layout.safe,safe,label+' safe-inset inputs not applied');
 assert(Math.abs(layout.w-size.width)<1.1&&Math.abs(layout.h-size.height)<1.1,label+' incorrect viewport');
 assert(!layout.inert,label+' interactive app incorrectly inert');
 assert(layout.scroll.every(n=>Math.abs(n)<1),label+' visual panning');
 for(const el of [layout.html,layout.body,layout.app]){
  assert(el.pos.every(n=>Math.abs(n)<1),label+' document or app moved');
  assert(el.scroll[0]<=el.client[0]+1&&el.scroll[1]<=el.client[1]+1,label+' logical overflow '+JSON.stringify(el));
 }
 assert(layout.frame.box.x>=-1&&layout.frame.box.y>=-1&&layout.frame.box.right<=layout.w+1&&layout.frame.box.bottom<=layout.h+1,label+' transformed frame outside physical viewport');
 assert(layout.nodes.length,label+' no inspected controls');
 for(const n of layout.nodes){
  assert(n.x>=safe[3]-1&&n.y>=safe[0]-1&&n.right<=layout.w-safe[1]+1&&n.bottom<=layout.h-safe[2]+1,label+' clipped/unsafe '+JSON.stringify(n));
  if(n.control&&minTouch)assert(n.w>=43.9&&n.h>=43.9,label+' undersized touch target '+JSON.stringify(n));
  if(n.control&&n.enabled)assert(n.hit,label+' unclickable visible target '+JSON.stringify(n));
 }
}
async function swipe(cdp,x,y,dx,dy){
 const p=t=>[{id:1,x:Math.round(x+t*dx),y:Math.round(y+t*dy)}];
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:p(0)});
 for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:p(i/6)});await new Promise(r=>setTimeout(r,21));}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function gestures(page,cdp,size){
 if(cdp){await swipe(cdp,size.width*.31,size.height*.68,0,-size.height*.40);await swipe(cdp,size.width*.29,size.height*.52,size.width*.42,0);}
 await page.mouse.move(size.width*.54,size.height*.47);await page.mouse.wheel(40,551);await page.waitForTimeout(150);
}
async function test(browser,p){
 const r={name:p.name,profile:p,passes:[],errors:[],layout:{},game:{}};
 report.results.push(r);
 const context=await browser.newContext({viewport:p.desktop?p.landscape:p.portrait,isMobile:!p.desktop,hasTouch:!p.desktop,deviceScaleFactor:p.desktop?1:2,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  window.__arkQANonce=Math.random().toString();
  window.__arkQAHistory=[];
  for(const name of ['pushState','replaceState']){const orig=history[name];history[name]=function(...args){window.__arkQAHistory.push(name);return orig.apply(this,args);};}
 });
 const page=await context.newPage();page.setDefaultTimeout(8000);
 const cdp=p.desktop?null:await context.newCDPSession(page);
 const locate=s=>page.locator(s);
 const save=s=>page.screenshot({path:path.join(out,p.name+'-'+s+'.png')});
 const pass=s=>r.passes.push(s);
 const capture=(s,targets)=>metrics(page,targets).then(m=>{r.layout[s]=m;return m;});
 const gestureTap=async (selector)=>{
  const loc=locate(selector);await loc.waitFor({state:'visible'});
  const point=await loc.evaluate(e=>{
   const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
   return {x,y,hit:e.contains(document.elementFromPoint(x,y))};
  });
  assert(point.hit,selector+' failed physical hit test: '+JSON.stringify(point));
  if(p.desktop)await page.mouse.click(point.x,point.y);else await page.touchscreen.tap(point.x,point.y);
 };
 const state=()=>locate(sel.battle).evaluate(e=>({phase:e.dataset.phase,wave:e.dataset.wave,units:e.dataset.units,paused:e.dataset.paused,
  stats:Object.fromEntries([...e.querySelectorAll('[data-stat]')].map(n=>[n.dataset.stat,n.textContent.trim()])),pads:[...e.querySelectorAll('[data-battle-slot][aria-pressed=true]')].map(n=>n.dataset.battleSlot)}));
 page.on('pageerror',e=>r.errors.push(e.message));
 page.on('response',res=>{if(res.status()>=400&&!res.url().endsWith('/favicon.ico'))r.errors.push(res.status()+' '+res.url());});
 try{
  await page.goto(base,{waitUntil:'networkidle'});
  const startAngle=p.desktop?'0':'90',startSize=p.desktop?p.landscape:p.portrait,startSafe=p.desktop?p.ls:p.ps;
  await rotate(page,p,p.desktop?'landscape':'portrait');
  await locate(sel.head).waitFor({state:'visible'});
  const nonce=await page.evaluate(()=>window.__arkQANonce);
  const lobbySel=[sel.head,sel.controls];
  expectLayout(await capture('lobby',lobbySel),startSize,startAngle,startSafe,'lobby',{minTouch:!p.desktop});
  await gestures(page,cdp,startSize);
  expectLayout(await capture('lobbyAfterInput',lobbySel),startSize,startAngle,startSafe,'lobby after gestures',{minTouch:!p.desktop});
  await save('lobby');
  pass(p.desktop?'desktop lobby stays upright and fits':'mobile portrait displays sideways, notch-safe playable lobby with no scroll');
  await gestureTap(sel.roster);await locate(sel.dossier).waitFor({state:'visible'});
  await gestureTap('#ark-dialog [data-operator="mira"]');
  assert.equal(await locate(sel.dossier+' h3').innerText(),'Mira');
  expectLayout(await capture('dossier',[sel.dialog,sel.close,'#ark-dialog [data-operator]']),startSize,startAngle,startSafe,'dossier',{minTouch:!p.desktop});
  await save('dossier');await gestureTap(sel.close);await locate(sel.dialog).waitFor({state:'hidden'});
  await gestureTap(sel.ops);await locate(sel.cta).waitFor({state:'visible'});
  expectLayout(await capture('operations',[sel.dialog,sel.cta,sel.close]),startSize,startAngle,startSafe,'operations',{minTouch:!p.desktop});
  await save('operations');
  pass('real physical pointer opens Operations, selects Mira dossier, and closes modal');
  if(!p.desktop){
   await locate(sel.cta).focus();
   await rotate(page,p,'landscape');
   assert.equal(await locate(sel.dialog+'[open] #panel-title').innerText(),'Operations');
   assert(await locate(sel.cta).evaluate(e=>e===document.activeElement),'Operations focus lost on viewport rotation');
   expectLayout(await capture('operationsLandscape',[sel.dialog,sel.cta,sel.close]),p.landscape,'0',p.ls,'Operations after rotate');
   await rotate(page,p,'portrait');
   assert(await locate(sel.cta).evaluate(e=>e===document.activeElement),'Operations focus lost rotating back');
   pass('same Operations dialog and focus survive turning phone each way');
  }else{
   await rotate(page,p,'portrait');await locate(sel.dialog+'[open]').waitFor();assert.equal(await locate('html').getAttribute('data-ark-rotation'),'0');
   await rotate(page,p,'landscape');await locate(sel.dialog+'[open]').waitFor();
   pass('wide desktop remains upright even after resizing');
  }
  await gestureTap(sel.cta);await locate(sel.stage+' canvas').waitFor({state:'visible'});
  const battleSel=[sel.stage,'#ark-battle .ark-battle-top','#ark-battle .ark-battle-controls',sel['battle-controls']];
  expectLayout(await capture('battlePrepare',battleSel),startSize,startAngle,startSafe,'battle preparation',{minTouch:!p.desktop});
  await gestureTap('#ark-battle [data-battle-slot="0"]');await gestureTap('#ark-battle [data-battle-action="deploy"]');
  assert.equal((await state()).units,'1');
  await gestureTap('#ark-battle [data-battle-action="launch"]');
  await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.phase==='active');
  await page.waitForTimeout(550);r.game.start=await state();
  assert.notEqual(r.game.start.paused,'true');
  await save('battle-active');
  await gestures(page,cdp,startSize);
  expectLayout(await capture('battleActive',battleSel),startSize,startAngle,startSafe,'active battle after gestures',{minTouch:!p.desktop});
  pass('real pad/deploy and launch hits run battle with full safe-area controls');
  if(!p.desktop){
   await rotate(page,p,'landscape');r.game.landscape=await state();
   expectLayout(await capture('battleLandscape',battleSel),p.landscape,'0',p.ls,'active landscape war room');
   await save('battle-landscape');
   await rotate(page,p,'portrait');r.game.portraitAgain=await state();
   expectLayout(await capture('battlePortraitAgain',battleSel),p.portrait,'90',p.ps,'active rotated portrait war room');
   for(const stage of [r.game.landscape,r.game.portraitAgain]){
    assert.equal(stage.phase,'active');assert.equal(stage.wave,r.game.start.wave);assert.equal(stage.units,'1');assert.deepEqual(stage.pads,r.game.start.pads);assert.notEqual(stage.paused,'true');
   }
   await page.waitForFunction(s=>Number(document.querySelector('#ark-battle [data-stat="energy"]')?.textContent)>s,Number(r.game.portraitAgain.stats.energy),{timeout:12000});
   r.game.portraitProgress=await state();await save('battle-portrait-progress');
   pass('battle remains live and keeps wave/deployed pad across real viewport flips, including gameplay progress in portrait');
  }
  await gestureTap('#ark-battle [data-battle-action="exit"]');await locate(sel.battle).waitFor({state:'hidden'});
  await locate(sel.head).waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__arkQANonce),nonce);
  assert.deepEqual(await page.evaluate(()=>window.__arkQAHistory),[]);
  assert.deepEqual(r.errors,[]);
  pass('exit restores lobby with no reload, History API writes or missing files');
  r.ok=true;
  const old=path.join(out,p.name+'-FAIL.png');if(fs.existsSync(old))fs.unlinkSync(old);
 }catch(e){r.failure=e.stack||e.message;r.ok=false;await save('FAIL').catch(()=>{});}
 finally{await context.close();fs.writeFileSync(path.join(out,'forced-landscape-results.json'),JSON.stringify(report,null,2)+'\n');}
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});report.sourceSha256=sha();
 const gl=process.env.ARK_TEST_NATIVE==='1';
 const browser=await chromium.launch({headless:true,executablePath:binary,args:gl?
   ['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl','--disable-gpu']});
 report.browser=browser.version();report.mode=gl?'SwiftShader capable':'WebGL disabled';
 try{
  const only=process.env.ARK_TEST_PROFILES?.split(',')||profiles.map(p=>p.name);
  for(const p of profiles)if(only.includes(p.name))await test(browser,p);
 }finally{await browser.close();}
 for(const p of report.results)console.log(p.name+': '+(p.ok?'PASS':'FAIL '+p.failure)+' ('+p.passes.length+' groups)');
 if(!report.results.length||report.results.some(p=>!p.ok))process.exitCode=1;
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
