import * as THREE from 'three';
import scan from '../../data/demos/hallway/room.json';
import { loadTextures } from '../../packages/room-runtime/materials';
import { batchStatic } from '../../packages/room-runtime/batch';
import { box, boxSpan, cylinder, lathe, mesh } from '../../packages/room-runtime/helpers';
import type { BuiltRoom, RoomLayout, RoomModule } from '../../packages/room-runtime/types';
import { hallMaterials, type HallMats } from './materials';
import { buildShell, type HallShellOptions, ceilingAt, CEILING_MAX, insideHall, onWall, POLYGON, wallByName, WALLS } from './shell';

/**
 * Hallway, rebuilt from the November 29 evening scan (one session, 179 photos, LiDAR mesh).
 * Furniture positions and heights are from the mesh; shapes, colours and decor from the photos.
 * Evening, with the pendant and the arm's spot bar on.
 */

/** Furniture footprints from the mesh (x0, x1, z0, z1) */
const SIDEBOARD = { x0: -2.28, x1: -1.17, z0: 0.16, z1: 0.55, top: 1.31, legs: 0.16 };
const WARDROBE = { x0: 0.29, x1: 1.23, z0: 0.16, z1: 0.61, top: 1.95 };
const STOOL = { x: 0.81, z: 1.4, w: 0.42, d: 0.32, h: 0.47 };
const PLANT = { x: -0.98, z: 0.36 };
const PENDANT = { x: -1.15, z: 0.9, bottom: 2.05, top: 2.27 };
const SPOTS = { x: 1.95, z: 0.45 };
/** Floor coverings, from the photos projected onto the floor */
const RUNNER = { x: -1.1, z: 0.86, w: 2.0, d: 0.55 };
const MAT = { x: 0.78, z: 0.95, w: 0.8, d: 0.54 };

const BLOCKED: [number, number, number, number][] = [
  [SIDEBOARD.x0, SIDEBOARD.x1, SIDEBOARD.z0, SIDEBOARD.z1],
  [WARDROBE.x0, WARDROBE.x1, WARDROBE.z0, WARDROBE.z1],
  [STOOL.x - STOOL.w / 2, STOOL.x + STOOL.w / 2, STOOL.z - STOOL.d / 2, STOOL.z + STOOL.d / 2],
  [PLANT.x - 0.17, PLANT.x + 0.17, PLANT.z - 0.17, PLANT.z + 0.17],
];

/**
 * White sideboard (photos 0, 21, 48, 56): two drawers over two doors, push-to-open (no handles),
 * on tapered teak legs. Wooden owl, two little turned trees and a tray on top.
 */
function sideboard(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'sideboard';
  const { x0, x1, z0, z1, top, legs } = SIDEBOARD;
  const cx = (x0 + x1) / 2, w = x1 - x0;
  g.add(boxSpan([x0, legs, z0], [x1, top, z1 - 0.02], m.whiteCabinet));
  // fronts with 3 mm shadow gaps
  const front = z1 - 0.02;
  const drawerTop = top - 0.2;
  for (const [a, b] of [[x0, cx], [cx, x1]]) {
    g.add(boxSpan([a + 0.002, drawerTop + 0.002, front], [b - 0.002, top - 0.002, front + 0.018], m.whiteCabinet));
    g.add(boxSpan([a + 0.002, legs + 0.002, front], [b - 0.002, drawerTop - 0.002, front + 0.018], m.whiteCabinet));
  }
  g.add(boxSpan([x0 + 0.005, drawerTop - 0.002, front], [x1 - 0.005, drawerTop + 0.002, front + 0.012], m.shadowGap));
  g.add(boxSpan([cx - 0.002, legs + 0.005, front], [cx + 0.002, top - 0.005, front + 0.012], m.shadowGap));
  // tapered, slightly splayed teak legs
  for (const lx of [x0 + 0.05, x1 - 0.05]) for (const lz of [z0 + 0.05, z1 - 0.07]) {
    const leg = cylinder(0.018, legs, [lx, legs / 2, lz], m.teak, 12, 0.012);
    leg.rotation.z = (lx < cx ? 1 : -1) * 0.06;
    g.add(leg);
  }
  // decor: owl, trees, tray
  const owl = new THREE.Group();
  owl.add(box([0.13, 0.17, 0.1], [0, 0.085, 0], m.pine));
  owl.add(box([0.14, 0.07, 0.11], [0, 0.2, 0], m.pine));
  for (const s of [-1, 1]) owl.add(cylinder(0.024, 0.01, [s * 0.032, 0.2, 0.057], m.mount, 16).rotateX(Math.PI / 2));
  owl.position.set(x0 + 0.18, top, (z0 + z1) / 2);
  owl.rotation.y = 0.3;
  g.add(owl);
  for (const [dx, h] of [[0.33, 0.13], [0.4, 0.09]]) g.add(lathe([[0, 0], [0.035, 0], [0.012, h * 0.55], [0.026, h * 0.55], [0, h]], m.pine, 10).translateX(x0 + dx).translateY(top).translateZ((z0 + z1) / 2));
  g.add(cylinder(0.15, 0.015, [cx + 0.12, top + 0.008, (z0 + z1) / 2], m.teak, 32));
  g.add(cylinder(0.05, 0.1, [x1 - 0.18, top + 0.05, (z0 + z1) / 2 - 0.04], m.ceramicOrange, 20));
  return g;
}

/** Tall white wardrobe (photos 104, 108, 112): two flush doors on a recessed plinth, two black woven baskets on top */
function wardrobe(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'wardrobe';
  const { x0, x1, z0, z1, top } = WARDROBE;
  const cx = (x0 + x1) / 2;
  g.add(boxSpan([x0 + 0.02, 0, z0], [x1 - 0.02, 0.08, z1 - 0.06], m.whiteCabinet));
  g.add(boxSpan([x0, 0.08, z0], [x1, top, z1 - 0.02], m.whiteCabinet));
  for (const [a, b] of [[x0, cx], [cx, x1]]) g.add(boxSpan([a + 0.002, 0.082, z1 - 0.02], [b - 0.002, top - 0.002, z1], m.whiteCabinet));
  g.add(boxSpan([cx - 0.002, 0.09, z1 - 0.02], [cx + 0.002, top - 0.01, z1 + 0.001], m.shadowGap));
  for (const [bx, bw] of [[x0 + 0.24, 0.36], [x1 - 0.22, 0.32]]) g.add(box([bw, 0.3, 0.32], [bx, top + 0.15, (z0 + z1) / 2], m.basket));
  return g;
}

/** Birch step stool (photo 64): seat with a hand slot, splayed legs, stretchers */
function stool(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'stool';
  const { w, d, h } = STOOL;
  g.add(box([w, 0.025, d], [0, h - 0.0125, 0], m.birch));
  for (const sx of [-1, 1]) {
    const side = box([0.025, h - 0.025, d * 0.82], [sx * (w / 2 - 0.05), (h - 0.025) / 2, 0], m.birch);
    side.rotation.z = sx * 0.08;
    g.add(side);
  }
  g.add(box([w - 0.12, 0.05, 0.02], [0, 0.16, 0], m.birch));
  g.position.set(STOOL.x, 0, STOOL.z);
  return g;
}

/** ZZ plant in a grey pot on a three-legged wooden stand (photo 40) */
function plant(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'plant';
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = cylinder(0.012, 0.32, [Math.cos(a) * 0.1, 0.15, Math.sin(a) * 0.1], m.teak, 8);
    leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
    g.add(leg);
  }
  g.add(cylinder(0.12, 0.02, [0, 0.3, 0], m.teak, 24));
  g.add(cylinder(0.13, 0.2, [0, 0.41, 0], m.potGrey, 28, 0.1));
  const rnd = (i: number) => ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1;
  for (let i = 0; i < 11; i++) {
    const a = rnd(i) * Math.PI * 2, tilt = 0.15 + rnd(i + 20) * 0.45, len = 0.32 + rnd(i + 40) * 0.25;
    const stem = new THREE.Group();
    stem.add(cylinder(0.006, len, [0, len / 2, 0], m.plantGreen, 6));
    for (let k = 1; k <= 5; k++) {
      const leaf = mesh(new THREE.SphereGeometry(0.03, 6, 4), m.plantGreen, 'leaf');
      leaf.scale.set(1, 0.25, 1.6);
      leaf.position.set(0.018 * (k % 2 ? 1 : -1), (k / 6) * len + 0.05, 0);
      stem.add(leaf);
    }
    stem.position.set(0, 0.48, 0);
    stem.rotation.set(Math.cos(a) * tilt, 0, Math.sin(a) * tilt);
    g.add(stem);
  }
  g.position.set(PLANT.x, 0, PLANT.z);
  return g;
}

/**
 * The owner's framed pictures. Sizes and positions were measured by projecting each frame's
 * corners from a straight-on photo onto the wall (gallery: photo 81; above the sideboard:
 * photo 0). The artwork is a perspective-corrected crop of that photo, kept with the personal
 * assets (git-ignored, like the photos); without it the opening shows a flat stand-in colour.
 */
const PICTURES = [
  // gallery between the kitchen and living-room doors, slim blue-grey or wood frames
  { name: 'cat', wall: 'south', x: -0.99, y: 1.873, w: 0.16, h: 0.193, mould: 0.02, frame: 'frameLight', stand: '#d48a45' },
  { name: 'blue', wall: 'south', x: -0.992, y: 1.596, w: 0.2, h: 0.254, mould: 0.013, frame: 'frameBlueGrey', stand: '#6f8ea3' },
  { name: 'landscape', wall: 'south', x: -1.087, y: 1.25, w: 0.424, h: 0.316, mould: 0.017, frame: 'frameBlueGrey', stand: '#d5dadb' },
  { name: 'tiny', wall: 'south', x: -1.211, y: 1.528, w: 0.091, h: 0.083, mould: 0.026, frame: 'frameWood', stand: '#7d7440' },
  // above the sideboard, black frames
  { name: 'small', wall: 'north', x: -1.934, y: 1.789, w: 0.261, h: 0.365, mould: 0.035, frame: 'frameBlack', stand: '#e8e0cc' },
  { name: 'bear', wall: 'north', x: -1.508, y: 1.797, w: 0.447, h: 0.538, mould: 0.022, frame: 'frameBlack', stand: '#d9d4c8' },
] as const;

/** Frame moulding around an opening filled with the picture (or its stand-in colour) */
function frame(w: number, h: number, f: number, frameMat: THREE.Material, picture: THREE.Material) {
  const g = new THREE.Group();
  const t = 0.022;
  g.add(box([w, f, t], [0, h / 2 - f / 2, t / 2], frameMat), box([w, f, t], [0, -h / 2 + f / 2, t / 2], frameMat));
  g.add(box([f, h - 2 * f, t], [-w / 2 + f / 2, 0, t / 2], frameMat), box([f, h - 2 * f, t], [w / 2 - f / 2, 0, t / 2], frameMat));
  const pic = mesh(new THREE.PlaneGeometry(w - 2 * f, h - 2 * f), picture, 'picture');
  pic.position.z = 0.008;
  pic.castShadow = false;
  g.add(pic);
  return g;
}

async function loadArt() {
  const loader = new THREE.TextureLoader();
  const files = [...PICTURES.map((p) => `${p.name}.jpg`), 'pug-clock.png'];
  const entries = await Promise.all(files.map(async (file) => {
    const t = await loader.loadAsync(`/hallway/art/${file}`).catch(() => null);
    if (t) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; }
    return [file.replace(/\.\w+$/, ''), t] as const;
  }));
  return new Map(entries);
}

function wallDecor(m: HallMats, art: Map<string, THREE.Texture | null>) {
  const out: [string, THREE.Object3D][] = [];
  for (const p of PICTURES) {
    const w = wallByName(p.wall);
    // u runs to the viewer's right: +x on the north wall, −x on the south wall
    const u = p.wall === 'north' ? p.x - w.origin.x : w.origin.x - p.x;
    const tex = art.get(p.name);
    const picture = new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : p.stand, map: tex ?? null, roughness: 0.85 });
    out.push([p.wall, onWall(frame(p.w, p.h, p.mould, m[p.frame], picture), w, u, p.y)]);
  }
  // pug pendulum clock beside the gallery (photo 81): a cut-out wooden pug on a red shelf, clock
  // face on its chest, crown bob below. Its cut-out from the photo stands 3 cm off the wall.
  const south = wallByName('south');
  const PUG = { x: -1.224, y: 1.686, w: 0.164, h: 0.266 };
  const pugTex = art.get('pug-clock');
  let pug: THREE.Object3D;
  if (pugTex) {
    pug = mesh(new THREE.PlaneGeometry(PUG.w, PUG.h), new THREE.MeshStandardMaterial({ map: pugTex, alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide }), 'pug-clock');
  } else {
    pug = new THREE.Group();
    pug.add(box([0.11, 0.15, 0.015], [0, 0.04, 0.02], m.potGrey), box([0.16, 0.015, 0.05], [0, -0.04, 0.025], m.ceramicOrange));
  }
  out.push(['south', onWall(pug, south, south.origin.x - PUG.x, PUG.y, pugTex ? 0.03 : 0)]);
  return out;
}

/** Cream fabric drum pendant on a chrome rod (photos 26, 74; mesh: shade 2.05–2.27 m) */
function pendant(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'pendant';
  const { x, z, bottom, top } = PENDANT;
  const c = ceilingAt(x, z);
  g.add(cylinder(0.04, 0.025, [x, c - 0.0125, z], m.chrome, 24));
  g.add(cylinder(0.005, c - top, [x, (c + top) / 2, z], m.chrome, 8));
  const shade = mesh(new THREE.CylinderGeometry(0.115, 0.17, top - bottom, 40, 1, true), m.shade, 'shade');
  shade.position.set(x, (top + bottom) / 2, z);
  shade.castShadow = false;
  g.add(shade);
  g.add(cylinder(0.03, 0.06, [x, bottom + 0.09, z], m.bulb, 16));
  return g;
}

/** Black two-spot ceiling bar in the arm (photos 96, 97) */
function spotBar(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'spot-bar';
  const { x, z } = SPOTS;
  const c = ceilingAt(x, z);
  g.add(box([0.42, 0.025, 0.05], [x, c - 0.0125, z], m.blackMetal));
  for (const dx of [-0.15, 0.15]) {
    g.add(box([0.015, 0.06, 0.015], [x + dx, c - 0.055, z], m.blackMetal));
    const can = cylinder(0.03, 0.09, [x + dx, c - 0.1, z + 0.02], m.blackMetal, 20);
    can.rotation.x = 0.5;
    g.add(can);
  }
  return g;
}

function lights() {
  const g = new THREE.Group();
  g.name = 'hallway-lights';
  const hemi = new THREE.HemisphereLight('#d9d3d0', '#b88a5c', 0.5);
  hemi.name = 'hallway-hemisphere';
  g.add(hemi);
  const pend = new THREE.PointLight('#ffc68a', 6, 0, 2);
  pend.position.set(PENDANT.x, PENDANT.bottom + 0.08, PENDANT.z);
  pend.castShadow = true;
  pend.shadow.mapSize.set(1024, 1024);
  pend.shadow.bias = -0.0008;
  pend.shadow.normalBias = 0.02;
  pend.shadow.radius = 6;
  pend.shadow.camera.near = 0.05;
  g.add(pend);
  // the shade glows up onto the ceiling
  const up = new THREE.PointLight('#ffd2a0', 1.5, 0, 2);
  up.position.set(PENDANT.x, PENDANT.top + 0.05, PENDANT.z);
  g.add(up);
  const c = ceilingAt(SPOTS.x, SPOTS.z);
  for (const [dx, tz] of [[-0.15, -0.6], [0.15, 1.2]]) {
    const s = new THREE.SpotLight('#ffe6c4', 9, 0, THREE.MathUtils.degToRad(40), 0.6, 2);
    s.position.set(SPOTS.x + dx, c - 0.12, SPOTS.z);
    s.target.position.set(SPOTS.x + dx, 0, tz);
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.015;
    s.shadow.radius = 5;
    g.add(s, s.target);
  }
  return g;
}

function layout(): RoomLayout {
  return {
    note: 'Outline from the LiDAR mesh; doors from RoomPlan.',
    polygon: POLYGON.map(([x, z]) => [x, z]),
    walls: WALLS.map((w) => ({
      a: [w.origin.x, w.origin.z],
      b: [w.origin.x + w.u.x * w.length, w.origin.z + w.u.z * w.length],
      u: [w.u.x, w.u.y, w.u.z],
      length: w.length,
      openings: w.openings.map((o) => ({ kind: 'door', u0: o.u0, u1: o.u1 })),
    })),
    objects: [
      { category: 'storage', center: [(SIDEBOARD.x0 + SIDEBOARD.x1) / 2, SIDEBOARD.top / 2, (SIDEBOARD.z0 + SIDEBOARD.z1) / 2], size: [SIDEBOARD.x1 - SIDEBOARD.x0, SIDEBOARD.top, SIDEBOARD.z1 - SIDEBOARD.z0], rotY: 0 },
      { category: 'storage', center: [(WARDROBE.x0 + WARDROBE.x1) / 2, WARDROBE.top / 2, (WARDROBE.z0 + WARDROBE.z1) / 2], size: [WARDROBE.x1 - WARDROBE.x0, WARDROBE.top, WARDROBE.z1 - WARDROBE.z0], rotY: 0 },
      { category: 'chair', center: [STOOL.x, STOOL.h / 2, STOOL.z], size: [STOOL.w, STOOL.h, STOOL.d], rotY: 0 },
      { category: 'rug', center: [RUNNER.x, 0, RUNNER.z], size: [RUNNER.w, 0.01, RUNNER.d], rotY: 0 },
    ],
  };
}

export async function buildHallway(opts: HallShellOptions = {}): Promise<BuiltRoom> {
  await loadTextures();
  const m = hallMaterials();
  const shell = buildShell(m, opts);
  for (const [name, obj] of wallDecor(m, await loadArt())) shell.walls.find((w) => w.def.name === name)!.group.add(obj);

  const items = new THREE.Group();
  items.name = 'furniture';
  items.add(sideboard(m), wardrobe(m), stool(m), plant(m), pendant(m), spotBar(m));
  const runner = box([RUNNER.w, 0.006, RUNNER.d], [RUNNER.x, 0.003, RUNNER.z], m.runner);
  // the texture's v runs along the runner: rotate UVs so it lies along x
  const uv = runner.geometry.getAttribute('uv') as THREE.BufferAttribute;
  const pos = runner.geometry.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getZ(i) / RUNNER.d + 0.5, pos.getX(i) / RUNNER.w + 0.5);
  runner.castShadow = false;
  const mat = box([MAT.w, 0.008, MAT.d], [MAT.x, 0.004, MAT.z], m.mat);
  mat.castShadow = false;
  const matEdge = box([MAT.w + 0.03, 0.006, MAT.d + 0.03], [MAT.x, 0.003, MAT.z], m.matBorder);
  matEdge.castShadow = false;
  items.add(runner, mat, matEdge);

  const group = new THREE.Group();
  group.name = 'hallway';
  group.add(shell.floor, shell.ceiling, items, ...shell.walls.map((w) => w.group));

  let optimized: ReturnType<typeof batchStatic> | undefined;
  const pad = (i: number) => String(i).padStart(4, '0');
  return {
    layout: layout(),
    group,
    lights: lights(),
    walls: shell.walls,
    ceiling: [shell.ceiling],
    wallTop: CEILING_MAX,
    exposure: 1.0,
    bloom: { strength: 0.18, radius: 0.35, threshold: 3.5 },
    render: {
      toneMapping: THREE.AgXToneMapping,
      shadowType: THREE.PCFShadowMap,
      ao: { radius: 0.4, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 16, intensity: 0.85, halfRes: true },
      envSize: 256,
      envBounces: 2,
      envNeutral: true,
    },
    optimize(opts) {
      optimized ??= batchStatic(group, [...shell.walls.map((w) => w.group), shell.ceiling], { mergeDynamic: !!opts?.static });
      return optimized;
    },
    walkable: (x, z) => {
      const r = 0.18;
      if (![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => insideHall(x + dx, z + dz))) return false;
      return !BLOCKED.some(([x0, x1, z0, z1]) => x > x0 - 0.1 && x < x1 + 0.1 && z > z0 - 0.1 && z < z1 + 0.1);
    },
    camera: { orbit: [4.2, 6.4, 6.2], target: [0, 0.8, 0.3], walk: [-2.0, 1.6, 1.0], walkLook: [2.0, 1.3, 0.8] },
    environment: { center: [-0.5, 1.3, 0.9], intensity: 0.6 },
    async loadReference() {
      return new THREE.Group();
    },
    // no photo-coloured scan GLB has been made for the hallway yet
    referenceAvailable: false,
    referenceKind: 'scan',
    photos: scan.photos.map((p, i) => ({ url: `/hallway/photos/${pad(i)}.jpg`, position: p.position, forward: p.forward, up: p.up, fovY: p.fovY, aspect: p.aspect })),
  };
}

export const hallway: RoomModule = { id: 'hallway', label: 'Hallway · Nov 29', build: () => buildHallway() };
