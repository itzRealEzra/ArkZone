import {
  Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene,
  SRGBColorSpace, Texture, WebGLRenderer,
} from 'three';

// Design units, measured against the assembled portrait rather than a viewport.
// ax/ay are pivots inside each independently trimmed texture. Body and head
// overlap at the collar; the trailing end of the scarf is free to bend.
const ART = { width: 760, height: 940 };
const SLICES = 20;
const REGISTRATION = {
  body:  { x: 346, y: 929, width: 540, height: 600, ax: .50, ay: 1 },
  head:  { x: 346, y: 342, width: 390, height: 350, ax: .53, ay: .967 },
  scarf: { x: 302, y: 405, width: 454, height: 360, ax: .07, ay: .14 },
};

function loadPart(name) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Missing lobby rig part: ${name}`));
    img.src = `./assets/rigs/lobby-${name}.webp`;
  });
}

function partRect(spec, image) {
  const scale = Math.min(spec.width / image.naturalWidth, spec.height / image.naturalHeight);
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  return { w, h, left: -w * spec.ax, top: -h * spec.ay };
}

function layoutParts(art, time, gaze, blink) {
  const breath = Math.sin(time * 1.72);
  // Breathing origin is at the bottom of the coat. Follow this movement
  // with the head and scarf so collar and shoulder contacts stay registered.
  const bodySy = 1 + .011 * breath;
  const bodyX = gaze.x * 3.2;
  const follow = (y) => REGISTRATION.body.y + (y - REGISTRATION.body.y) * bodySy;
  return {
    body: { rect: art.body, x: REGISTRATION.body.x + bodyX, y: REGISTRATION.body.y, sy: bodySy, sx: 1, turn: 0 },
    head: { rect: art.head, x: REGISTRATION.head.x + bodyX + gaze.x * 3, y: follow(REGISTRATION.head.y) + gaze.y * 2, sy: 1,
      sx: 1 - Math.abs(gaze.x) * .012, turn: .015 * Math.sin(time * .98) + .025 * gaze.x, blink },
    scarf: { rect: art.scarf, x: REGISTRATION.scarf.x + bodyX, y: follow(REGISTRATION.scarf.y), sy: 1, sx: 1,
      turn: .018 * Math.sin(time * 1.68), tipX: 4.6 * Math.sin(time * 2.16), tipY: 14 * Math.sin(time * 2.62), flutter: 4.7 * Math.sin(time * 4.32), },
  };
}

function drape(u, p) {
  const k = Math.max(0, (u - .12) / .88);
  const response = k * k;
  return [response * p.tipX, response * p.tipY + Math.sin(k * Math.PI) * p.flutter];
}

function makeCanvas(mode) {
  const canvas = document.createElement('canvas');
  canvas.className = 'az-lobby-rig';
  canvas.dataset.renderer = mode;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none', zIndex: '0',
  });
  return canvas;
}

function fit(w, h) {
  const scale = .98 * Math.min(w / ART.width, h / ART.height);
  return { scale, x: (w - ART.width * scale) * .5, y: h - ART.height * scale };
}

function groupThree(images) {
  const canvas = makeCanvas('threejs');
  const options = { alpha: true, antialias: false, powerPreference: 'low-power' };
  const context = canvas.getContext('webgl2', options);
  if (!context) return null;
  const renderer = new WebGLRenderer({ ...options, canvas, context });
  const camera = new OrthographicCamera(0, ART.width, 0, -ART.height, .1, 21);
  camera.position.z = 10;
  const scene = new Scene();
  const textures = Object.fromEntries(Object.entries(images).map(([name, image]) => {
    const texture = new Texture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    // On a small iPhone viewport these are normal images, not a mip pyramid.
    texture.minFilter = texture.magFilter;
    return [name, texture];
  }));
  const meshes = Object.fromEntries(['scarf', 'body', 'head'].map((name, i) => {
    const geom = new PlaneGeometry(1, 1, name === 'scarf' ? SLICES : 1, 1);
    const material = new MeshBasicMaterial({
      map: textures[name], transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const mesh = new Mesh(geom, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = i;
    scene.add(mesh);
    return [name, mesh];
  }));
  renderer.setClearColor(0, 0);
  function put(name, p) {
    const m = meshes[name], count = name === 'scarf' ? SLICES : 1;
    const positions = m.geometry.attributes.position;
    const { rect } = p;
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const [dx, dy] = name === 'scarf' ? drape(u, p) : [0, 0];
      const x = rect.left + rect.w * u + dx;
      const y = -rect.top - dy;
      positions.setXYZ(i, x, y, 0);
      positions.setXYZ(i + count + 1, x, y - rect.h, 0);
    }
    positions.needsUpdate = true;
    m.position.set(p.x, -p.y, 0);
    m.scale.set(p.sx, p.sy, 1);
    m.rotation.z = -p.turn;
  }
  return {
    canvas,
    resize(w, h, dpr) {
      const { scale, x, y } = fit(w, h);
      camera.left = -x / scale;
      camera.right = (w - x) / scale;
      camera.top = y / scale;
      camera.bottom = (y - h) / scale;
      camera.updateProjectionMatrix();
      renderer.setSize(Math.max(1,Math.round(w*dpr)),Math.max(1,Math.round(h*dpr)),false);
    },
    render(pose) {
      put('body', pose.body); put('head', pose.head); put('scarf', pose.scarf);
      meshes.head.material.map = pose.head.blink ? textures.blink : textures.head;
      renderer.render(scene, camera);
    },
    destroy() {
      Object.values(meshes).forEach(({ geometry, material }) => { geometry.dispose(); material.dispose(); });
      Object.values(textures).forEach(texture => texture.dispose());
      renderer.dispose();
      canvas.remove();
    },
  };
}

function group2D(images) {
  const canvas = makeCanvas('canvas2d');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let w, h, dpr;
  function imageAt(p, image, scarf) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.turn);
    ctx.scale(p.sx, p.sy);
    const { rect } = p;
    if (!scarf) ctx.drawImage(image, rect.left, rect.top, rect.w, rect.h);
    else {
      // Use the same bent strips and interpolation as the Three mesh.
      const srcW = image.naturalWidth / SLICES;
      const dstW = rect.w / SLICES;
      for (let i = 0; i < SLICES; i++) {
        const u0 = i / SLICES, u1 = (i + 1) / SLICES;
        const [dx0, dy0] = drape(u0, p), [dx1, dy1] = drape(u1, p);
        ctx.save();
        ctx.transform(1 + (dx1 - dx0) / dstW, (dy1 - dy0) / dstW, 0, 1,
          rect.left + rect.w * u0 + dx0, rect.top + dy0);
        ctx.drawImage(image, i * srcW, 0, srcW, image.naturalHeight, 0, 0, dstW + (i < SLICES - 1 ? .4 : 0), rect.h);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  return {
    canvas,
    resize(width, height, ratio) {
      w = width; h = height; dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.imageSmoothingQuality = 'high';
    },
    render(pose) {
      const { scale, x, y } = fit(w, h);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.translate(x, y); ctx.scale(scale, scale);
      imageAt(pose.scarf, images.scarf, true);
      imageAt(pose.body, images.body, false);
      imageAt(pose.head, pose.head.blink ? images.blink : images.head, false);
    },
    destroy() { canvas.remove(); canvas.width = canvas.height = 1; },
  };
}

export function mountLobbyRig(host, { paused: initiallyPaused = false } = {}) {
  if (!(host instanceof HTMLElement)) return { setPaused() {}, destroy() {} };
  const placeholder = host.querySelector('img.az-operator');
  const plate = host.querySelector('figcaption');
  const previousOpacity = placeholder?.style.opacity ?? '';
  const previousZ = plate?.style.zIndex ?? '';
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  let backend, blockingNative = false, images, partSizes, disposed = false;
  let paused = Boolean(initiallyPaused);
  let w = 0, h = 0, dpr = 0, raf = 0, viewWatch = 0;
  let previous = 0, elapsed = 0, nextBlink = 2.25, shutUntil = 0;
  let pendingPointer = { x: 0, y: 0 }, gaze = { x: 0, y: 0 };
  host.dataset.rigState = 'loading';
  host.dataset.rigPaused = String(paused);

  function allowsMotion() {
    const preference = document.documentElement.dataset.motion;
    return preference ? preference !== 'off' : !motionPreference.matches;
  }
  function plan() {
    if (!raf && backend && !paused && !disposed && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function contextLost(event) {
    event.preventDefault();
    blockingNative = true;
    swapBackend();
  }
  function swapBackend() {
    if (disposed) return;
    if (backend) {
      backend.canvas.removeEventListener('webglcontextlost', contextLost);
      backend.destroy();
      backend = null;
    }
    if (paused || document.hidden) return;
    if (!blockingNative) {
      try { backend = groupThree(images); } catch { blockingNative = true; }
    }
    if (!backend) backend = group2D(images);
    if (!backend) { host.dataset.rigState = 'image-fallback'; if (placeholder) placeholder.style.opacity = previousOpacity; return; }
    backend.canvas.style.visibility = 'hidden';
    if (backend.canvas.dataset.renderer === 'threejs') backend.canvas.addEventListener('webglcontextlost', contextLost, false);
    host.insertBefore(backend.canvas, plate || null);
    w = h = dpr = 0;
    plan();
  }
  function tick(now) {
    raf = 0;
    if (!backend || paused || disposed || document.hidden) return;
    // A suspended or throttled tab must not resume with a jump in the pose.
    const dt = previous ? Math.min(.05, (now - previous) / 1000) : 0;
    previous = now;
    const animate = allowsMotion();
    if (animate) {
      elapsed += dt;
      const damping = 1 - Math.exp(-dt * 5);
      gaze.x += (pendingPointer.x - gaze.x) * damping;
      gaze.y += (pendingPointer.y - gaze.y) * damping;
      if (elapsed >= nextBlink) {
        shutUntil = elapsed + .115;
        nextBlink = elapsed + 2.7 + Math.random() * 2.8;
      }
    }
    // Canvas backing dimensions are logical layout dimensions, before the
    // frame's portrait-to-landscape CSS rotation.
    const targetWidth = host.clientWidth, targetHeight = host.clientHeight;
    if (targetWidth < 1 || targetHeight < 1) return; // ResizeObserver will wake a re-shown host.
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    try {
      if (targetWidth !== w || targetHeight !== h || ratio !== dpr) {
        w = targetWidth; h = targetHeight; dpr = ratio;
        backend.resize(w, h, dpr);
      }
      backend.render(layoutParts(partSizes, animate ? elapsed : 0, animate ? gaze : { x: 0, y: 0 }, animate && elapsed < shutUntil));
      backend.canvas.style.visibility = '';
      if (placeholder) placeholder.style.opacity = '0'; // Retain its alt in the accessibility tree.
      if (plate) plate.style.zIndex = '1';
      host.dataset.rigState = 'ready';
    } catch {
      if (!blockingNative && backend.canvas.dataset.renderer === 'threejs') { blockingNative = true; swapBackend(); }
      else {
        backend.destroy(); backend = null;
        host.dataset.rigState = 'image-fallback';
        if (placeholder) placeholder.style.opacity = previousOpacity;
      }
      return;
    }
    if (animate) plan(); else previous = 0;
  }
  function aim(event) {
    if (!backend || paused || document.hidden || event.pointerType === 'touch' || !allowsMotion()) return;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Invert the frame's clockwise rotation for screen-space pointer input.
    // The rendered canvas and all DOM controls use the same logical axes.
    const rotated = document.documentElement.dataset.arkRotation === '90';
    const x = rotated ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
    const y = rotated ? (rect.right - event.clientX) / rect.width : (event.clientY - rect.top) / rect.height;
    if (x < -.25 || x > 1.25 || y < -.15 || y > 1.15) { clearAim(); return; }
    pendingPointer = { x: Math.max(-1, Math.min(1, (x - .5) * 1.6)), y: Math.max(-1, Math.min(1, (y - .42) * 1.4)) };
  }
  function clearAim() { pendingPointer = { x: 0, y: 0 }; }
  // Some WebKit orientation paths can miss the final observer notification.
  // Verify geometry with a cheap watchdog without animating reduced-motion art.
  function verifyViewport() {
    if (!backend || paused || disposed || document.hidden) return;
    const nextW = host.clientWidth, nextH = host.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (nextW > 0 && nextH > 0 && (nextW !== w || nextH !== h || ratio !== dpr)) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      tick(performance.now());
    }
  }
  function halt() {
    if (raf) cancelAnimationFrame(raf);
    if (viewWatch) window.clearInterval(viewWatch);
    raf = 0; viewWatch = 0; previous = 0;
    clearAim();
  }
  function awaken() {
    if (paused || disposed || document.hidden) return;
    if (!viewWatch) viewWatch = window.setInterval(verifyViewport, 125);
    if (!backend && images) swapBackend();
    else plan();
  }
  function setPaused(value) {
    const next = Boolean(value);
    if (disposed || next === paused) return;
    paused = next;
    host.dataset.rigPaused = String(paused);
    if (paused) halt(); else awaken();
  }
  function pageVisibility() {
    if (document.hidden) halt(); else awaken();
  }
  const resize = new ResizeObserver(plan);
  resize.observe(host);
  const motion = new MutationObserver(() => { previous = 0; clearAim(); plan(); });
  motion.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  motionPreference.addEventListener('change', plan);
  window.addEventListener('pointermove', aim, { passive: true });
  window.addEventListener('blur', clearAim);
  window.addEventListener('resize', plan, { passive: true });
  window.addEventListener('arkzoneviewportchange', plan);
  window.visualViewport?.addEventListener('resize',plan,{passive:true});
  document.addEventListener('visibilitychange', pageVisibility);
  awaken();
  Promise.all(['body', 'head', 'blink', 'scarf'].map(loadPart)).then(([body, head, blink, scarf]) => {
    if (disposed) return;
    images = { body, head, blink, scarf };
    partSizes = Object.fromEntries(Object.keys(REGISTRATION).map(name => [name, partRect(REGISTRATION[name], images[name])]));
    awaken();
  }).catch(() => { if (!disposed) host.dataset.rigState = 'image-fallback'; });

  return {
    setPaused,
    destroy() {
      if (disposed) return;
      disposed = true;
      halt();
      resize.disconnect(); motion.disconnect();
      motionPreference.removeEventListener('change', plan);
      window.removeEventListener('pointermove', aim);
      window.removeEventListener('blur', clearAim);
      window.removeEventListener('resize', plan);
      window.removeEventListener('arkzoneviewportchange', plan);
      window.visualViewport?.removeEventListener('resize',plan);
      document.removeEventListener('visibilitychange', pageVisibility);
      backend?.canvas.removeEventListener('webglcontextlost', contextLost);
      backend?.destroy();
      if (placeholder) placeholder.style.opacity = previousOpacity;
      if (plate) plate.style.zIndex = previousZ;
      delete host.dataset.rigState;
      delete host.dataset.rigPaused;
    },
  };
}
