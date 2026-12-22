#!/usr/bin/env node
/* Linux Playwright WebKit layout check. This is not Safari on a physical iPhone. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webkit } = require('playwright');
// The pinned Playwright tool already ships the PNG decoder; no game dependency.
const { PNG } = require(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'lib/utilsBundle.js')); 

const address = process.env.ARK_TEST_URL || 'http://127.0.0.1:4173/';
const out = process.env.ARK_TEST_EVIDENCE || path.join(__dirname, '../artifacts/qa/ios-webkit');
const result = { url: address, platform: 'Linux headless WPE WebKit (mobile emulation)', checks: [], errors: [], snapshots: {} };
const width = 844;
let safe = { top: 0, right: 47, bottom: 21, left: 47 };
const appTargets = 'header button, main h1, main button, nav button';
const battleTargets = '#ark-stage, #ark-battle button';
const save = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled' });
const mode = process.env.ARK_WEBKIT_MODE || 'default';
result.mode = mode;

function backingMatchesCss(b,label) {
  assert(b.width>0 && b.height>0 && b.css[0]>0 && b.css[1]>0, `${label}: empty canvas dimensions`);
  assert(Math.abs(b.width/b.css[0]-b.height/b.css[1]) < .025, `${label}: stale/skewed canvas backing ${JSON.stringify(b)}`);
}
async function assertPainted(page,selector,label){
  const b=await page.locator(selector).boundingBox();
  const clip={x:Math.ceil(b.x+b.width*.17),y:Math.ceil(b.y+b.height*.13),width:Math.floor(b.width*.66),height:Math.floor(b.height*.65)};
  const png=PNG.sync.read(await page.screenshot({clip,scale:'css',animations:'disabled'}));
  let clear=0,max=0,min=255;
  for(let i=0;i<png.data.length;i+=4){
    const lum=(png.data[i]*2+png.data[i+1]*6+png.data[i+2]*2)/10;
    if(lum<8)clear++; max=Math.max(lum,max); min=Math.min(lum,min);
  }
  result.snapshots[label]={blackRatio:clear/(png.width*png.height), luminanceVariation:max-min};
  assert(result.snapshots[label].blackRatio<.5 && max-min>24, `${label}: canvas is blank/flat ${JSON.stringify(result.snapshots[label])}`);
}

async function mockSafe(page, insets) {
  await page.evaluate(insets => {
    for (const [side, n] of Object.entries(insets)) document.documentElement.style.setProperty(`--ark-safe-${side}`, `${n}px`, 'important');
  }, insets);
}
async function viewport(page, height, w = width) {
  await page.setViewportSize({ width: w, height });
  await page.waitForFunction(({ w, height }) => {
    const style = getComputedStyle(document.documentElement);
    return Math.abs((window.visualViewport?.height ?? innerHeight) - height) <= 1 &&
      Math.abs((window.visualViewport?.width ?? innerWidth) - w) <= 1 &&
      style.getPropertyValue('--ark-height').trim() === `${height}px`;
  }, { w, height });
}
async function inspect(page, name, selector, height, w = width) {
  const rows = await page.evaluate(selector => {
    const root = document.documentElement, style = getComputedStyle(root);
    function rect(e) { const r=e.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:r.width,h:r.height}; }
    return {
      viewport: [innerWidth, innerHeight, visualViewport?.offsetLeft ?? 0, visualViewport?.offsetTop ?? 0, scrollX, scrollY],
      insets: Object.fromEntries(['top','right','bottom','left'].map(s=>[s,parseFloat(style.getPropertyValue(`--ark-safe-${s}`))])),
      scroll: [root, document.body, document.querySelector('#app')].map(e=>({tag:e.id||e.tagName,w:e.scrollWidth,h:e.scrollHeight,x:e.scrollLeft,y:e.scrollTop})),
      nodes: [...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length && getComputedStyle(e).visibility!=='hidden').map(e=>{
        const b=rect(e), hit=e.contains(document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2));
        return { id:e.dataset.open||e.dataset.battleAction||e.dataset.battleSlot||e.getAttribute('aria-label')||e.id||e.tagName, button:e.tagName==='BUTTON', enabled:!e.disabled, hit,...b };
      }),
    };
  }, selector);
  result.snapshots[name] = rows;
  assert.deepEqual(rows.viewport, [w,height,0,0,0,0], `${name}: wrong/panned viewport`);
  assert.deepEqual(rows.insets, safe, `${name}: mock insets not applied`);
  for (const box of rows.scroll) assert(box.x === 0 && box.y === 0 && box.w <= w + 1 && box.h <= height + 1, `${name}: ${box.tag} scroll/overflow ${JSON.stringify(box)}`);
  assert(rows.nodes.length, `${name}: no matching visible targets`);
  for (const t of rows.nodes) {
    assert(t.left >= safe.left - 1 && t.right <= w - safe.right + 1 && t.top >= safe.top - 1 && t.bottom <= height - safe.bottom + 1, `${name}: target clipped or unsafe ${JSON.stringify(t)}`);
    if (t.button && t.enabled) assert(t.h >= 43.5 && t.w >= 43.5 && t.hit, `${name}: small or blocked button ${JSON.stringify(t)}`);
  }
  return rows;
}

async function syntheticGuard(page, selector) {
  return page.evaluate(selector => {
    const target = document.querySelector(selector);
    const r = target.getBoundingClientRect();
    function series(dx,dy) {
      // Headless WPE does not expose a constructible Touch even though tap works.
      // A synthetic payload exercises the JS guard only, not browser edge gestures.
      const make = (x,y) => ({ target, identifier:4, clientX:x, clientY:y });
      const fire = (kind,touches,changedTouches) => {
        const event = new Event(kind,{bubbles:true,cancelable:true});
        Object.defineProperties(event,{touches:{value:touches},targetTouches:{value:touches},changedTouches:{value:changedTouches}});
        target.dispatchEvent(event); return event.defaultPrevented;
      };
      const x = r.left + r.width*.5, y = r.top+r.height*.5;
      const a = make(x,y), b = make(x+dx,y+dy);
      fire('touchstart',[a],[a]);
      const blocked = fire('touchmove',[b],[b]);
      fire('touchend',[],[b]);
      return blocked;
    }
    return {supported:true,horizontal:series(50,0),vertical:series(0,-50)};
  }, selector);
}

(async () => {
  fs.mkdirSync(out,{recursive:true});
  const browser = await webkit.launch();
  result.browser = browser.version();
  const context = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:Number(process.env.ARK_WEBKIT_DPR || 2), reducedMotion:'reduce' });
  await context.addInitScript(({mode,trace}) => {
    if(trace){
      const marks=[];window.__webKitQATrace=marks;
      const note = name => {
        const host=document.querySelector('.az-showcase');const cn=host?.querySelector('canvas');const r=host?.getBoundingClientRect();
        if(marks.length<1000)marks.push([Math.round(performance.now()),name,innerWidth,innerHeight,visualViewport?.width,r?.width,r?.height,cn?.width,cn?.height,document.hidden]);
      };
      for(const e of ['pageshow','resize','orientationchange','arkzoneviewportchange'])window.addEventListener(e,()=>note(e));
      visualViewport?.addEventListener('resize',()=>note('vv:resize'));
      document.addEventListener('visibilitychange',()=>note('visibilitychange'));
      const ro=window.ResizeObserver;
      window.ResizeObserver=class extends ro{ constructor(fn){super((records,obs)=>{note('ro:'+records[0]?.target.className);fn(records,obs);});} };
      const raf=window.requestAnimationFrame;
      window.requestAnimationFrame=function(fn){note('requestAnimFrame '+fn.name);return raf.call(this,t=>{note('runAnimFrame '+fn.name);fn(t);});};
    }
    const get = HTMLCanvasElement.prototype.getContext;
    if (mode !== 'default') HTMLCanvasElement.prototype.getContext = function(type, options) {
      if (type === 'webgl2' && mode === 'canvas2d') return null;
      if (type === 'webgl2' && mode === 'preserve') options={...options,preserveDrawingBuffer:true};
      return get.call(this,type,options);
    };
    const probe = [];
    Object.defineProperty(window,'__historyWrites',{value:probe});
    for (const key of ['pushState','replaceState']) {
      const original = history[key];
      history[key] = function(...args) { probe.push(key); return original.apply(this,args); };
    }
  },{mode,trace:process.env.ARK_WEBKIT_TRACE==='1'});
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => result.errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') result.errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) result.errors.push(`${r.status()} ${r.url()}`); });
  const modal = page.locator('#ark-dialog');
  const operations = page.locator('main button[data-open=operations]');
  const play = page.locator('#ark-dialog [data-action=start-playtest]');
  const exit = page.locator('#ark-battle [data-battle-action=exit]');
  const mark = name => result.checks.push(name);
  try {
    await page.goto(address,{waitUntil:'networkidle'});
    const orientation = page.locator('#ark-orientation-lock');
    await orientation.waitFor();
    await viewport(page,390);
    await orientation.waitFor({state:'hidden'});
    await mockSafe(page,safe);
    await page.locator('.az-showcase[data-rig-state=ready] canvas').waitFor();
    result.lobbyRenderer = await page.locator('.az-showcase canvas').getAttribute('data-renderer');
    await inspect(page,'lobby',appTargets,390);
    await page.waitForTimeout(550);
    result.lobbyBuffer = await page.locator('.az-showcase canvas').evaluate(c=>({width:c.width,height:c.height, css:[c.clientWidth,c.clientHeight]}));
    backingMatchesCss(result.lobbyBuffer,'lobby after rotation');
    await save(page,'lobby');
    mark('Portrait → 844×390 landscape; lobby/station controls fit mock notch offsets');

    result.lobbySyntheticGuards = await syntheticGuard(page,'main');
    if (result.lobbySyntheticGuards.supported) {
      assert(result.lobbySyntheticGuards.horizontal && result.lobbySyntheticGuards.vertical,'synthetic touch pan not suppressed on lobby');
    }
    await page.evaluate(() => scrollTo(600, 600));
    await inspect(page,'lobby-after-scroll',appTargets,390);
    mark('Synthetic pan payloads canceled; attempted document panning does not move the game');

    const previous = await page.evaluate(() => ({ href:location.href, n:history.length }));
    await operations.focus();
    await operations.tap();
    await modal.waitFor();
    assert(await modal.evaluate(e=>e.matches(':modal')),'Operation panel did not enter top layer');
    await inspect(page,'ops','#ark-dialog,#ark-dialog [data-close],#ark-dialog [data-action=start-playtest]',390);
    await save(page,'operations');
    await page.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});
    assert(await operations.evaluate(e=>document.activeElement===e),'Escape did not restore focus');
    mark('Operations is a native modal with safe/actionable CTA; Escape restores focus');

    await operations.tap();
    await play.tap();
    await page.locator('#ark-stage canvas').waitFor();
    result.battleRenderer = await page.locator('#ark-stage').getAttribute('data-renderer');
    await inspect(page,'battle-ready',battleTargets,390);
    await page.locator('[data-battle-slot="0"]').tap();
    await page.locator('[data-battle-action=deploy]').tap();
    assert.equal(await page.locator('#ark-battle').getAttribute('data-units'),'1');
    await page.locator('[data-battle-action=launch]').tap();
    await page.waitForFunction(() => document.querySelector('#ark-battle')?.dataset.phase === 'active');
    await inspect(page,'battle-active',battleTargets,390);
    await assertPainted(page,'#ark-stage','battle painted');
    await save(page,'battle-active');
    await page.evaluate(() => scrollTo(600,600));
    await viewport(page,366);
    await inspect(page,'battle-resized',battleTargets,366);
    await page.waitForTimeout(550);
    result.battleBuffer = await page.locator('#ark-stage canvas').evaluate(c=>({width:c.width,height:c.height, css:[c.clientWidth,c.clientHeight]}));
    backingMatchesCss(result.battleBuffer,'battle after resize');
    await assertPainted(page,'#ark-stage','battle resized painted');
    await save(page,'battle-366');
    await exit.tap();
    await inspect(page,'lobby-resized',appTargets,366);
    assert.deepEqual(await page.evaluate(() => ({ href:location.href, n:history.length })), previous);
    assert.deepEqual(await page.evaluate(()=>window.__historyWrites),[]);
    mark('Touch deploy / launch / exit; active battle and lobby fit 24 px less available height; history untouched');

    // Normal 390px-high drawers may not overflow at all; use a much shorter
    // height to exercise the body-only scrolling path separately. Headless mobile
    // WebKit cannot inject wheel/swipe through Playwright.
    await viewport(page,240);
    await page.locator('nav [data-open=journal]').tap();
    await modal.waitFor();
    const reading = modal.locator('.azd-body');
    const room = await reading.evaluate(e=>e.scrollHeight-e.clientHeight);
    assert(room>8, 'short Journal fixture did not actually require internal scrolling');
    result.journalSyntheticGuards = await syntheticGuard(page,'#ark-dialog .azd-body');
    assert(result.journalSyntheticGuards.horizontal && !result.journalSyntheticGuards.vertical,'dialog should permit reading pan but stop horizontal pan');
    assert(await reading.evaluate(e=>{e.scrollTop=88;return e.scrollTop>3;}),'internal Journal does not scroll');
    await inspect(page,'short-journal','#ark-dialog,#ark-dialog button[data-close]',240);
    await modal.locator('[data-close]').tap();
    await modal.waitFor({state:'hidden'});
    mark('Shortened Journal scrolls internally and accepts downward synthetic pans while shell remains locked');
    assert.deepEqual(result.errors,[]);
    mark('No runtime / resource errors');
    result.ok = true;
  } catch (error) {
    result.failure = error.stack || String(error);
    await save(page,'failed').catch(()=>{});
  } finally {
    if(process.env.ARK_WEBKIT_TRACE==='1') result.trace=await page.evaluate(()=>window.__webKitQATrace).catch(()=>null);
    await browser.close();
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');
  }
  console.log(`${result.ok?'PASS':'FAIL'} WebKit ${result.browser}; ${result.checks.length} groups; lobby ${result.lobbyRenderer}; battle ${result.battleRenderer}`);
  if(!result.ok) { console.error(result.failure); process.exitCode = 1; }
})().catch(error=>{console.error(error);process.exitCode=1;});
