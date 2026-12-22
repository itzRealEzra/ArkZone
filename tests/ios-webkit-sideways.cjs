#!/usr/bin/env node
/* Headless Linux WebKit, not native iOS Safari or a physical device. */
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {webkit}=require('playwright');
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const url=process.env.ARK_TEST_URL||'http://127.0.0.1:4173/';
const out=process.env.ARK_TEST_EVIDENCE||path.resolve(__dirname,'../artifacts/qa/webkit-sideways');
const force2D=process.env.ARK_WEBKIT_MODE==='canvas2d';
const p={w:390,h:844,rotation:'90',insets:{left:0,right:0,top:47,bottom:34}};
const l={w:844,h:390,rotation:'0',insets:{left:47,right:47,top:0,bottom:21}};
const result={url,engine:'Linux WPE WebKit 27.2, emulated touch at DPR 2',mode:force2D?'canvas2d':'native',checks:[],errors:[],evidence:{}};
const lobby='main [data-open=operations]';
const play='#ark-dialog [data-action=start-playtest]';
const battle='#ark-battle';
const exit='#ark-battle [data-battle-action=exit]';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mark=label=>result.checks.push(label);
async function setSize(page,device){
  await page.setViewportSize({width:device.w,height:device.h});
  await page.evaluate(insets=>Object.entries(insets).forEach(([side,value])=>document.documentElement.style.setProperty(`--ark-physical-safe-${side}`,`${value}px`,'important')),device.insets);
  await page.waitForFunction(({w,h,rotation})=>{
    const root=document.documentElement,frame=document.querySelector('#ark-frame');
    const b=document.querySelector('#ark-viewport')?.getBoundingClientRect();
    return root.dataset.arkRotation===rotation && Math.floor(visualViewport.width)===w && Math.floor(visualViewport.height)===h && b?.width===w && b?.height===h && frame?.clientWidth===(rotation==='90'?h:w) && frame?.clientHeight===(rotation==='90'?w:h);
  },device);
}
async function settings(page,device,label,selector){
  const evidence=await page.evaluate(selector=>{
    scrollTo(300,300);
    const roots=['html','body','#ark-viewport','#ark-frame','#app'].map(s=>document.querySelector(s));
    const nodes=[...document.querySelectorAll(selector)].filter(e=>!!e.getClientRects().length && getComputedStyle(e).visibility!=='hidden').map(e=>{
      const b=e.getBoundingClientRect();const x=(b.left+b.right)/2,y=(b.top+b.bottom)/2;
      return {key:e.dataset.battleAction||e.dataset.battleSlot||e.dataset.open||e.dataset.action||e.tagName,button:e.tagName==='BUTTON',enabled:!e.disabled,x,y,top:b.top,right:b.right,bottom:b.bottom,left:b.left,w:b.width,h:b.height,hit:e.contains(document.elementFromPoint(x,y))};
    });
    return {rotation:document.documentElement.dataset.arkRotation,dpr:devicePixelRatio,offset:[scrollX,scrollY,visualViewport.offsetLeft,visualViewport.offsetTop],nodes,roots:roots.map(e=>({id:e.id||e.tagName,size:[e.clientWidth,e.clientHeight],scroll:[e.scrollLeft,e.scrollTop],content:[e.scrollWidth,e.scrollHeight]}))};
  },selector);
  result.evidence[label]=evidence;
  assert.equal(evidence.rotation,device.rotation);assert.deepEqual(evidence.offset,[0,0,0,0]);assert(evidence.nodes.length,`${label} has no matching visible nodes`);
  for(const r of evidence.roots) {
    // The outer wrapper clips the rotated logical frame; its content bounds
    // can include the untransformed rectangle but it must never actually scroll.
    assert.deepEqual(r.scroll,[0,0],`${label} root panned: ${JSON.stringify(r)}`);
  }
  const i=device.insets;
  for(const n of evidence.nodes){
    assert(n.top>=i.top-1&&n.right<=device.w-i.right+1&&n.bottom<=device.h-i.bottom+1&&n.left>=i.left-1,`${label} out of physical safe rectangle: ${JSON.stringify(n)}`);
    if(n.button&&n.enabled)assert(n.hit&&n.w>=43.5&&n.h>=43.5,`${label} obstructed/small hit target: ${JSON.stringify(n)}`);
  }
}
async function tap(page,selector){
  const target=page.locator(selector).first();await target.waitFor();
  const point=await target.evaluate(e=>{const b=e.getBoundingClientRect(),x=(b.left+b.right)/2,y=(b.top+b.bottom)/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y))};});
  assert(point.hit, `Tap at physical coordinates ${JSON.stringify(point)} misses ${selector}`);
  await page.touchscreen.tap(point.x,point.y);
}
async function state(page){return page.locator(battle).evaluate(e=>({phase:e.dataset.phase,units:e.dataset.units,wave:e.dataset.wave,paused:e.dataset.paused,selected:e.querySelector('[aria-pressed=true]')?.dataset.battleSlot,used:[...e.querySelectorAll('.ark-pad--used')].map(n=>n.dataset.battleSlot),energy:Number(e.querySelector('[data-stat=energy]').textContent)}));}
async function canvas(page,selector,label,blackCheck=false){
  await page.locator(selector).waitFor();
  await page.waitForFunction(selector=>{
    const e=document.querySelector(selector);return e?.clientWidth>10&&e.clientHeight>10&&Math.abs(e.width/e.clientWidth-e.height/e.clientHeight)<.03;
  },selector);
  const stats=await page.locator(selector).evaluate(e=>({w:e.width,h:e.height,logical:[e.clientWidth,e.clientHeight],renderer:e.dataset.renderer||e.parentElement.dataset.renderer}));
  if(blackCheck){
    const b=await page.locator(selector).boundingBox();
    const clip={x:Math.ceil(b.x+b.width*.16),y:Math.ceil(b.y+b.height*.16),width:Math.floor(b.width*.68),height:Math.floor(b.height*.68)};
    // Native compositor can emit a blank swap immediately after a resize; poll
    // briefly instead of accepting a frame before the arena has actually painted.
    for(let i=0;i<5;i++){
      const im=PNG.sync.read(await page.screenshot({clip,scale:'css',animations:'disabled'}));
      let dark=0;for(let j=0;j<im.data.length;j+=4)if(im.data[j]+im.data[j+1]+im.data[j+2]<24)dark++;
      stats.blackRatio=dark/(im.width*im.height);
      if(stats.blackRatio<.5)break;await pause(175);
    }
    assert(stats.blackRatio<.5,`${label} rendered a black battlefield`);
  }
  assert.equal(stats.renderer,force2D?'canvas2d':'threejs',`${label} renderer mismatch`);
  result.evidence[label]=stats;
}
const shot=(page,name)=>page.screenshot({path:path.join(out,`${name}.png`),animations:'disabled'});
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await webkit.launch();result.browser=browser.version();
 const context=await browser.newContext({viewport:{width:p.w,height:p.h},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(force=>{
   const changes=[];Object.defineProperty(window,'__arkHistoryQA',{value:changes});
   for(const n of ['pushState','replaceState']){const f=history[n];history[n]=function(...args){changes.push(n);return f.apply(this,args);};}
   if(force){const f=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:f.call(this,type,...args);};}
 },force2D);
 const page=await context.newPage();page.setDefaultTimeout(11000);
 page.on('pageerror',e=>result.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))result.errors.push(`${r.status()} ${r.url()}`);});
 try {
   await page.goto(url,{waitUntil:'networkidle'});
   await setSize(page,p);
   await settings(page,p,'sideways lobby','main h1, main button, nav button, header button');
   await canvas(page,'.az-showcase canvas','sideways lobby canvas');
   await shot(page,'portrait-lobby');
   await tap(page,lobby);
   const modal=page.locator('#ark-dialog');await modal.waitFor();
   assert(await modal.evaluate(e=>e.matches(':modal')));
   await settings(page,p,'sideways modal','#ark-dialog [data-close], #ark-dialog [data-action=start-playtest]');
   const start=page.locator(play);await start.focus();
   await setSize(page,l);
   assert(await modal.evaluate(e=>e.matches(':modal')),'rotation unexpectedly closed Operations');
   assert(await start.evaluate(e=>document.activeElement===e),'rotation did not retain dialog focus');
   await settings(page,l,'landscape modal','#ark-dialog [data-close], #ark-dialog [data-action=start-playtest]');
   await setSize(page,p);await shot(page,'portrait-operations');
   mark('Sideways lobby receives native touch; rotated Operations remains a native modal and holds focus through a posture change.');
   await tap(page,play);await page.locator(battle).waitFor();
   await settings(page,p,'sideways battle','#ark-stage,#ark-battle button');
   await canvas(page,'#ark-stage canvas','sideways prep canvas',true);
   await tap(page,'[data-battle-slot="0"]');await tap(page,'[data-battle-action=deploy]');
   const prep=await state(page);assert.equal(prep.units,'1');assert.deepEqual(prep.used,['0']);
   await tap(page,'[data-battle-action=launch]');
   await page.waitForFunction(start=>Number(document.querySelector('[data-stat=energy]').textContent)>start,prep.energy,{timeout:16000});
   const running=await state(page);assert.equal(running.phase,'active');assert.notEqual(running.paused,'true');
   await canvas(page,'#ark-stage canvas','sideways active canvas',true);await shot(page,'portrait-battle');
   mark('Native touch in sideways battle selects, deploys, launches, and simulation advances supply while physically portrait.');
   const same=await page.locator(battle).elementHandle();
   await setSize(page,l);
   await settings(page,l,'landscape live battle','#ark-stage,#ark-battle button');
   await canvas(page,'#ark-stage canvas','landscape live canvas',true);
   assert(await same.evaluate(e=>e.isConnected),'landscape remounted the battle');
   const changed=await state(page);assert.equal(changed.units,running.units);assert.deepEqual(changed.used,running.used);assert(changed.energy>=running.energy&&+changed.wave>=+running.wave);assert.notEqual(changed.paused,'true');
   await shot(page,'landscape-battle');
   await setSize(page,p);assert(await same.evaluate(e=>e.isConnected),'returning to sideways remounted the battle');
   await tap(page,exit);await page.locator(battle).waitFor({state:'detached'});
   assert(await page.locator(lobby).evaluate(e=>document.activeElement===e));
   mark('The same battle remains live through both orientations; sideways exit works and restores lobby focus.');
   assert.equal(page.url(),url);assert.deepEqual(await page.evaluate(()=>window.__arkHistoryQA),[]);assert.deepEqual(result.errors,[]);
   mark('Physically notch-safe targets, fixed scroll origin, correct backing aspect, no blank battle canvas, resource/runtime errors, or history changes.');
   result.ok=true;
 }catch(e){result.failure=e.stack||String(e);await shot(page,'failed').catch(()=>{});}
 finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');}
 console.log(`${result.ok?'PASS':'FAIL'} WebKit ${result.browser} ${result.mode}: ${result.checks.length} groups`);
 if(!result.ok){console.error(result.failure);process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1;});
