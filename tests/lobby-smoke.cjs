#!/usr/bin/env node
/** Local browser integration smoke: ARK_TEST_URL=http://127.0.0.1:5188 node tests/lobby-smoke.cjs */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.ARK_TEST_URL || 'http://127.0.0.1:5188/';
const dir = process.env.ARK_TEST_EVIDENCE || path.join(__dirname, 'evidence');
const art = ['lobby-bg', 'operator', 'roster-icons', 'ui-emblem'];
const configs = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
];
const report = { url: base, runs: [] };
const delayFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
async function settled(page) { await page.evaluate(delayFrame); }
async function smoke(browser, {name, ...opts}) {
 const result = { device:name, viewport:opts.viewport, passed:[], errors:[] };
 report.runs.push(result);
 const ctx = await browser.newContext({...opts, deviceScaleFactor:1, reducedMotion:'reduce'});
 const page = await ctx.newPage();
 const activate = async (loc) => opts.hasTouch ? loc.tap() : loc.click();
 page.on('pageerror',e=>result.errors.push(e.message));
 page.on('response',r=>{ if(r.status()>=400 && !new URL(r.url()).pathname.endsWith('/favicon.ico'))result.errors.push(r.status()+' '+r.url()); });
 try {
  await page.goto(base, {waitUntil:'networkidle',timeout:20000});
  if(opts.isMobile&&opts.viewport.width<opts.viewport.height){
   assert.equal(await page.locator('html').getAttribute('data-ark-rotation'),'90');
   await page.setViewportSize({width:opts.viewport.height,height:opts.viewport.width});
   await page.locator('html[data-ark-rotation="0"]').waitFor({state:'attached'});
  }
  const headline = page.getByRole('heading',{name:/^arkzone$/i,level:1});
  await headline.waitFor({state:'visible',timeout:5000});
  result.passed.push('visible ARKZONE headline');
  result.art = await page.evaluate(async stems => Promise.all(stems.map(async stem => {
    const image = new Image(); image.src = new URL('assets/'+stem+'.webp', document.baseURI).href;
    await image.decode(); return { name:stem, width:image.naturalWidth,height:image.naturalHeight };
  })), art);
  assert(result.art.every(i=>i.width>=32&&i.height>=32),'original asset did not decode');
  result.passed.push('all four shipped WebPs decode');
  const renderedHero=await page.locator('main img[src$="operator.webp"]').evaluate(im=>im.complete&&im.naturalWidth>0&&getComputedStyle(im).display!=='none');
  assert(renderedHero,'hero was not rendered');
  const geo = await page.evaluate(() => {
   const hit = el => {
    const box = el.getBoundingClientRect(), x=box.left+box.width/2,y=box.top+box.height/2;
    return {name:el.dataset.open||el.tagName,left:box.left,right:box.right,top:box.top,bottom:box.bottom,
      width:box.width,height:box.height,hit:el.contains(document.elementFromPoint(x,y))};
   };
   return { width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth, scrollHeight:document.documentElement.scrollHeight,
     nodes:[...document.querySelectorAll('h1,main button,nav button')].map(hit)};
  });
  result.geometry=geo;
  assert(geo.scrollWidth<=geo.width+1,'page has horizontal overflow');
  for(const node of geo.nodes){
   assert(node.left>=-1&&node.right<=geo.width+1&&node.top>=-1&&node.bottom<=geo.height+1,'initial view clips '+JSON.stringify(node));
   if(node.name!=='H1')assert(node.hit,'not pointer reachable: '+JSON.stringify(node));
  }
  result.passed.push('headline, primary CTAs and navigation inside first viewport, no horizontal overflow or obscured targets');
  await page.screenshot({path:path.join(dir,name+'-lobby.png'),animations:'disabled'});
  const dialog = page.locator('dialog#ark-dialog'), title=dialog.locator('#panel-title');
  const open = async(route, source) => {
   await activate(page.locator(source+' [data-open="'+route+'"]').first());
   await dialog.waitFor({state:'visible',timeout:3000});
   assert((await title.innerText()).trim(),'missing panel heading');
   assert.equal(await dialog.evaluate(el=>el.matches(':modal')),true);
   assert.equal(await page.locator('nav [aria-current="page"]').getAttribute('data-open'),route);
   const d=await dialog.boundingBox();assert(d.x>=-1&&d.y>=-1&&d.x+d.width<=geo.width+1&&d.y+d.height<=geo.height+1,'dialog frame clips');
  };
  const close=async(escape=false)=>{
   if(escape)await page.keyboard.press('Escape');else await activate(dialog.locator('[data-close]').first());
   await dialog.waitFor({state:'hidden',timeout:3000});await settled(page);
   assert.equal(await page.locator('nav [aria-current="page"]').getAttribute('data-open'),'home');
  };
  await open('operations','main');await page.screenshot({path:path.join(dir,name+'-operations.png'),animations:'disabled'});await close(true);
  assert.equal(await page.locator('main [data-open="operations"]').evaluate(b=>b===document.activeElement),true);
  result.passed.push('main operations opens, Escape dismisses and focus restores');
  await open('operators','main');
  const keys=await dialog.locator('[data-operator]').evaluateAll(items=>items.map(el=>el.dataset.operator));
  assert.deepEqual(new Set(keys),new Set(['kestrel','rook','vesper','mira']));
  for(const key of keys){
   const button=dialog.locator('[data-operator="'+key+'"]');
   await activate(button);
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   assert.equal((await dialog.locator('#az-dossier h3').innerText()).toLowerCase(),key);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('arkzone.operator.v1'))),key);
  }
  await page.screenshot({path:path.join(dir,name+'-roster.png'),animations:'disabled'});await close();
  result.passed.push('all four operators selectable and selection stored');
  await open('settings','nav');const target=dialog.locator('[data-setting="contrast"]');
  const before=await target.isChecked();await target.setChecked(!before);await settled(page);
  assert.equal(await page.locator('html').getAttribute('data-contrast'),!before?'high':'normal');await close();
  await page.reload({waitUntil:'networkidle'});await open('settings','nav');
  assert.equal(await target.isChecked(),!before);await close();
  result.passed.push('contrast changes, applies visibly to the page state, persists on reload');
  await activate(page.locator('nav [data-open="home"]'));assert.equal(await dialog.isVisible(),false);
  for(const id of ['operations','operators','journal','settings']){await open(id,'nav');await close();}
  await open('settings','header');await close();
  result.passed.push('five navigation routes and header Settings respond');
  assert.deepEqual(result.errors,[]);
  result.passed.push('no page errors or failed resource responses');
  result.ok=true;
  const previousFailure=path.join(dir,name+'-FAIL.png');
  if(fs.existsSync(previousFailure))fs.unlinkSync(previousFailure);
 } catch (e) {result.ok=false;result.failure=e.message;await page.screenshot({path:path.join(dir,name+'-FAIL.png')}).catch(()=>{});}
 finally {await ctx.close();}
}
(async()=>{
 fs.mkdirSync(dir,{recursive:true});
 const envPath=process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_EXECUTABLE_PATH;
 const launcher='/usr/bin/chromium';
 const systemWorks=process.platform==='linux'&&fs.existsSync(launcher)&&
  require('node:child_process').spawnSync(launcher,['--version'],{timeout:3000,stdio:'ignore'}).status===0;
 const fallback=systemWorks?launcher:undefined;
 const browser=await chromium.launch({headless:true,executablePath:envPath||fallback});
 try {for(const conf of configs)await smoke(browser,conf);}
 finally {await browser.close();fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(report.runs.map(r=>r.device+': '+(r.ok?'PASS':'FAIL '+r.failure)+' ('+r.passed.length+' checks)').join('\n'));
 if(report.runs.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1;});
