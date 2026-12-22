/* ArkZone Tidewatch original t004 portrait with registered gloves/hem, animated Three.js 2.5D layers. Not Live2D/Cubism. */
import * as THREE from 'three';
import { TIDEWATCH_NEUTRAL } from './tidewatch-release.js';

const FRAME = 1000 / 30;
const PAD = 13;
const active = new WeakMap();

const ORDER = [
  'hair_back_main', 'neckline_underpaint', 'face_neck_underpaint',
  'hips_underpaint', 'glove_r', 'glove_l', 'torso_base',
  'brow_r', 'brow_l', 'eye_r_white', 'eye_l_white', 'eye_r_iris_pupil', 'eye_l_iris_pupil',
  'eye_r_lid_upper_lash', 'eye_l_lid_upper_lash', 'eye_r_lid_closed', 'eye_l_lid_closed',
  'mouth_closed_study', 'hair_front_main', 'mantle_front'
];
const eyeOf = id => /^eye_([rl])_/.exec(id)?.[1];
const isClosed = id => id.endsWith('_lid_closed');
const bodyExtends = id => id === 'hips_underpaint' || id.startsWith('glove_');
const upper = id => id === 'face_neck_underpaint' || id.startsWith('hair_') ||
  id.startsWith('brow_') || id.startsWith('eye_') || id.startsWith('mouth_');

function smooth(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function blink(t, side) {
  const at = (t + 0.025 * (side === 'r')) % 13.32;
  const time = at - (at < 6 ? 2.16 : at < 10.5 ? 7.07 : 10.87);
  return smooth(0, 0.105, time) * (1 - smooth(0.135, 0.282, time));
}

export function motionAt(seconds) {
  const t = Math.max(0, seconds);
  return {
    tilt: (0.78 * Math.sin(t * 0.81) + 0.47 * Math.sin(t * 1.26)) * Math.PI / 180,
    breath: Math.sin(t * 1.35),
    cloth: 0.65 * Math.sin(t * 1.03) + 0.35 * Math.sin(t * 1.71),
    blink: { r: blink(t, 'r'), l: blink(t, 'l') }
  };
}

export function verifyTidewatchManifest(raw) {
  const { width, height, layers } = raw ?? {};
  if (width !== 1024 || height !== 1208 || !Array.isArray(layers) || layers.length !== ORDER.length) {
    throw new Error('Expected the registered 20-part extended Tidewatch manifest');
  }
  const seen = new Set();
  for (const [i, part] of layers.entries()) {
    if (!part || part.name !== ORDER[i] || typeof part.src !== 'string' || seen.has(part.src) ||
        ![part.x, part.y, part.width, part.height].every(Number.isInteger) ||
        part.x < 0 || part.y < 0 || part.width < 1 || part.height < 1 ||
        part.x + part.width > width || part.y + part.height > height ||
        part.visible !== !isClosed(part.name)) {
      throw new Error('Unexpected Tidewatch layer, alpha dimensions, visibility or order');
    }
    seen.add(part.src);
  }
  return { width, height, layers };
}

// Camera in authored art coordinates. The stage owns safe areas. CSS transforms do not enter here.
export function tidewatchCamera(artWidth, artHeight, stageWidth, stageHeight, pad = PAD) {
  const fit = Math.min(Math.max(1, stageWidth - 2 * pad) / artWidth,
    Math.max(1, stageHeight - 2 * pad) / artHeight);
  return {
    left: (artWidth - stageWidth / fit) / 2,
    right: (artWidth + stageWidth / fit) / 2,
    top: (-artHeight + stageHeight / fit) / 2,
    bottom: (-artHeight - stageHeight / fit) / 2,
    fit
  };
}

function asset(manifestURL, ref) {
  const root = new URL('.', manifestURL);
  const u = new URL(ref, root);
  if (!ref || /[:\\?#%]|^\/|(?:^|\/)\.\.(?:\/|$)/.test(ref) || u.origin !== root.origin ||
      !u.pathname.startsWith(root.pathname)) throw new Error('Tidewatch asset path is not project-relative');
  return u.href;
}

async function bitmap(src, signal, win) {
  const result = await win.fetch(src, { signal, credentials: 'same-origin' });
  if (!result.ok || !/^image\//i.test(result.headers.get('content-type') ?? '')) {
    throw new Error('Tidewatch layer does not resolve to an image');
  }
  const objectURL = win.URL.createObjectURL(await result.blob());
  try {
    const img = new win.Image();
    img.src = objectURL;
    await img.decode();
    signal.throwIfAborted();
    return img;
  } finally {
    win.URL.revokeObjectURL(objectURL);
  }
}

function meshFor(part, image) {
  const id = part.name;
  const deforms = id === 'face_neck_underpaint' || id === 'torso_base' || bodyExtends(id) || id === 'mantle_front';
  const geometry = new THREE.PlaneGeometry(part.width, part.height, deforms ? 10 : 1, deforms ? 16 : 1);
  geometry.translate(part.x + part.width / 2, -part.y - part.height / 2, 0);
  const tex = new THREE.Texture(image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false
  });
  const mesh = new THREE.Mesh(geometry, material);
  const positions = geometry.attributes.position;
  positions.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // authored world coordinates live in geometry vertices
  mesh.visible = part.visible;
  return { id, mesh, material, geometry, tex, positions,
    original: positions.array.slice(), eye: eyeOf(id), closed: isClosed(id), head: upper(id) };
}

function deform(part, m, eyeCenter) {
  const { id, mesh, original, positions, head, closed, eye } = part;
  const closure = eye ? m.blink[eye] : 0;
  mesh.visible = eye ? closed === (closure >= 0.76) : true;
  if (!mesh.visible || id === 'neckline_underpaint') return;
  const c = Math.cos(m.tilt), s = Math.sin(m.tilt);
  for (let i = 0; i < original.length; i += 3) {
    let x = original[i], y = -original[i + 1];
    if (eye && !closed) {
      // Move every open-eye element around one shared seam so iris/sclera/lash track together.
      y = eyeCenter[eye] + (y - eyeCenter[eye]) * (1 - 0.86 * smooth(0, 0.76, closure));
    }
    if (head) {
      const weight = id === 'face_neck_underpaint' ? 1 - smooth(310, 425, y) : 1;
      const dx = x - 520, dy = y - 408;
      const rx = 520 + dx * c - dy * s, ry = 408 + dx * s + dy * c;
      x += (rx - x) * weight;
      y += (ry - y) * weight;
    }
    if (id === 'torso_base' || bodyExtends(id)) {
      // Keep the cuffs and hip overlap pinned to the breathing lower armor.
      const f = smooth(780, 965, y);
      x += (x - 530) * 0.004 * m.breath * f;
      y -= 1.8 * f * m.breath;
    }
    if (id === 'mantle_front') {
      // Cloth only: root holds; right-weight falloff preserves the clasp and cords.
      const f = smooth(620, 1010, y) * (1 - smooth(320, 435, x));
      x += 6.5 * m.cloth * f;
      y += 2.1 * m.cloth * f - 1.45 * smooth(785, 1010, y) * m.breath;
    }
    positions.array[i] = x;
    positions.array[i + 1] = -y;
  }
  positions.needsUpdate = true;
}

// Same registered layer geometry, orthographic fit and pose controls on devices blocking WebGL.
// Canvas 2D uses pinned affine cloth/armor bands rather than WebGL's fine vertex meshes.
function paintSoftware(ctx, layers, eyeCenter, motion, width, height, box, ratio) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const scale = ratio * box.fit;
  ctx.setTransform(scale, 0, 0, scale, -box.left * scale, box.top * scale);
  ctx.imageSmoothingEnabled = true;
  for (const { part, image, eye, closed, head } of layers) {
    const { name, x, y, width: w, height: h } = part;
    const blink = eye ? motion.blink[eye] : 0;
    if (eye && closed !== (blink >= 0.76)) continue;
    ctx.save();
    if (head) {
      ctx.translate(520, 408);
      ctx.rotate(motion.tilt);
      ctx.translate(-520, -408);
    }
    if (eye && !closed) {
      ctx.translate(0, eyeCenter[eye]);
      ctx.scale(1, 1 - 0.86 * smooth(0, 0.76, blink));
      ctx.translate(0, -eyeCenter[eye]);
    }
    if (name === 'mantle_front' || name === 'torso_base') {
      // Leave the collar, clasp, ropes and shoulder root unmoved. Pin the continuum at the cut.
      const cape = name === 'mantle_front';
      const split = (cape ? 724 : 784) - y;
      ctx.drawImage(image, 0, 0, w, split, x, y, w, split);
      ctx.translate(0, y + split);
      ctx.transform(1, 0, cape ? motion.cloth * 0.023 : 0, 1 - motion.breath * 0.008, 0, 0);
      ctx.drawImage(image, 0, split, w, h - split, x, 0, w, h - split);
    } else if (bodyExtends(name)) {
      // Apply the torso's exact pinned lower-band transform to attached material.
      ctx.translate(0, 784);
      ctx.transform(1, 0, 0, 1 - motion.breath * 0.008, 0, 0);
      ctx.drawImage(image, x, y - 784);
    } else {
      ctx.drawImage(image, x, y);
    }
    ctx.restore();
  }
}

function overlay(node, contain) {
  node.setAttribute('aria-hidden', 'true');
  node.draggable = false;
  Object.assign(node.style, {
    position: 'absolute', inset: '0', display: 'block',
    width: '100%', height: '100%', pointerEvents: 'none',
    boxSizing: 'border-box', background: 'transparent',
    ...(contain ? { objectFit: 'contain', padding: PAD + 'px' } : {})
  });
}

/** Load art, reveal first good frame only, and fall back to matching neutral art if WebGL fails. */
export function mountTidewatch(stage, { manifestURL, neutralURL, onError = () => {} } = {}) {
  if (!stage?.ownerDocument) throw new TypeError('A lobby character stage is required');
  if (active.has(stage)) return active.get(stage);
  const doc = stage.ownerDocument;
  const win = doc.defaultView;
  const manifest = new URL(manifestURL, doc.baseURI);
  const neutral = new URL(neutralURL ?? TIDEWATCH_NEUTRAL, manifest);
  if (manifest.origin !== new URL(doc.baseURI).origin || neutral.origin !== manifest.origin) {
    throw new Error('Tidewatch files must be served from the lobby origin');
  }
  const canvas = doc.createElement('canvas');
  overlay(canvas, false);
  const media = win.matchMedia('(prefers-reduced-motion: reduce)');
  const loadController = new AbortController();
  const callbacks = [];
  const parts = [];
  const counters = { draws: 0, resizes: 0, meshes: 0 };
  let renderer, scene, camera, art, eyeCenter, neutralImage, softCanvas, softContext, softLayers, logicalBox;
  let backend = 'none';
  let raf = null, lastDraw = null, elapsed = 0, dirty = true, previousSize = '';
  let state = 'loading', settle, visible = false;
  const ready = new Promise(resolve => { settle = resolve; });
  const handle = { ready, dispose, get state() { return state; }, getStats: () => ({ ...counters, backend }) };
  active.set(stage, handle);
  stage.dataset.tidewatchRender = 'loading';
  stage.dataset.tidewatchBackend = backend;

  function setState(next, complete = true) {
    state = next;
    stage.dataset.tidewatchRender = next;
    if (complete && settle) { settle({ state: next }); settle = undefined; }
  }
  function listen(target, name, cb) {
    target.addEventListener(name, cb);
    callbacks.push(() => target.removeEventListener(name, cb));
  }
  function report(error) { try { onError(error); } catch { /* observer is optional */ } }
  function cancel() {
    if (raf !== null) { win.cancelAnimationFrame(raf); raf = null; }
    lastDraw = null;
  }
  function release() {
    cancel();
    for (const cb of callbacks.splice(0)) { try { cb(); } catch { /* keep freeing */ } }
    canvas.remove();
    softCanvas?.remove();
    softCanvas = undefined;
    softContext = undefined;
    softLayers = undefined;
    visible = false;
    for (const p of parts.splice(0)) {
      p.tex.dispose();
      p.geometry.dispose();
      p.material.dispose();
    }
    scene?.clear();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = undefined;
    }
  }
  function setBackend(next) { backend = next; stage.dataset.tidewatchBackend = next; }
  function dispose() {
    if (state === 'disposed') return;
    setBackend('none');
    setState('disposed');
    active.delete(stage);
    loadController.abort();
    release();
    neutralImage?.remove();
    neutralImage = undefined;
  }
  async function fallback(error) {
    if (!['loading', 'animated'].includes(state)) return;
    setBackend('none');
    setState('falling-back', false);
    loadController.abort();
    release();
    report(error);
    if (state !== 'falling-back') return;
    try {
      const image = doc.createElement('img');
      overlay(image, true);
      image.alt = '';
      image.decoding = 'async';
      image.src = neutral.href;
      neutralImage = image;
      await image.decode();
      if (state !== 'falling-back') return;
      if (!stage.isConnected) { dispose(); return; }
      stage.append(image);
      setBackend('image');
      setState('static');
    } catch (cause) {
      if (state !== 'falling-back') return;
      setState('failed');
      report(cause);
    }
  }
  function schedule() {
    if (raf === null && (renderer || softContext) && art && !doc.hidden &&
        ['loading', 'animated'].includes(state)) raf = win.requestAnimationFrame(draw);
  }
  function invalidate() { dirty = true; schedule(); }
  function draw(now) {
    raf = null;
    if (doc.hidden || !(renderer || softContext) || !['loading', 'animated'].includes(state)) return;
    if (!stage.isConnected) { dispose(); return; }
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) { lastDraw = null; return; }
    const still = media.matches;
    const delta = lastDraw === null ? 0 : now - lastDraw;
    if (!dirty && (still || (lastDraw !== null && delta < FRAME - 0.85))) {
      if (!still) schedule();
      return;
    }
    try {
      const ratio = Math.max(1, Math.min(win.devicePixelRatio || 1, renderer ? 1.75 : 1.35));
      const sizeKey = `${w}:${h}:${ratio}`;
      if (sizeKey !== previousSize) {
        logicalBox = tidewatchCamera(art.width, art.height, w, h);
        if (renderer) {
          camera.left = logicalBox.left;
          camera.right = logicalBox.right;
          camera.top = logicalBox.top;
          camera.bottom = logicalBox.bottom;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(ratio);
          renderer.setSize(w, h, false);
        } else {
          softCanvas.width = Math.round(w * ratio);
          softCanvas.height = Math.round(h * ratio);
        }
        previousSize = sizeKey;
        counters.resizes += 1;
      }
      const nextDelta = dirty || lastDraw === null ? Math.max(0, delta) : FRAME * Math.max(1, Math.floor((delta + 0.85) / FRAME));
      elapsed += still ? 0 : Math.min(nextDelta, 70) / 1000;
      const current = motionAt(still ? 0 : elapsed);
      if (renderer) {
        for (const p of parts) deform(p, current, eyeCenter);
        renderer.render(scene, camera);
        if (renderer.getContext().isContextLost()) throw new Error('Tidewatch WebGL context lost');
      } else {
        paintSoftware(softContext, softLayers, eyeCenter, current,
          softCanvas.width, softCanvas.height, logicalBox, ratio);
      }
      counters.draws += 1;
      lastDraw = dirty || lastDraw === null ? now : Math.min(now, lastDraw + nextDelta);
      dirty = false;
      if (!visible) {
        stage.append(renderer ? canvas : softCanvas);
        visible = true;
        setState('animated');
      }
      if (!still) schedule();
    } catch (error) { void fallback(error); }
  }
  void (async () => {
    try {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas, alpha: true, premultipliedAlpha: true,
          antialias: false, powerPreference: 'low-power'
        });
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        setBackend('webgl');
        listen(canvas, 'webglcontextlost', () => { void fallback(new Error('Tidewatch WebGL context lost')); });
      } catch (gpuError) {
        renderer?.dispose();
        renderer = undefined;
        softCanvas = doc.createElement('canvas');
        overlay(softCanvas, false);
        softContext = softCanvas.getContext('2d', { alpha: true, desynchronized: false });
        if (!softContext) throw gpuError;
        setBackend('canvas2d');
      }
      listen(doc, 'visibilitychange', () => { if (doc.hidden) cancel(); else invalidate(); });
      listen(win, 'resize', invalidate);
      listen(win, 'arkzoneviewportchange', invalidate);
      const onMotion = () => { cancel(); invalidate(); };
      if (media.addEventListener) listen(media, 'change', onMotion);
      else {
        media.addListener(onMotion);
        callbacks.push(() => media.removeListener(onMotion));
      }
      if (win.ResizeObserver) {
        const ro = new win.ResizeObserver(invalidate);
        callbacks.push(() => ro.disconnect());
        ro.observe(stage);
      }
      const signal = loadController.signal;
      const response = await win.fetch(manifest.href, { signal, credentials: 'same-origin' });
      if (!response.ok) throw new Error('Tidewatch art catalog unavailable');
      const data = verifyTidewatchManifest(await response.json());
      const images = await Promise.all(data.layers.map(part => bitmap(asset(manifest, part.src), signal, win)));
      signal.throwIfAborted();
      if (renderer) {
        scene = new THREE.Scene();
        camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.001, 100);
        camera.position.z = 10;
      } else softLayers = [];
      eyeCenter = {};
      for (const [i, part] of data.layers.entries()) {
        const img = images[i];
        if (img.naturalWidth !== part.width || img.naturalHeight !== part.height) {
          throw new Error('Tidewatch raster dimensions disagree with layer catalog');
        }
        if (renderer) {
          const layer = meshFor(part, img);
          layer.mesh.renderOrder = i;
          scene.add(layer.mesh);
          parts.push(layer);
        } else {
          softLayers.push({ part, image: img, head: upper(part.name), eye: eyeOf(part.name), closed: isClosed(part.name) });
        }
        if (isClosed(part.name)) eyeCenter[eyeOf(part.name)] = part.y + part.height / 2;
      }
      counters.meshes = parts.length;
      art = data;
      schedule();
    } catch (error) {
      if (!loadController.signal.aborted) void fallback(error);
    }
  })();
  return handle;
}
