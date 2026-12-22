import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { OPERATORS } from '../src/slice-data.js';

const hash = p => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const text = p => fs.readFileSync(p,'utf8');

test('tactical lobby exposes only real Play and Operators actions with safe areas and stage', () => {
  const main=text('src/main.js'), lobby=text('src/lobby.js'), trim=text('src/header.js');
  const flow=text('src/slice-flow.js'), shellCSS=text('src/iphone-lobby.css')+text('src/iphone-viewport.css');
  const orientation=text('src/orientation-lock.css');
  assert.match(main,/createOperatorLobbyDisplay\(app\)/);
  assert.match(main,/mountSliceFlow\(app,\{onLobbyOperator:showOperator\}\)/);
  assert.match(lobby,/data-operator-portrait aria-hidden="true"/);
  assert.match(trim,/class="az-mast" aria-label="ArkZone command deck"/);
  assert.match(trim,/class="az-bottom-bar" aria-hidden="true"/);
  const launcher=flow.match(/if \(phase === 'lobby'\) \{\s*current\.innerHTML = `([\s\S]*?)`/);
  assert(launcher,'could not locate the real lobby launch panel');
  assert.equal((launcher[1].match(/<button\b/g)||[]).length,2,'two implemented lobby actions');
  assert.match(launcher[1],/<button type="button" data-flow="play"[^>]*aria-label="Play"/);
  assert.match(launcher[1],/data-flow="operators">Operators/);
  assert.match(flow,/action === 'play'.*stateScreen\('roster',true\)/);
  assert.match(flow,/action === 'operators'.*stateScreen\('operators',true\)/);
  assert.match(flow,/action === 'apply-lobby-operator'[^\n]+profile\.select\(state\.previewID\)/);
  assert.doesNotMatch(launcher[1]+lobby+trim,/<(?:nav|a|dialog)[ >]|role="button"|data-(?:open|action)=/i,'dead or duplicate navigation');
  assert.match(main,/assets\/tactical\/command-deck\.webp/,'generated tactical command backplate wired');
  assert.equal(hash('dist/assets/tactical/command-deck.webp'),hash('public/assets/tactical/command-deck.webp'));
  assert.match(shellCSS,/--ark-safe-(?:top|bottom)/);
  assert.match(shellCSS,/overscroll-behavior:none/);
  assert.match(orientation,/rotate\(90deg\)/);
});
test('built lobby uses a portable entry and isolated real Three.js with no legacy portrait request', () => {
  const index=text('dist/index.html');
  const m=index.match(/<script type="module" crossorigin src="\.\/(assets\/index-[^"]+\.js)"/);
  assert(m,'relative module entry not found');
  const js=text(path.join('dist',m[1]));
  const chunk=js.match(/\boperator-portrait-[A-Za-z0-9_-]+\.js\b/);
  assert(chunk,'original operator renderer must be lazy-loaded');
  const scripts=fs.readdirSync('dist/assets').filter(p=>p.endsWith('.js')).sort();
  assert.deepEqual(scripts,[path.basename(m[1]),chunk[0]].sort());
  const renderer=text(path.join('dist/assets',chunk[0]));
  assert(renderer.includes('operatorPortraitRender'));
  assert(renderer.includes('WebGLRenderer'));
  assert(renderer.includes('canvas2d'));
  assert.doesNotMatch(js+renderer,/assets\/tidewatch\/(?:manifest-|neutral-composite-)/);
});
test('six exact original runtime images are shared from the operator catalog and shipped unchanged', () => {
  const refs=Object.values(OPERATORS).flatMap(op=>[op.portrait,op.asset]).sort();
  assert.equal(new Set(refs).size,6);
  assert.deepEqual(fs.readdirSync('dist/assets/operators').sort(),refs.map(r=>path.basename(r)));
  for(const ref of refs){
    const runtime=path.join('dist',ref);
    const digest=hash(runtime);
    assert.equal(digest,hash(path.join('public',ref)),ref);
    assert(ref.endsWith('-'+digest.slice(0,12)+'.webp'),ref);
    const hdr=fs.readFileSync(runtime).subarray(0,12);
    assert.equal(hdr.toString('ascii',0,4),'RIFF',ref);
    assert.equal(hdr.toString('ascii',8,12),'WEBP',ref);
  }
});
