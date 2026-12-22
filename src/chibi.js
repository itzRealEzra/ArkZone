// A flat illustrated cutout rig in a real Three.js scene graph. All measurements
// are in stage units with +Y up. The rig origin is the ground between the boots.
export const CHIBI_HEIGHT = 108;

// Sockets are parent-relative. The boot sockets are independent of the upper
// body so a recoil or idle breath can't move the feet across the deck.
const SOCKETS = [
  ['hips', null, 0, 31],
  ['leftBoot', null, -10.5, 0],
  ['rightBoot', null, 10.5, 0],
  ['leftShoulder', 'hips', -17.5, 21],
  ['rightShoulder', 'hips', 17.5, 21],
  ['neck', 'hips', 0, 26],
  ['scarf', 'hips', -13.5, 23],
  ['bag', 'hips', -15, 15],
  ['radio', 'rightShoulder', 1.5, -26.5],
];

// Asset anchor fractions are measured from the top-left of the tight crop.
// Layer order is shared by the Canvas painter and the planes' depth offsets.
//                         socket          width height anchorU anchorV   dx     dy
const ART = [
  ['chibi-leg-l', 'leftBoot',       18.5, 35, .50, 1,    0,    0],
  ['chibi-leg-r', 'rightBoot',      18.5, 35, .50, 1,    0,    0],
  ['chibi-arm-l', 'leftShoulder',   16.5, 34, .48, .10, 0,    0],
  ['chibi-arm-r', 'rightShoulder',  16.5, 34, .52, .10, 0,    0],
  ['chibi-body', 'hips',            43,   35, .50, .84, 0,    0],
  ['chibi-bag', 'bag',              19,   23, .50, .09, -2.5, 0],
  ['chibi-scarf', 'scarf',          43,   21, .12, .31, 0,    1],
  ['chibi-head', 'neck',            65,   57, .50, .89, 0,    0],
  ['chibi-radio', 'radio',          15,   23, .34, .71, 2,    1],
].map(([id, socket, w, h, u, v, x, y], layer) => ({
  id, socket, w, h,
  left: x - u * w,
  bottom: y - (1 - v) * h,
  z: .04 + layer * .022,
}));

export const CHIBI_PARTS = Object.freeze(ART.map(part => part.id));

const clamp01 = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

function samplePose({ time = 0, attack = 999, facing = 1, motion } = {}) {
  const allowMotion = motion ?? (typeof document === 'undefined' || document.documentElement.dataset.motion !== 'off');
  const t = allowMotion && Number.isFinite(time) ? time : 0;
  const breath = allowMotion ? Math.sin(2.6 * t) : 0;
  // The stage emits the shot on this same simulation frame. Start fully
  // extended; settle through a small rebound rather than winding up after fire.
  const shot = allowMotion && Number.isFinite(attack) && attack >= 0 ? 1 - smooth(attack / .31) : 0;
  const rebound = shot > 0 ? Math.sin(attack * 29) * shot : 0;
  const loop = ((t % 8.8) + 8.8) % 8.8;
  const greeting = allowMotion ? smooth((loop - 1.45) / .32) * (1 - smooth((loop - 2.84) / .39)) * (1 - shot) : 0;

  const leftArm = -.11 - greeting * (2.00 + .18 * Math.sin((loop - 1.70) * 19)) + .035 * breath - .19 * shot;
  const rightArm = .13 + .035 * breath + shot * 1.17 + rebound * .17;

  return {
    mirror: facing < 0 ? -1 : 1,
    // Each joint is [translation addition X, translation addition Y, radians].
    joints: {
      hips: [1.6 * shot, .55 * breath - 1.2 * shot, -.055 * shot + .013 * breath],
      leftBoot: [0, 0, 0],
      rightBoot: [0, 0, 0],
      leftShoulder: [0, 0, leftArm],
      rightShoulder: [0, 0, rightArm],
      neck: [0, .55 * breath, .018 * breath + .06 * shot + .04 * greeting],
      scarf: [0, 0, allowMotion ? .085 * Math.sin(t * 3.5 - .7) - .22 * shot : 0],
      bag: [0, 0, -.048 * breath + .11 * shot],
      radio: [0, 0, -.75 * rightArm + .15 * shot],
    },
  };
}

export function makeChibi(THREE, tex) {
  const group = new THREE.Group();
  group.name = 'ArkZone • Kestrel / ground anchor';
  const mirror = new THREE.Group();
  mirror.name = 'facing';
  group.add(mirror);
  const sockets = {};

  for (const [key, parent] of SOCKETS) {
    const node = new THREE.Group();
    node.name = key;
    (parent ? sockets[parent] : mirror).add(node);
    sockets[key] = node;
  }

  const geometry = new THREE.PlaneGeometry(1, 1);
  const layers = ART.map(part => {
    const map = tex?.(part.id) ?? null;
    const material = new THREE.MeshBasicMaterial({
      map, transparent: true, alphaTest: .04, depthWrite: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = part.id;
    mesh.visible = Boolean(map);
    mesh.position.set(part.left + part.w * .5, part.bottom + part.h * .5, part.z);
    mesh.scale.set(part.w, part.h, 1);
    sockets[part.socket].add(mesh);
    return { part, material, mesh };
  });
  let disposed = false;

  function pose(input) {
    if (disposed) return;
    const { mirror: sign, joints } = samplePose(input);
    mirror.scale.x = sign;
    for (const [key, , x, y] of SOCKETS) {
      const [dx, dy, angle] = joints[key];
      const socket = sockets[key];
      socket.position.set(x + dx, y + dy, 0);
      socket.rotation.z = angle;
    }
    // Some stage loaders populate their cache after the rig is constructed.
    // Texture ownership stays with that cache; each rig owns only planes/materials.
    for (const { part, material, mesh } of layers) {
      if (material.map) continue;
      const map = tex?.(part.id);
      if (!map) continue;
      material.map = map;
      material.needsUpdate = true;
      mesh.visible = true;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    for (const { material } of layers) material.dispose();
    geometry.dispose();
    group.clear();
  }

  pose();
  return { group, pose, dispose };
}

// A 2D affine matrix in Three's +Y-up coordinate convention.
function childMatrix(parent, x, y, angle) {
  const [a, b, c, d, e, f] = parent;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [a * cos + c * sin, b * cos + d * sin,
    c * cos - a * sin, d * cos - b * sin,
    a * x + c * y + e, b * x + d * y + f];
}

function canvasSockets(x, y, size, time, attack, facing) {
  const { mirror, joints } = samplePose({ time, attack, facing });
  const scale = size / CHIBI_HEIGHT;
  const world = [scale * mirror, 0, 0, -scale, x, y];
  const matrices = {};
  for (const [key, parent, sx, sy] of SOCKETS) {
    const [dx, dy, angle] = joints[key];
    matrices[key] = childMatrix(parent ? matrices[parent] : world, sx + dx, sy + dy, angle);
  }
  return matrices;
}

const radioArt = ART.find(part => part.id === 'chibi-radio');

// Stage coordinates of the painted cyan diode on the pulse beacon, not the
// shoulder or ground anchor. Attach both renderers' pulse trails here.
export function chibiBeaconPoint(x, y, size = CHIBI_HEIGHT, time = 0, attack = 0, facing = 1) {
  const [a, b, c, d, e, f] = canvasSockets(x, y, size, time, attack, facing).radio;
  const px = radioArt.left + .54 * radioArt.w;
  const py = radioArt.bottom + .48 * radioArt.h;
  return [a * px + c * py + e, b * px + d * py + f];
}

// Same articulation and paint order as WebGL, using the very same artwork.
// size scales the entire rig; x,y is always the Canvas ground anchor.
export function drawChibi(ctx, x, y, size = CHIBI_HEIGHT, time = 0, attack = 999, facing = 1, images) {
  if (!ctx || !images || !(size > 0)) return;
  const matrices = canvasSockets(x, y, size, time, attack, facing);
  for (const part of ART) {
    const image = images(part.id);
    if (!image || image.complete === false || !(image.naturalWidth ?? image.width)) continue;
    const [a, b, c, d, e, f] = matrices[part.socket];
    ctx.save();
    // Images themselves remain upright (their local pixel Y points down).
    ctx.transform(a, b, -c, -d, e, f);
    ctx.drawImage(image, part.left, -part.bottom - part.h, part.w, part.h);
    ctx.restore();
  }
}
