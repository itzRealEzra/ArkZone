#!/usr/bin/env node
/** New ArkZone shell release smoke; old battle-model tests run separately. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const { chromium }=require('playwright');
const url=process.env.ARK_TEST_URL||'http://127.0.0.1:5188/';
const out=process.env.ARK_TEST_EVIDENCE||path.join(__dirname,'orientation-evidence','clean-shell');
const executablePath=process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_EXECUTABLE_PATH;
const profiles=[
 {name:'desktop',initial:{width:1440,height:900},final:{width:1280,height:800},angles:['0','0'],mobile:false},
 {name:'iphone',initial:{width:390,height:844},final:{width:844,height:390},angles:['90','0'],mobile:true},
 {name:'compact-iphone',initial:{width:320,height:568},final:{width:568,height:320},angles:['90','0'],mobile:true}
];
const report={url,runs:[]};
function fingerprint(){
 const h=require('node:crypto').createHash('sha256'), root=path.join(__dirname,'..');
 function walk(rel){const f=path.join(root,rel);if(fs.statSync(f).isDirectory())fs.readdirSync(f).sort().forEach(n=>walk(rel+'/'+n));else h.update(rel).update(String.fromCharCode(0)).update(fs.readFileSync(f));}
 ['index.html','package.json','package-lock.json','src','public','vite.config.js'].forEach(walk);return h.digest('hex');
}
async function swipe(cdp,x,y,dx,dy){
 const pts=t=>[{id:1,x:Math.round(x+t*dx),y:Math.round(y+t*dy)}];
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts(0)});
 for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pts(i/6)});await new Promise(r=>setTimeout(r,21));}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function read(page){
 return page.evaluate(()=>{
  const r=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom].map(n=>Math.round(n*100)/100);};
  const d=e=>({tag:e.id||e.tagName,client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight],pos:[e.scrollLeft,e.scrollTop],bounds:r(e)});
  const root=document.querySelector('#app'),frame=document.querySelector('#ark-frame'),v=visualViewport;
  const matrixText=getComputedStyle(frame).transform, matrix=new DOMMatrixReadOnly(matrixText==='none'?undefined:matrixText);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const visible=[];
  for(let n=walker.nextNode();n;n=walker.nextNode()){
   if(!n.textContent.trim()||n.parentElement.closest('script,style'))continue;
   const st=getComputedStyle(n.parentElement);
   if(st.visibility!=='visible'||st.opacity==='0')continue;
   const range=document.createRange();range.selectNode(n);
   if([...range.getClientRects()].some(x=>x.width>2&&x.height>2))visible.push(n.textContent.trim());
  }
  const interactive=[...root.querySelectorAll('nav,h1,h2,h3,button,[role="button"],a[href],input,select,textarea,dialog,[data-open],[data-action],[contenteditable],[tabindex]')]
   .map(e=>({tag:e.tagName,role:e.getAttribute('role'),id:e.id,text:e.textContent.trim().slice(0,50)}));
  const character=[...root.querySelectorAll('canvas,[data-rig-state],[data-rig-paused],.az-showcase>* , .az-operator,img[src*="operator"],[class*="live2d"],[id*="live2d"]')]
   .map(e=>({tag:e.tagName,id:e.id,source:e.getAttribute('src')}));
  return {angle:document.documentElement.dataset.arkRotation,matrix:[matrix.a,matrix.b,matrix.c,matrix.d],
   w:v?.width??innerWidth,h:v?.height??innerHeight,x:scrollX,y:scrollY,visualX:v?.offsetLeft??0,visualY:v?.offsetTop??0,
   docs:[document.documentElement,document.body,root,frame].map(d),visible,interactive,character,active:document.activeElement?.tagName};
 });
}
function checkLayout(m,size,angle){
 assert.equal(m.angle,angle);
 assert(Math.abs(m.w-size.width)<1.1&&Math.abs(m.h-size.height)<1.1,'wrong physical viewport '+JSON.stringify(m));
 const [a,b,c,d]=m.matrix;
 if(angle==='90')assert(Math.abs(a)<.01&&b>.99&&c<-.99&&Math.abs(d)<.01,'missing physical sideways transform '+m.matrix);
 else assert(Math.abs(a-1)<.01&&Math.abs(d-1)<.01&&Math.abs(b)<.01&&Math.abs(c)<.01,'landscape unexpectedly transformed '+m.matrix);
 assert(Math.abs(m.x)+Math.abs(m.y)+Math.abs(m.visualX)+Math.abs(m.visualY)<1,'browser panned off origin');
 for(const e of m.docs){
  assert(e.pos.every(x=>Math.abs(x)<1),'root element scrolled '+JSON.stringify(e));
  assert(e.scroll[0]<=e.client[0]+1&&e.scroll[1]<=e.client[1]+1,'logical overflow '+JSON.stringify(e));
 }
 for(const e of m.docs.slice(-2)){
  const [l,t,r,b]=e.bounds;
  assert(Math.abs(l)<1.1&&Math.abs(t)<1.1&&Math.abs(r-size.width)<1.1&&Math.abs(b-size.height)<1.1,'blank margin or crop '+JSON.stringify(e));
 }
 assert.deepEqual(m.visible,[],'unexpected visible labels');
 assert.deepEqual(m.interactive,[],'a menu/header or hidden interactive element remains in the DOM');
 assert.deepEqual(m.character,[],'old character canvas/rig remains mounted');
}
async function backdrop(page,png){
 return page.evaluate(async({png})=>{
  const root=document.querySelector('#app'),urls=[];
  const owners=[root,...root.querySelectorAll('*')];
  for(const e of owners)for(const pseudo of [null,'::before','::after']){
   const style=getComputedStyle(e,pseudo);
   const original=style.backgroundImage;
   if(!original.includes('lobby-bg.webp'))continue;
   urls.push(...[...original.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(x=>x[1]));
  }
  const asset=urls.find(s=>s.includes('lobby-bg.webp'));
  if(!asset)return {asset:null};
  const img=new Image();img.src=asset;await img.decode();
  const frame=new Image();frame.src='data:image/png;base64,'+png;await frame.decode();
  const cv=document.createElement('canvas');cv.width=80;cv.height=80;
  const g=cv.getContext('2d');g.drawImage(frame,0,0,80,80);const pixels=g.getImageData(0,0,80,80).data;
  let lo=255,hi=0,sum=0,sumSq=0;const bins=new Set();
  for(let i=0;i<pixels.length;i+=4){
   const [r,g,b]=pixels.subarray(i,i+3),l=.2126*r+.7152*g+.0722*b;
   lo=Math.min(lo,l);hi=Math.max(hi,l);sum+=l;sumSq+=l*l;bins.add(((r>>4)<<8)|((g>>4)<<4)|(b>>4));
  }
  const n=pixels.length/4;
  return {asset:img.src,image:[img.naturalWidth,img.naturalHeight],range:[lo,hi],colors:bins.size,lumaStd:Math.sqrt(sumSq/n-(sum/n)**2)};
 },{png:png.toString('base64')});
}
async function run(browser,p){
 const r={name:p.name,checks:[],captures:[],errors:[],requests:[]};report.runs.push(r);
 const ctx=await browser.newContext({viewport:p.initial,isMobile:p.mobile,hasTouch:p.mobile,deviceScaleFactor:1,reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{window.__arkShellNonce=String(Math.random());window.__arkShellHistory=[];for(const k of ['pushState','replaceState']){const old=history[k];history[k]=function(...a){window.__arkShellHistory.push(k);return old.apply(this,a);};}});
 const page=await ctx.newPage(), cdp=p.mobile?await ctx.newCDPSession(page):null;page.setDefaultTimeout(8000);
 page.on('request',req=>r.requests.push(new URL(req.url()).pathname));
 page.on('pageerror',err=>r.errors.push(err.message));
 page.on('response',res=>{if(res.status()>=400&&!res.url().endsWith('/favicon.ico'))r.errors.push(res.status()+' '+res.url());});
 page.on('requestfailed',req=>{if(req.failure()?.errorText!=='net::ERR_ABORTED')r.errors.push(req.url()+': '+req.failure()?.errorText)});
 try{
  await page.goto(url,{waitUntil:'networkidle'});const nonce=await page.evaluate(()=>window.__arkShellNonce);
  for(const [i,size] of [p.initial,p.final,...(p.mobile?[p.initial]:[])].entries()){
   const angle=p.angles[i%2];await page.setViewportSize(size);
   await page.waitForFunction(({angle,w,h})=>document.documentElement.dataset.arkRotation===angle&&Math.abs((visualViewport?.width??innerWidth)-w)<1.1&&Math.abs((visualViewport?.height??innerHeight)-h)<1.1,{angle,w:size.width,h:size.height});
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   const m=await read(page);checkLayout(m,size,angle);
   if(cdp){await swipe(cdp,size.width*.4,size.height*.74,0,-size.height*.40);await swipe(cdp,size.width*.28,size.height*.56,size.width*.44,0);}
   await page.mouse.move(size.width*.49,size.height*.6);await page.mouse.wheel(310,660);
   for(const key of ['Tab','Tab','Shift+Tab','Escape','PageDown']){
    await page.keyboard.press(key);
    const inApp=await page.evaluate(()=>document.querySelector('#app').contains(document.activeElement));
    assert(!inApp,'hidden element received focus on '+key);
   }
   await page.waitForTimeout(120);
   const after=await read(page);checkLayout(after,size,angle);
   const png=await page.screenshot({path:path.join(out,p.name+'-'+i+'-'+size.width+'x'+size.height+'.png'),animations:'disabled'});
   const art=await backdrop(page,png);
   assert(art.asset&&art.image[0]>=1280&&art.image[1]>=720,'missing or tiny backdrop '+JSON.stringify(art));
   assert(art.colors>=32&&art.lumaStd>=8,'uniform / blank scene '+JSON.stringify(art));
   r.captures.push({size,angle,layout:after,art});
  }
  assert.equal(await page.evaluate(()=>window.__arkShellNonce),nonce,'resize reloaded the game');
  assert.deepEqual(await page.evaluate(()=>window.__arkShellHistory),[],'unexpected history update');
  assert.deepEqual(r.requests.filter(x=>/operator\.webp|battle-bg|roster-icons|ui-emblem|\/rigs\//i.test(x)),[],'old game art or rig fetched');
  assert.deepEqual(r.errors,[]);
  r.checks.push('real landscape frame fits each physical viewport','no visible text, menus, headers, character, rig or ghost focus',
   'real swipe, wheel, keyboard and rotation do not move page','original background loaded and visibly painted','no unexpected old art, JavaScript/network errors or history changes');
  r.ok=true;
  const old=path.join(out,p.name+'-FAIL.png');if(fs.existsSync(old))fs.unlinkSync(old);
 }catch(err){r.ok=false;r.failure=err.stack||err.message;await page.screenshot({path:path.join(out,p.name+'-FAIL.png')}).catch(()=>{});}
 finally{await ctx.close();fs.writeFileSync(path.join(out,'shell-results.json'),JSON.stringify(report,null,2)+'\n');}
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});report.sourceSha256=fingerprint();
 const browser=await chromium.launch({headless:true,executablePath,args:['--disable-webgl','--disable-gpu']});report.chromium=browser.version();
 try{const names=process.env.ARK_TEST_PROFILES?.split(',')||profiles.map(p=>p.name);for(const p of profiles)if(names.includes(p.name))await run(browser,p);}
 finally{await browser.close();}
 for(const r of report.runs)console.log(r.name+': '+(r.ok?'PASS':'FAIL '+r.failure));
 if(!report.runs.length||report.runs.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
