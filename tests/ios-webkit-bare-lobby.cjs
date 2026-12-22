#!/usr/bin/env node
/* Linux WPE WebKit regression for the scene-only ArkZone web lobby. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webkit } = require('playwright');
const { PNG } = require(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'lib/utilsBundle.js'));
const url = process.env.ARK_TEST_URL || 'http://127.0.0.1:4173/';
const out = process.env.ARK_TEST_EVIDENCE || path.resolve(__dirname, '../artifacts/qa/webkit-bare-lobby');
const profile = {
  desktop: { w:1440,h:900,angle:'0',safe:[0,0,0,0] },
  portrait: { w:390,h:844,angle:'90',safe:[47,0,34,0] },
  landscape: { w:844,h:390,angle:'0',safe:[0,47,21,47] },
};
const report = { url, platform:'Linux headless WPE WebKit, not physical iPhone Safari', snapshots:{}, errors:[] };
const assetSuffix = '/assets/lobby-bg.webp';
const forbidden = 'button,a[href],input,textarea,select,[role="button"],[tabindex],header,h1,h2,h3,h4,h5,h6,nav,dialog,[role="dialog"],canvas,img,svg,video,[data-open],[data-battle-action],#ark-battle';

async function check(page,name,layout){
 const {w,h,angle,safe}=layout;
 await page.setViewportSize({width:w,height:h});
 await page.evaluate(safe=>['top','right','bottom','left'].forEach((side,i)=>document.documentElement.style.setProperty(`--ark-physical-safe-${side}`,`${safe[i]}px`,'important')),safe);
 await page.waitForFunction(({w,h,angle})=>{
  const frame=document.getElementById('ark-frame'),b=frame?.getBoundingClientRect();
  return document.documentElement.dataset.arkRotation===angle&&innerWidth===w&&innerHeight===h&&frame.clientWidth===(angle==='90'?h:w)&&frame.clientHeight===(angle==='90'?w:h)&&Math.abs(b.width-w)<1&&Math.abs(b.height-h)<1;
 },{w,h,angle});
 const data=await page.evaluate(({forbidden,assetSuffix})=>{
  const root=document.documentElement, frame=document.getElementById('ark-frame'), app=document.getElementById('app'), shell=document.querySelector('.ark-shell');
  window.scrollTo(404,393);
  for(const n of [app,frame,document.getElementById('ark-viewport')])n.scrollTo(402,385);
  const target=app.querySelector('[data-live2d-stage]');
  const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
  const seeds=[root,document.body,document.getElementById('ark-viewport'),frame,app];
  return {angle:root.dataset.arkRotation, transform:getComputedStyle(frame).transform, frame:box(frame), app:box(app), shell:box(shell), logical:[frame.clientWidth,frame.clientHeight], backdrop:getComputedStyle(shell).backgroundImage, visibleText:app.innerText.trim(), textContent:app.textContent.trim(), forbidden:[...app.querySelectorAll(forbidden)].map(e=>e.outerHTML.slice(0,150)), backdropRequested:performance.getEntriesByType('resource').some(e=>new URL(e.name).pathname.endsWith(assetSuffix)), offsets:[scrollX,scrollY,visualViewport.offsetLeft,visualViewport.offsetTop,...seeds.flatMap(r=>[r.scrollLeft,r.scrollTop])], slotCount:app.querySelectorAll('[data-live2d-stage]').length, slotEmpty:!target?.childNodes.length, slotHidden:target?.getAttribute('aria-hidden'), safe:['top','right','bottom','left'].map(side=>Number.parseFloat(getComputedStyle(root).getPropertyValue(`--ark-safe-${side}`)))};
 },{forbidden,assetSuffix});
 report.snapshots[name]=data;
 assert.deepEqual(data.frame,[0,0,w,h],`${name}: frame does not cover physical viewport`);
 assert.deepEqual(data.app,[0,0,w,h],`${name}: app does not cover physical viewport`);
 assert(data.shell[0]<=.5&&data.shell[1]<=.5&&data.shell[0]+data.shell[2]>=w-.5&&data.shell[1]+data.shell[3]>=h-.5,`${name}: artwork clips against frame`);
 assert.equal(data.transform==='none',angle==='0',`${name}: got unexpected transform`);
 assert.deepEqual(data.safe,angle==='90'?[safe[1],safe[2],safe[3],safe[0]]:safe,`${name}: safe areas are not mapped to logical sides`);
 assert(data.offsets.every(n=>Math.abs(n)<.5),`${name}: document/app panned`);
 assert.equal(data.forbidden.length,0,`${name}: stray control, header, text heading, media or game layer`);
 assert.equal(data.visibleText,'');assert.equal(data.textContent,'');assert.equal(data.slotCount,1);assert(data.slotEmpty&&data.slotHidden==='true');
 assert(data.backdrop.includes(assetSuffix)&&data.backdropRequested,`${name}: original background was not loaded`);
 const rendered=await page.screenshot({path:path.join(out,`${name}.png`),scale:'css',animations:'disabled'});
 const bitmap=PNG.sync.read(rendered);
 await page.evaluate(()=>document.querySelector('.ark-shell').style.setProperty('background-image','none','important'));
 const control=PNG.sync.read(await page.screenshot({scale:'css',animations:'disabled'}));
 await page.evaluate(()=>document.querySelector('.ark-shell').style.removeProperty('background-image'));
 let tested=0,changed=0;
 for(let j=0;j<bitmap.data.length;j+=16){
  tested++;
  if(Math.abs(bitmap.data[j]-control.data[j])+Math.abs(bitmap.data[j+1]-control.data[j+1])+Math.abs(bitmap.data[j+2]-control.data[j+2])>18)changed++;
 }
 data.paintedRatio=changed/tested;
 assert(data.paintedRatio>.48,`${name}: background request succeeded but screenshot is nearly blank (${data.paintedRatio})`);
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await webkit.launch();report.version=browser.version();
 try{
  for(const [name,mobile] of [['desktop',false],['portrait',true]]){
   const p=profile[name];
   const context=await browser.newContext({viewport:{width:p.w,height:p.h},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
   const page=await context.newPage();page.setDefaultTimeout(9000);
   page.on('pageerror',e=>report.errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
   page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push(`${r.status()} ${r.url()}`);});
   await page.goto(url,{waitUntil:'networkidle'});
   await check(page,name,p);
   if(mobile){await check(page,'landscape',profile.landscape);await check(page,'portrait-return',p);}
   await context.close();
  }
  assert.deepEqual(report.errors,[]);report.ok=true;
 }catch(e){report.failure=e.stack||e.message;}
 finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(`${report.ok?'PASS':'FAIL'} WebKit ${report.version}: ${Object.keys(report.snapshots).join(', ')}`);
 if(!report.ok){console.error(report.failure);process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1;});
