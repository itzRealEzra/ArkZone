import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { verifyTidewatchManifest } from '../src/tidewatch-three.js';
import { createHash } from 'node:crypto';
import { TIDEWATCH_MANIFEST, TIDEWATCH_MANIFEST_SHA, TIDEWATCH_NEUTRAL, TIDEWATCH_NEUTRAL_SHA, resolveTidewatchURLs } from '../src/tidewatch-release.js';

const hash = p => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const from = path.resolve('public/assets/tidewatch');
const out = path.resolve('dist/assets/tidewatch');
const text = p => fs.readFileSync(p,'utf8');

test('tactical lobby exposes one real Play action and keeps original art, safe areas and no dead navigation', () => {
  const main=text('src/main.js'), lobby=text('src/lobby.js'), trim=text('src/header.js');
  const flow=text('src/slice-flow.js'), shellCSS=text('src/iphone-lobby.css')+text('src/iphone-viewport.css');
  const orientation=text('src/orientation-lock.css');
  assert.match(main,/startTidewatch\(app\.querySelector\('\[data-live2d-stage\]'\)\)/);
  assert.match(main,/mountSliceFlow\(app\)/);
  assert.match(lobby,/data-live2d-stage aria-hidden="true"/);
  assert.match(trim,/class="az-mast" aria-label="ArkZone command deck"/);
  assert.match(trim,/class="az-bottom-bar" aria-hidden="true"/);
  const launcher=flow.match(/if \(phase === 'lobby'\) \{\s*current\.innerHTML = `([\s\S]*?)`/);
  assert(launcher,'could not locate the real lobby launch panel');
  assert.equal((launcher[1].match(/<button\b/g)||[]).length,1,'one actionable lobby button');
  assert.match(launcher[1],/<button type="button" data-flow="play"[^>]*aria-label="Play"/);
  assert.match(flow,/action === 'play' && state\.phase === 'lobby'\) \{ stateScreen\('roster',true\)/);
  assert.doesNotMatch(launcher[1]+lobby+trim,/<(?:nav|a|dialog)[ >]|role="button"|data-(?:open|action)=/i,'dead or duplicate navigation');
  assert.match(main,/assets\/tactical\/command-deck\.webp/,'generated tactical command backplate wired');
  assert.equal(hash('dist/assets/tactical/command-deck.webp'),hash('public/assets/tactical/command-deck.webp'));
  assert.match(shellCSS,/--ark-safe-(?:top|bottom)/);
  assert.match(shellCSS,/overscroll-behavior:none/);
  assert.match(orientation,/rotate\(90deg\)/);
});
test('built lobby uses portable relative entry, isolated fallback chunk and builds no SDK', () => {
  const html=text('dist/index.html');
  const m=html.match(/<script type="module" crossorigin src="\.\/(assets\/index-[^"]+\.js)"/);
  assert(m,'relative module entry not found');
  const js=text(path.join('dist',m[1]));
  assert(js.includes(TIDEWATCH_MANIFEST));
  assert(js.includes(TIDEWATCH_NEUTRAL));
  assert(!js.includes('assets/tidewatch/manifest.json'));
  assert(!js.includes('neutral-composite.png'));
  const chunk=js.match(/\btidewatch-three-[A-Za-z0-9_-]+\.js\b/);
  assert(chunk);
  const scripts=fs.readdirSync('dist/assets').filter(p=>p.endsWith('.js')).sort();
  assert.deepEqual(scripts,[path.basename(m[1]),chunk[0]].sort());
  const renderer=text(path.join('dist/assets',chunk[0]));
  assert(renderer.includes('data-tidewatch')||renderer.includes('tidewatchRender'));
  assert(renderer.includes('WebGLRenderer'));
  assert(!renderer.includes('neutral-composite.png'));
});

test('the exact private runtime art survives build; no source PSD or stray asset', () => {
  const manifest = verifyTidewatchManifest(JSON.parse(text(path.join(out,TIDEWATCH_MANIFEST))));
  const refs=manifest.layers.map(x=>x.src).sort();
  assert.equal(refs.length,20);
  assert.deepEqual(manifest.layers.filter(x=>!x.visible).map(x=>x.name),
    ['eye_r_lid_closed','eye_l_lid_closed']);
  assert.deepEqual(manifest.layers.slice(3,7).map(x=>x.name),
    ['hips_underpaint','glove_r','glove_l','torso_base']);
  const neutral = fs.readFileSync(path.join(out,TIDEWATCH_NEUTRAL));
  assert.equal(neutral.readUInt32BE(16),manifest.width);
  assert.equal(neutral.readUInt32BE(20),manifest.height);
  assert.deepEqual(fs.readdirSync(path.join(out,'textures')).sort(),refs.map(x=>x.split('/').at(-1)));
  assert.deepEqual(fs.readdirSync(out).sort(),[TIDEWATCH_MANIFEST,TIDEWATCH_NEUTRAL,'textures'].sort());
  for (const ref of [...refs,TIDEWATCH_MANIFEST,TIDEWATCH_NEUTRAL]) {
    assert.equal(hash(path.join(out,ref)),hash(path.join(from,ref)),ref);
  }
});

test('immutable catalog and still URLs cannot hit warmed previous-release cache entries', () => {
  const page = 'https://itzrealezra.github.io/ArkZone/?verify=old-cached-html';
  const urls = resolveTidewatchURLs('./',page);
  const old = new Map([
    [new URL('./assets/tidewatch/manifest.json',page).href,'17-layer cached manifest'],
    [new URL('./assets/tidewatch/neutral-composite.png',page).href,'previous cropped fallback']
  ]);
  assert(!old.has(urls.manifestURL.href));
  assert(!old.has(urls.neutralURL.href));
  assert.equal(urls.manifestURL.pathname,'/ArkZone/assets/tidewatch/'+TIDEWATCH_MANIFEST);
  assert.equal(urls.neutralURL.pathname,'/ArkZone/assets/tidewatch/'+TIDEWATCH_NEUTRAL);
  assert(TIDEWATCH_MANIFEST.includes(TIDEWATCH_MANIFEST_SHA.slice(0,12)));
  assert(TIDEWATCH_NEUTRAL.includes(TIDEWATCH_NEUTRAL_SHA.slice(0,12)));
  assert.equal(hash(path.join(out,TIDEWATCH_MANIFEST)),TIDEWATCH_MANIFEST_SHA);
  assert.equal(hash(path.join(out,TIDEWATCH_NEUTRAL)),TIDEWATCH_NEUTRAL_SHA);
  const loader=text('src/tidewatch-entry.js');
  assert.match(loader,/mountTidewatch\(stage, \{manifestURL: manifestURL\.href, neutralURL: neutralURL\.href\}\)/);
  assert.match(loader,/still\.src = neutralURL\.href/);
  assert.doesNotMatch(loader,/manifest\.json|neutral-composite\.png/);
});
