#!/usr/bin/env node
/** Set ARK_TEST_URL to a served ArkZone directory (production strongly recommended). */
'use strict';
const fs=require('node:fs'), path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.ARK_TEST_URL||'http://127.0.0.1:5188/';
const out=process.env.ARK_TEST_EVIDENCE||path.join(__dirname,'landscape-evidence');
const browserPath=process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_EXECUTABLE_PATH;
const swift=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader'];
const images=['lobby-bg','operator','roster-icons','ui-emblem','battle-bg',
 ...['body','head','blink','scarf'].map(s=>'rigs/lobby-'+s),
 ...['head','body','scarf','arm-l','arm-r','leg-l','leg-r','radio','bag'].map(s=>'rigs/chibi-'+s)];
const profiles=[
 {name:'desktop-native',viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:false,isMobile:false,native:true},
 {name:'phone-native',viewport:{width:844,height:390},deviceScaleFactor:1,hasTouch:true,isMobile:true,native:true},
 {name:'compact-fallback',viewport:{width:740,height:360},deviceScaleFactor:1,hasTouch:true,isMobile:true,native:false},
 {name:'portrait-fallback',viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,native:false,portrait:true}
];
function sourceFingerprint(){
 const root=path.join(__dirname,'..'), crypto=require('node:crypto'), hash=crypto.createHash('sha256');
 function walk(rel){
  const p=path.join(root,rel), node=fs.statSync(p);
  if(node.isDirectory())for(const child of fs.readdirSync(p).sort())walk(rel+'/'+child);
  else hash.update(rel).update('\0').update(fs.readFileSync(p)).update('\0');
 }
 for(const entry of ['index.html','package.json','package-lock.json','public','src','vite.config.js'])walk(entry);
 return hash.digest('hex');
}
const report={url:base,sourceSha256:sourceFingerprint(),runs:[]};
const b64=buffer=>buffer.toString('base64');
const writeReport=()=>fs.writeFileSync(path.join(out,'landscape-results.json'),JSON.stringify(report,null,2)+'\n');
async function test(browser,{name,native,portrait,...profile}) {
 const result={device:name,viewport:profile.viewport,browser:browser.version(),expectRenderer:native?'threejs':'canvas2d',passed:[],errors:[],warnings:[],networkAssets:[]};
 report.runs.push(result);
 const ctx=await browser.newContext({...profile,reducedMotion:'no-preference'});
 const page=await ctx.newPage();
 page.setDefaultTimeout(7000);
 const assets=new Set();
 page.on('pageerror',e=>result.errors.push(e.stack||e.message)); 
 page.on('console',msg=>{if(msg.type()==='error'||msg.type()==='warning')result.warnings.push(msg.text());});
 page.on('response',r=>{
  const u=new URL(r.url());if(r.status()>=400&&!u.pathname.endsWith('/favicon.ico'))result.errors.push(r.status()+' '+u.pathname);
  if(r.ok() && u.pathname.includes('/assets/') && u.pathname.endsWith('.webp'))assets.add(u.pathname.split('/assets/').pop().replace(/\.webp$/,''));
 });
 page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')result.errors.push(r.url()+': '+r.failure()?.errorText)});
 const pass=s=>{result.passed.push(s);};
 const act=async loc=>profile.hasTouch?loc.tap():loc.click();
 const save=(tag,loc=page)=>loc.screenshot({path:path.join(out,name+'-'+tag+'.png')});
 const nav=()=>page.locator('nav .ark-dock__button');
 const heading=()=>page.getByRole('heading',{name:/^arkzone$/i,level:1});
 const modal=()=>page.locator('dialog#ark-dialog');
 const shell='main [data-open="operations"]';
 const battle=page.locator('#ark-battle');
 const stage=page.locator('#ark-stage');
 const slot=i=>battle.locator('[data-battle-slot="'+i+'"]');
 const action=k=>battle.locator('[data-battle-action="'+k+'"]');
 const lobbyCanvas=page.locator('.az-showcase canvas[data-renderer]');
 const waitPhase=async states=>{
  await page.waitForFunction(states=>states.includes(document.querySelector('#ark-battle')?.dataset.phase),states,{timeout:45000});
  return battle.getAttribute('data-phase');
 };
 async function layout(selector) {
  const metrics=await page.evaluate(sel=>{
   const dedup=[...new Set(sel.flatMap(s=>[...document.querySelectorAll(s)]))];
   const nodes=dedup.filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>{
    const r=e.getBoundingClientRect(),label=e.getAttribute('aria-label')||e.getAttribute('data-open')||e.getAttribute('data-battle-action')||e.getAttribute('data-battle-slot')||e.innerText||e.tagName;
    const x=r.left+r.width/2,y=r.top+r.height/2;
    return {label,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,hit:e.contains(document.elementFromPoint(x,y)),button:e.tagName==='BUTTON'};
   });
   return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,nodes};
  },selector);
  assert(metrics.nodes.length>=1,'no visible nodes for '+selector);
  assert(metrics.scrollWidth<=metrics.width+1,'horizontal overflow '+JSON.stringify(metrics));
  for(const n of metrics.nodes) {
   assert(n.left>=-1&&n.right<=metrics.width+1&&n.top>=-1&&n.bottom<=metrics.height+1,'clipped '+JSON.stringify(n));
   if(n.button)assert(n.hit,'button not hit-testable '+JSON.stringify(n));
  }
  return metrics;
 }
 async function renderer(locator,label){
  await locator.waitFor({state:'visible'});
  const holder=await locator.evaluate((el,exp)=>({mode:el.dataset.renderer,check:el.tagName==='CANVAS'||!!el.querySelector('canvas'),expected:exp}),result.expectRenderer);
  assert.equal(holder.mode,holder.expected,label+' chose the wrong renderer');
  assert(holder.check,label+' missing canvas');
  return await locator.evaluate(el=>{
   const c=el.tagName==='CANVAS'?el:el.querySelector('canvas');
   const gl=c.getContext('webgl2');
   const ext=gl?.getExtension('WEBGL_debug_renderer_info');
   return {canvas:[c.width,c.height],api:gl?'webgl2':'2d',contextLost:gl?.isContextLost()??false,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null};
  });
 }
 async function pixels(first,second){
  return page.evaluate(async ({a,b})=>{
   async function decode(buf){
    const im=new Image();im.src='data:image/png;base64,'+buf;await im.decode();
    const cvs=document.createElement('canvas');cvs.width=200;cvs.height=150;
    const g=cvs.getContext('2d');g.drawImage(im,0,0,200,150);return g.getImageData(0,0,200,150).data;
   }
   const pa=await decode(a),pb=b?await decode(b):null,bins=new Set();
   let l=0,l2=0,changed=0;
   for(let i=0;i<pa.length;i+=4){
    const r=pa[i],g=pa[i+1],b=pa[i+2],v=.2126*r+.7152*g+.0722*b;
    l+=v;l2+=v*v;bins.add(((r>>4)<<8)|((g>>4)<<4)|(b>>4));
    if(pb&&Math.abs(r-pb[i])+Math.abs(g-pb[i+1])+Math.abs(b-pb[i+2])>18)changed++;
   }
   const n=pa.length/4;
   return {colorBins:bins.size,lumaStd:Math.sqrt(l2/n-(l/n)**2),motionFraction:pb?changed/n:null};
  },{a:b64(first),b:second?b64(second):null});
 }
 async function renderEvidence(locator,key,animate=false){
  const a=await save(key,locator);
  let b;
  if(animate){await page.waitForTimeout(490);b=await save(key+'-next-frame',locator);}
  const m=await pixels(a,b);
  assert(m.colorBins>42&&m.lumaStd>8,'flat or blank '+key+': '+JSON.stringify(m));
  if(animate)assert(m.motionFraction>0.001,'static '+key+': '+JSON.stringify(m));
  return m;
 }
 try{
  await page.goto(base,{waitUntil:'networkidle',timeout:25000});
  const rotation=()=>page.locator('html').getAttribute('data-ark-rotation');
  if(portrait){
   assert.equal(await rotation(),'90','portrait did not render landscape sideways');await save('portrait-sideways');
   await page.setViewportSize({width:profile.viewport.height,height:profile.viewport.width});
   await page.locator('html[data-ark-rotation="0"]').waitFor({state:'attached'});
   await heading().waitFor({state:'visible'});
   await page.locator(shell).click({trial:true});
   pass('portrait lobby stays live; physical rotation restores upright landscape');
  }else{
   assert.equal(await rotation(),'0','unexpected rotation in landscape');await heading().waitFor({state:'visible'});
   result.lobbyGeometry=await layout(['h1','main button','nav button']);
   pass('landscape headline and all lobby actions fit and are unobstructed');
  }
  result.lobbyRenderer=await renderer(lobbyCanvas,'lobby');
  assert(!result.lobbyRenderer.contextLost);
  assert.equal(result.lobbyRenderer.api,native?'webgl2':'2d');
  const lobbyArt=['lobby-body','lobby-head','lobby-blink','lobby-scarf'];
  for(const s of lobbyArt)assert(assets.has('rigs/'+s),'lobby did not fetch its '+s+' texture');
  result.rigPixels=await renderEvidence(lobbyCanvas,'rig',true);
  await save('lobby');
  pass('lobby uses animated part-textured rig in '+result.lobbyRenderer.api);
  if(!portrait){
   await act(page.locator(shell));await modal().waitFor({state:'visible'});
   await act(modal().locator('[data-action="start-playtest"]'));
   await battle.waitFor({state:'visible'});await waitPhase(['prepare']);
   result.battleRenderer=await renderer(stage,'battle');
   assert(!result.battleRenderer.contextLost);
   assert.equal(result.battleRenderer.api,native?'webgl2':'2d');
   result.battleGeometry=await layout(['#ark-stage','#ark-battle [data-battle-action]','#ark-battle [data-battle-slot]']);
   const stageCanvas=stage.locator('canvas');
   const before=await stageCanvas.screenshot();
   const energy=battle.locator('[data-stat="energy"]');
   const initialEnergy=Number(await energy.textContent());
   await act(slot(0));assert.equal(await slot(0).getAttribute('aria-pressed'),'true');
   await act(action('deploy'));
   assert.equal(await battle.getAttribute('data-units'),'1','placement did not increase deployed count');
   assert(await action('deploy').isDisabled(),'same pad can be double deployed');
   result.energyAfterDeploy=Number(await energy.textContent());
   assert(result.energyAfterDeploy<initialEnergy,'placement did not deduct supply');
   const after=await save('chibi',stageCanvas);
   result.deploymentPixels=await pixels(before,after);
   assert(result.deploymentPixels.motionFraction>0.0006,'deployed unit did not alter the battlefield');
   assert(result.deploymentPixels.colorBins>42&&result.deploymentPixels.lumaStd>8,'flat battlefield');
   await save('battle-prepare');
   // Deploy a second defender if affordable so native input exercises more than one placement.
   await act(slot(2));
   if(await action('deploy').count()&&!(await action('deploy').isDisabled()))await act(action('deploy'));
   await act(action('launch'));await waitPhase(['active']);
   await page.waitForTimeout(900);await save('battle-active');
   pass('touch/mouse deploy generated chibi and launch a real wave');
   // Sustained progression in desktop coverage, without exposing a hidden test seam in the game.
   if(name==='desktop-native'){
    const seen=[];
    for(let attempt=0;attempt<3;attempt++){
     const phase=await waitPhase(['prepare','victory','defeat']);
     seen.push(phase);
     await save('wave-'+(attempt+1)+'-'+phase);
     if(phase!=='prepare'){
      await act(action('retry'));await waitPhase(['prepare']);
      assert.equal(await battle.getAttribute('data-wave'),'1');assert.equal(await battle.getAttribute('data-units'),'0');
      pass('operation settles and Retry restores deployment setup');
      break;
     }
     if(await action('launch').isEnabled()){await act(action('launch'));await waitPhase(['active']);}
    }
    result.progress=seen;
   }
   await act(action('exit'));await battle.waitFor({state:'hidden'});await heading().waitFor({state:'visible'});
   await nav().first().waitFor({state:'visible'});
   assert.equal(await page.locator('nav [aria-current="page"]').getAttribute('data-open'),'home');
   pass('exit restores lobby and active navigation');
  }
  // Distinguish broken assets from valid URLs that were never requested by a renderer.
  const loadedBeforeProbes=[...assets];
  if(!portrait)for(const s of images.filter(x=>x.startsWith('rigs/chibi-')||x==='battle-bg'))assert(loadedBeforeProbes.includes(s),'battle did not fetch '+s);
  result.decoded=await page.evaluate(stems=>Promise.all(stems.map(async name=>{
   const im=new Image();im.src=new URL('./assets/'+name+'.webp',document.baseURI);await im.decode();
   return {name,width:im.naturalWidth,height:im.naturalHeight};
  })),images);
  assert(result.decoded.every(im=>im.width>12&&im.height>12),'empty image');
  pass('all 18 shipped WebP assets decode');
  await act(page.locator('nav [data-open="settings"]'));await modal().waitFor({state:'visible'});
  const contrast=modal().locator('[data-setting="contrast"]');
  await contrast.check();assert.equal(await page.locator('html').getAttribute('data-contrast'),'high');
  await page.keyboard.press('Escape');await modal().waitFor({state:'hidden'});
  pass('navigation settings remain reachable and Escape returns to lobby');
  result.networkAssets=[...assets].sort();
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.warnings.filter(s=>native?/\b(?:error|exception|failed)\b/i.test(s):!/webgl|gl context|gpu/i.test(s)&&/\b(?:error|exception|failed)\b/i.test(s)),[]);
  pass('no page or resource errors');
  result.ok=true;
  const stale=path.join(out,name+'-FAIL.png');if(fs.existsSync(stale))fs.unlinkSync(stale);
 }catch(e){result.failure=e.stack||e.message;result.ok=false;await save('FAIL').catch(()=>{});}
 finally{result.networkAssets=[...assets].sort();await ctx.close();writeReport();}
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const selected=process.env.ARK_TEST_PROFILES?.split(',')||profiles.map(p=>p.name);
 for(const profile of profiles.filter(p=>selected.includes(p.name))){
  const browser=await chromium.launch({headless:true,executablePath:browserPath,args:profile.native?swift:['--disable-webgl','--disable-gpu']});
  try{await test(browser,profile);}finally{await browser.close();}
 }
 for(const r of report.runs)console.log(r.device+': '+(r.ok?'PASS':'FAIL '+r.failure)+' ('+r.passed.length+' groups)');
 if(!report.runs.length||report.runs.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
