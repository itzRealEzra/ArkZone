#!/usr/bin/env node
/* Linux WebKit browser test: portrait gate and rotation during an active battle. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webkit } = require('playwright');
const { PNG } = require(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'lib/utilsBundle.js'));
const url = process.env.ARK_TEST_URL || 'http://127.0.0.1:4173/';
const out = process.env.ARK_TEST_EVIDENCE || path.join(__dirname, '../artifacts/qa/webkit-landscape-only');
const gateSelector = '#ark-orientation-lock';
const report = { url, platform: 'Linux headless WPE WebKit, touch emulation at DPR 2', checks: [], errors: [], details: {} };
const landscape = { w:844,h:390,insets:{left:47,right:47,top:0,bottom:21} };
const portrait = { w:390,h:844,insets:{left:0,right:0,top:47,bottom:34} };
const mark = name => report.checks.push(name);

async function size(page, profile) {
  await page.setViewportSize({width:profile.w,height:profile.h});
  await page.evaluate(insets => {
    for (const [name,value] of Object.entries(insets)) document.documentElement.style.setProperty(`--ark-safe-${name}`,`${value}px`,'important');
  },profile.insets);
  await page.waitForFunction(({w,h}) => Math.floor(visualViewport.width)===w && Math.floor(visualViewport.height)===h &&
    getComputedStyle(document.documentElement).getPropertyValue('--ark-height').trim()===`${h}px`,profile);
}
async function viewportCheck(page,name,profile,selectors) {
  const bounds = await page.evaluate(({selectors,gateSelector}) => {
    // Stronger than checking CSS alone. A scroll container may still pan if scrollTo is honored.
    window.scrollTo(400,700);
    const rooted = [document.documentElement,document.body,document.querySelector('#app')];
    const v = {w:innerWidth,h:innerHeight,dx:scrollX,dy:scrollY,visualX:visualViewport.offsetLeft,visualY:visualViewport.offsetTop};
    const parents = rooted.map(e=>({el:e.id||e.tagName,clientW:e.clientWidth,clientH:e.clientHeight,scrollW:e.scrollWidth,scrollH:e.scrollHeight,scrollX:e.scrollLeft,scrollY:e.scrollTop}));
    const visible = e => e.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
    const targets = [...document.querySelectorAll(selectors)].filter(visible).map(e=>{
      const b=e.getBoundingClientRect();return {name:e.dataset.open||e.dataset.battleAction||e.dataset.battleSlot||e.id||e.tagName,left:b.left,right:b.right,top:b.top,bottom:b.bottom,w:b.width,h:b.height,hit:e.contains(document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2)),button:e.tagName==='BUTTON',enabled:!e.disabled};
    });
    const gate = document.querySelector(gateSelector);const r=gate.getBoundingClientRect();
    const focus = document.activeElement;
    return {v,parents,targets,gate:{text:gate.textContent,role:gate.getAttribute('role'),nativeModal:gate.matches(':modal'),visible:!!visible(gate),left:r.left,right:r.right,top:r.top,bottom:r.bottom,containsFocus:gate.contains(focus)},focus:focus.dataset.battleAction||focus.dataset.open||focus.id||focus.tagName};
  },{selectors,gateSelector});
  report.details[name]=bounds;
  assert.deepEqual(bounds.v,{w:profile.w,h:profile.h,dx:0,dy:0,visualX:0,visualY:0},`${name}: window or visual viewport panned`);
  for(const e of bounds.parents) {
    assert(e.scrollW<=e.clientW+1 && e.scrollH<=e.clientH+1 && !e.scrollX && !e.scrollY,`${name}: shell/player scroll ${JSON.stringify(e)}`);
  }
  const {insets}=profile;
  assert(bounds.targets.length,`${name}: no visible focusable/visual targets matched ${selectors}`);
  for(const e of bounds.targets) {
    assert(e.left>=insets.left-1 && e.right<=profile.w-insets.right+1 && e.top>=insets.top-1 && e.bottom<=profile.h-insets.bottom+1,`${name}: clipped in safe area ${JSON.stringify(e)}`);
    if(e.button&&e.enabled)assert(e.hit&&e.w>=43.5&&e.h>=43.5,`${name}: button clipped/small/obscured ${JSON.stringify(e)}`);
  }
  return bounds;
}
async function blockedControls(page, selector, gate) {
  await gate.waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  return await page.evaluate(({selector,gateSelector})=>{
    const gate=document.querySelector(gateSelector), control=document.querySelector(selector);
    const isGate=e=>e===gate||gate.contains(e);
    const before=isGate(document.activeElement);
    control?.focus({preventScroll:true});
    const focusEscaped=document.activeElement===control;
    const b=control?.getBoundingClientRect();
    const atControl=b?.width && b?.height ? document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,(b.left+b.right)/2)),Math.max(0,Math.min(innerHeight-1,(b.top+b.bottom)/2))) : null;
    return {gateFocused:before||isGate(document.activeElement),focusEscaped,gameHit:!!atControl&&control.contains(atControl),dismiss:!!gate.querySelector('button,[data-dismiss-rotate]'),gameAriaHidden:!!control?.closest('[inert],[aria-hidden="true"],[hidden]')};
  },{selector,gateSelector});
}
async function battleState(page) {
  return await page.locator('#ark-battle').evaluate(e=>({ phase:e.dataset.phase,units:e.dataset.units,wave:e.dataset.wave,paused:e.dataset.paused,
    meter:[...e.querySelectorAll('[data-stat]')].map(n=>n.textContent),used:[...e.querySelectorAll('.ark-pad--used')].map(n=>n.dataset.battleSlot), status:e.querySelector('[data-battle-message]').textContent,
  }));
}
async function screenshot(page,name) { await page.screenshot({path:path.join(out,`${name}.png`),animations:'disabled'}); }
async function verifyCanvas(page, selector, phase, {blackCheck=false}={}) {
  const canvas = page.locator(selector);
  await canvas.waitFor();
  await page.waitForFunction(selector => {
    const c=document.querySelector(selector),b=c?.getBoundingClientRect();
    return c?.height>30 && b.width>30 && b.height>30 && Math.abs(c.width/b.width-c.height/b.height)<.035;
  },selector);
  const details = await canvas.evaluate(c=>({width:c.width,height:c.height,css:[c.clientWidth,c.clientHeight],renderer:c.dataset.renderer||c.parentElement.dataset.renderer}));
  if(blackCheck){
    const b=await canvas.boundingBox();
    const clip={x:Math.ceil(b.x+b.width*.2),y:Math.ceil(b.y+b.height*.15),width:Math.floor(b.width*.62),height:Math.floor(b.height*.64)};
    const png=PNG.sync.read(await page.screenshot({clip,scale:'css',animations:'disabled'}));
    let black=0; for(let i=0;i<png.data.length;i+=4)if(png.data[i]+png.data[i+1]+png.data[i+2]<23)black++;
    details.blackRatio=black/(png.width*png.height);
    assert(details.blackRatio<.5,`${phase}: battle paint is black despite usable bounds`);
  }
  report.details[phase]=details;
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await webkit.launch();report.version=browser.version();
  const context=await browser.newContext({viewport:{width:portrait.w,height:portrait.h},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await context.addInitScript(mode=>{
    const logs=[];Object.defineProperty(window,'__historyTest',{value:logs});
    for(const key of ['pushState','replaceState']){const call=history[key];history[key]=function(...args){logs.push(key);return call.apply(this,args);};}
    try { localStorage.setItem('arkzone.rotation-dismissed.v2','true'); } catch {}
    if(mode==='canvas2d') {const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};}
  },process.env.ARK_WEBKIT_MODE);
  const page=await context.newPage();page.setDefaultTimeout(9000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push(`${r.status()} ${r.url()}`)});
  const gate=page.locator(gateSelector);
  try {
    await page.goto(url,{waitUntil:'networkidle'});
    await size(page,portrait);
    await gate.waitFor();
    assert.match(await gate.innerText(), /rotat|landscape/i);
    assert(await page.locator('#ark-orientation-title').evaluate(e=>document.activeElement===e),'portrait should focus the rotate guidance');
    const initial=await blockedControls(page,'.az-dispatch-primary',gate);
    report.details.initialBlock=initial;
    assert(!initial.dismiss&&!initial.focusEscaped&&!initial.gameHit&&initial.gameAriaHidden,'portrait old dismissal bypass or keyboard/pointer interaction leaked');
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
    assert(await gate.isVisible(),'portrait gate is dismissible by keyboard');
    assert.equal(await page.getByRole('button',{name:/operations/i}).count(),0,'portrait gate leaves game controls in accessibility tree');
    // The gate may cover the natural viewport edge-to-edge: only text must lie inside the mock safe area.
    const textTargets = `${gateSelector} :is(h1,h2,strong,p)`;
    const initialLayout=await viewportCheck(page,'portrait cold load',portrait,textTargets);
    assert(initialLayout.gate.nativeModal,'portrait rotate gate is not in the native top layer');
    assert.equal(await page.getAttribute('html','data-ark-orientation'),'portrait');
    assert.equal(await page.locator('#app[inert]').count(),1);
    await screenshot(page,'portrait-gate');
    mark('Cold portrait is gated despite a stored legacy dismissal; touch/keyboard and accessibility tree cannot reach the lobby. No scroll.');

    await size(page,landscape); await gate.waitFor({state:'hidden'});
    assert.equal(await page.getAttribute('html','data-ark-orientation'),'landscape');
    assert.equal(await page.locator('#app[inert]').count(),0);
    await verifyCanvas(page,'.az-showcase canvas','lobby canvas');
    await viewportCheck(page,'landscape lobby',landscape,'main h1,main button,nav button,header button');
    const operations=page.locator('main [data-open=operations]');
    await operations.tap();
    const dialog=page.locator('#ark-dialog');await dialog.waitFor();
    await dialog.locator('[data-action=start-playtest]').tap();
    const exit=page.locator('[data-battle-action=exit]');
    const board=page.locator('#ark-battle');
    await board.waitFor();
    await page.locator('[data-battle-slot="0"]').tap();
    await page.locator('[data-battle-action=deploy]').tap();
    await page.locator('[data-battle-action=launch]').tap();
    await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.phase==='active');
    await exit.focus();
    assert(await exit.evaluate(e=>document.activeElement===e));
    const sameBattle=await board.elementHandle();
    await verifyCanvas(page,'#ark-stage canvas','initial battle canvas',{blackCheck:true});
    const before=await battleState(page);assert.equal(before.units,'1');
    await screenshot(page,'landscape-active');
    mark('Landscape loaded the rendered lobby, opened Operations by touch, deployed Kestrel and launched a battle.');

    await size(page,portrait);await gate.waitFor();
    await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.paused==='true');
    const blockedBattle=await blockedControls(page,'[data-battle-action=exit]',gate);
    report.details.battleBlock=blockedBattle;
    assert(!blockedBattle.dismiss&&!blockedBattle.gameHit&&!blockedBattle.focusEscaped&&blockedBattle.gameAriaHidden,'portrait battle actions remained accessible');
    // Escape would normally exit the battle. It must not do so while the orientation gate is showing.
    await page.keyboard.press('Escape');assert(await gate.isVisible());
    assert(await sameBattle.evaluate(e=>e.isConnected),'Escape exited or replaced the battle behind the gate');
    assert.equal(await page.getByRole('button',{name:'Back to lobby'}).count(),0,'game action accessible behind rotate gate');
    const frozen=await battleState(page);
    await page.waitForTimeout(1800);
    assert.deepEqual(await battleState(page),frozen,'game state advanced while paused in portrait');
    await viewportCheck(page,'portrait mid-battle',portrait,textTargets);
    await screenshot(page,'portrait-mid-battle');
    mark('Mid-battle portrait blocks touch, Tab, and Escape; prior active battle remains mounted and paused. No scroll.');

    await size(page,landscape);await gate.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('#ark-battle')?.dataset.paused!=='true');
    assert(await sameBattle.evaluate(e=>e.isConnected),'returning to landscape recreated active battle');
    await verifyCanvas(page,'#ark-stage canvas','resumed battle canvas',{blackCheck:true});
    const resumed=await battleState(page);
    assert.equal(resumed.units,frozen.units);assert.equal(resumed.wave,frozen.wave);assert.deepEqual(resumed.used,frozen.used);assert.equal(resumed.phase,frozen.phase);
    assert(await exit.evaluate(e=>document.activeElement===e),'returning from gate did not restore previously focused battle action');
    await viewportCheck(page,'landscape resumed battle',landscape,'#ark-stage,#ark-battle button');
    await screenshot(page,'landscape-resumed');
    mark('Returning to landscape resumes the same rendered battle, preserves unit/wave placement and restores prior focus.');
    await exit.tap();await board.waitFor({state:'detached'});await operations.waitFor();
    assert(await operations.evaluate(e=>document.activeElement===e),'exiting did not restore Operations focus');
    assert.deepEqual(await page.evaluate(()=>window.__historyTest),[]);
    assert.equal(page.url(),url);
    assert.deepEqual(report.errors,[]);
    mark('Exit works; lobby focus restored, history and URL unchanged, no resource or runtime errors.');
    report.ok=true;
  }catch(error){report.failure=error.stack||String(error);await screenshot(page,'failed').catch(()=>{});}
  finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');}
  console.log(`${report.ok?'PASS':'FAIL'} WebKit ${report.version}, ${report.checks.length} groups`);
  if(!report.ok){console.error(report.failure);process.exitCode=1;}
})().catch(error=>{console.error(error);process.exitCode=1;});
