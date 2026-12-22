/** Actual Canvas 2D geometry/compositing proof, independent of gameplay state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {MAPS, WORLD} from '../src/slice-data.js';
import {createSliceTerrain} from '../src/slice-terrain.js';

const moduleUri='data:text/javascript;base64,'+
  (await readFile(new URL('../src/slice-terrain.js',import.meta.url))).toString('base64');

// Retain coverage of the draw contract even on executors without a browser.
function recordingDocument() {
  const canvases=[];
  const doc={createElement(tag){
    assert.equal(tag,'canvas');
    let path=[];
    const track=[];
    const ctx={
      beginPath(){path=[]},
      moveTo(...p){path.push(['move',...p])},
      lineTo(...p){path.push(['line',...p])},
      ellipse(...p){path.push(['ellipse',...p])},
      arc(...p){path.push(['arc',...p])},
      stroke(){track.push({kind:'stroke',path,width:this.lineWidth,style:this.strokeStyle,
        join:this.lineJoin,cap:this.lineCap,composite:this.globalCompositeOperation})},
      fill(){track.push({kind:'fill',path,style:this.fillStyle})},
      drawImage(...params){track.push({kind:'blit',params})},
      createLinearGradient(){const stops=[];return {stops,addColorStop(pos,color){stops.push([pos,color])}}},
    };
    const canvas={getContext:mode=>mode==='2d'?ctx:null, track};
    canvases.push(canvas);
    return canvas;
  }};
  return {doc,canvases};
}
test('terrain traces actual centerlines, masks details, and blits one cached surface',()=>{
  for(const map of Object.values(MAPS)){
    const original=JSON.stringify(map);
    const {doc,canvases}=recordingDocument(), terrain=createSliceTerrain(doc,{map,world:WORLD});
    assert.equal(JSON.stringify(map),original);
    assert.equal(canvases.length,2);
    assert.equal(canvases[0].width,WORLD.width);
    assert.equal(canvases[0].height,WORLD.height);
    const widths=canvases[0].track.filter(x=>x.kind==='stroke');
    assert.ok(widths.length>=4);
    assert.equal(widths[0].width,map.trackWidth);
    for(const stroke of widths) {
      assert.ok(stroke.width<=map.trackWidth);
      assert.equal(stroke.cap,'round');
      assert.equal(stroke.join,'round');
      assert.deepEqual(stroke.path,map.paths.flatMap(({points})=>points.map((p,i)=>[i?'line':'move',...p])));
    }
    assert.equal(canvases[1].track.at(-1).composite,'destination-in');
    const copy=recordingDocument();
    createSliceTerrain(copy.doc,{map:{...map,paths:[...map.paths,...map.paths]},world:WORLD});
    assert.deepEqual(canvases[1].track.slice(0,-1),copy.canvases[1].track.slice(0,-1),'duplicate trunk does not repaint detail');
    const target={count:0,drawImage(canvas,x,y){assert.equal(canvas,canvases[0]);assert.deepEqual([x,y],[0,0]);this.count++}};
    terrain.draw(target);terrain.draw(target);
    assert.equal(canvases.length,2,'frame paint creates no new canvases'); assert.equal(target.count,2);
  }
});

const chromiumPath=process.env.CHROMIUM_EXECUTABLE || chromium.executablePath();
test('rendered terrain is deterministic, layer-local, and constrained to actual route capsules',
  {skip:!process.env.CHROMIUM_EXECUTABLE&&!existsSync(chromiumPath) ? 'Playwright Chromium is not installed in this executor' : false},async()=>{
  const browser=await chromium.launch({headless:true,
    ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath:process.env.CHROMIUM_EXECUTABLE}: {})});
  try {
    const page=await browser.newPage({viewport:{width:1260,height:772}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const assets=Object.fromEntries(await Promise.all(Object.values(MAPS).map(async m=>{
      const url=new URL('../public/'+m.asset,import.meta.url);
      const bytes=await readFile(url);
      return [m.id,'data:image/webp;base64,'+bytes.toString('base64')];
    })));
    const results=await page.evaluate(async({moduleUri,world,maps,assets})=>{
      const {createSliceTerrain}=await import(moduleUri);
      const clearCanvas=()=>Object.assign(document.createElement('canvas'),{width:world.width,height:world.height});
      const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
      const segments=p=>p.flatMap(({points})=>points.slice(1).map(([bx,by],i)=>[...points[i],bx,by]));
      const distance=(x,y,[a,b,c,d])=>{
        const vx=c-a,vy=d-b,t=Math.max(0,Math.min(1,((x-a)*vx+(y-b)*vy)/Math.max(1e-8,vx*vx+vy*vy)));
        return Math.hypot(x-a-vx*t,y-b-vy*t);
      };
      const before=(ctx,map)=>{
        for(const {points} of map.paths) {
          ctx.lineJoin='round';ctx.lineCap='round';
          for(const [w,color] of [[8,'#192924e6'],[2,'#c6c8ae99'],[-5,'#6e7c708f'],[1.5-map.trackWidth,'#f4dbc58f']]){
            ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);
            if(w===1.5-map.trackWidth)ctx.setLineDash([3,14]);
            ctx.strokeStyle=color;ctx.lineWidth=map.trackWidth+w;ctx.stroke();ctx.setLineDash([]);
          }
        }
      };
      const results=[];
      document.body.style.cssText='margin:8px;background:#102026;font:14px system-ui;color:#eef5e9';
      for (const map of Object.values(maps)) {
        const initial=JSON.stringify(map);
        const overlay=createSliceTerrain(document,{map,world});
        const px=(source)=>{
          const board=clearCanvas(),ctx=board.getContext('2d');
          source.draw(ctx);
          return ctx.getImageData(0,0,world.width,world.height).data;
        };
        const actual=px(overlay);
        const twice=px(overlay);
        const duplicate={...map,paths:[...map.paths,...map.paths]};
        const dup=px(createSliceTerrain(document,{map:duplicate,world}));
        const legs=segments(map.paths);
        let farPixels=0, painted=0, innerTotal=0, innerHit=0;
        let red=0, green=0, blue=0, samples=0;
        for(let y=0;y<world.height;y++)for(let x=0;x<world.width;x++){
          const i=(y*world.width+x)*4,alpha=actual[i+3];
          const d=Math.min(...legs.map(q=>distance(x+.5,y+.5,q)));
          if(alpha>15){painted++;if(d>map.trackWidth/2+1.25)farPixels++;}
          if(d<map.trackWidth/2-6){innerTotal++;if(alpha>115)innerHit++;}
          if(d<6&&alpha>190){red+=actual[i];green+=actual[i+1];blue+=actual[i+2];samples++;}
        }
        results.push({map:map.id,repeat:same(actual,twice),duplicate:same(actual,dup),unchanged:initial===JSON.stringify(map),
          farPixels,painted,innerCoverage:innerHit/innerTotal,channelBalance:[red/samples,green/samples,blue/samples]});
        const row=document.createElement('section');
        row.style.cssText='display:flex;gap:10px;margin:0 0 10px';
        const img=new Image();img.src=assets[map.id];await img.decode();
        for(const adjusted of [false,true]){
          const slab=document.createElement('div'), caption=document.createElement('p'), board=clearCanvas(), ctx=board.getContext('2d');
          caption.style.margin='4px'; caption.textContent=map.name+(adjusted?' — terrain finish':' — baseline stripes');
          board.style.width='600px';
          ctx.fillStyle='#293933';ctx.fillRect(0,0,world.width,world.height);
          ctx.globalAlpha=.9;ctx.drawImage(img,0,0,world.width,world.height);ctx.globalAlpha=1;
          const tint=ctx.createLinearGradient(0,0,0,world.height);tint.addColorStop(0,'#091d1f4a');tint.addColorStop(.5,'#18363310');tint.addColorStop(1,'#0b161d64');ctx.fillStyle=tint;ctx.fillRect(0,0,world.width,world.height);
          if(adjusted)overlay.draw(ctx);else before(ctx,map);
          slab.append(caption,board);row.append(slab);
        }
        document.body.append(row);
      }
      return results;
    },{moduleUri,world:WORLD,maps:MAPS,assets});
    for(const m of results){
      assert.equal(m.repeat,true,m.map+' repeat paint');
      assert.equal(m.duplicate,true,m.map+' duplicate routes never add seams/alpha');
      assert.equal(m.unchanged,true,m.map+' renderer did not change geometry');
      assert.equal(m.farPixels,0,m.map+' no off-route material beyond AA');
      assert.ok(m.painted>18000,m.map+' route readable on a real painted surface');
      assert.ok(m.innerCoverage>.98,m.map+' contrasted interior contiguous');
    }
    assert.ok(results[0].channelBalance[0]-results[0].channelBalance[2] >
      results[1].channelBalance[0]-results[1].channelBalance[2]+4,'material contrast, not same palette on both boards');
    assert.deepEqual(errors,[]);
    if(process.env.ARKZONE_TERRAIN_PROOF)await page.screenshot({path:process.env.ARKZONE_TERRAIN_PROOF});
    console.log('terrain canvas:',JSON.stringify(results));
  } finally {await browser.close();}
});
