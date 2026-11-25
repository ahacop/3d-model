import * as THREE from 'three';
import { box, boxSpan, boxUV, cushion, cylinder, lathe, mesh, pillow, sphere, tube, type V3 } from '../../packages/room-runtime/helpers';
import type { Mats } from './materials';
import { ceilingAt, onWall, WALLS } from './shell';
import { dogPrint, harePrint, mountainPoster } from './textures';

/**
 * Furniture positions are from the photo-colored LiDAR top view and mesh slices
 * (sofa, rug, pouf, table, console, shelving, lamps); shapes and colors from the photos.
 */

const group = (name: string, ...children: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
};

/** Rounded block spanning min..max */
function soft(min: V3, max: V3, r: number, m: THREE.Material) {
  return cushion([max[0] - min[0], max[1] - min[1], max[2] - min[2]], [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], r, m);
}

// --- sectional sofa (photos 6, 26, 28, 44, 72, 150) ----------------------------------------
// L-shape in the south-east corner: east leg x 2.12–3.22, z 0.55–3.45; south leg x 0.78–3.22, z 2.50–3.45.
function sofa(m: Mats) {
  const g = group('sectional-sofa');
  const SEAT = 0.46, PLINTH = 0.34, BACK_TOP = 0.78, LEG = 0.1;
  const E = { x0: 2.12, x1: 3.2, z0: 0.55 }, S = { x0: 0.78, z0: 2.5, z1: 3.43 };
  const backT = 0.22;
  // plinths (upholstered base)
  g.add(soft([E.x0, LEG, E.z0], [E.x1, PLINTH, S.z1], 0.03, m.sofaDark));
  g.add(soft([S.x0, LEG, S.z0], [E.x0 + 0.05, PLINTH, S.z1], 0.03, m.sofaDark));
  // short metal legs
  for (const [x, z] of [[E.x0 + 0.06, E.z0 + 0.06], [E.x1 - 0.06, E.z0 + 0.06], [S.x0 + 0.06, S.z0 + 0.06], [S.x0 + 0.06, S.z1 - 0.06], [E.x0 + 0.06, S.z0 + 0.06], [E.x1 - 0.06, S.z1 - 0.06]]) {
    g.add(cylinder(0.012, LEG + 0.01, [x, LEG / 2, z], m.brushedSteel, 10));
  }
  // backs along the east and south walls
  g.add(soft([E.x1 - backT, PLINTH - 0.02, E.z0], [E.x1, BACK_TOP, S.z1], 0.06, m.sofa));
  g.add(soft([S.x0, PLINTH - 0.02, S.z1 - backT], [E.x1 - backT + 0.02, BACK_TOP, S.z1], 0.06, m.sofa));
  // arms: north end of the east leg, west end of the south leg
  g.add(soft([E.x0, PLINTH - 0.02, E.z0], [E.x1 - backT + 0.02, 0.63, E.z0 + 0.17], 0.04, m.sofa));
  g.add(soft([S.x0, PLINTH - 0.02, S.z0], [S.x0 + 0.17, 0.63, S.z1 - backT + 0.02], 0.04, m.sofa));
  // seat cushions
  const seat = (x0: number, x1: number, z0: number, z1: number) => g.add(soft([x0 + 0.005, PLINTH - 0.01, z0 + 0.005], [x1 - 0.005, SEAT, z1 - 0.005], 0.05, m.sofa));
  const ex1 = E.x1 - backT;
  seat(E.x0, ex1, E.z0 + 0.17, 1.45);
  seat(E.x0, ex1, 1.45, 2.5);
  seat(E.x0, ex1, 2.5, S.z1 - backT);
  seat(S.x0 + 0.17, 1.45, S.z0, S.z1 - backT);
  seat(1.45, E.x0, S.z0, S.z1 - backT);
  // tilted back cushions + headrests clipped on top of the frame (photos 6, 44, 54)
  const backCushion = (c: V3, size: V3, rotY: number) => {
    const b = cushion(size, [0, 0, 0], 0.07, m.sofa);
    b.position.set(...c);
    b.rotation.set(0, rotY, 0);
    b.rotateX(-0.12);
    g.add(b);
  };
  for (const z of [1.0, 1.95, 2.85]) backCushion([ex1 - 0.08, 0.6, z], [0.9, 0.36, 0.16], -Math.PI / 2);
  for (const x of [1.13, 2.0]) backCushion([x, 0.6, S.z1 - backT - 0.08], [0.82, 0.36, 0.16], Math.PI);
  const headrest = (c: V3, len: number, alongZ: boolean) => {
    const h = cushion(alongZ ? [0.14, 0.13, len] : [len, 0.13, 0.14], c, 0.05, m.sofaDark);
    g.add(h);
  };
  headrest([E.x1 - 0.11, BACK_TOP + 0.07, 1.1], 0.55, true);
  headrest([E.x1 - 0.11, BACK_TOP + 0.07, 2.3], 0.55, true);
  headrest([1.5, BACK_TOP + 0.07, S.z1 - 0.11], 0.55, false);
  // sage quilt over the east seats (photos 44, 150)
  g.add(soft([E.x0 - 0.02, SEAT - 0.005, 0.95], [ex1 - 0.15, SEAT + 0.02, 2.25], 0.008, m.throwSage));
  // pillows in the corner and along the south leg (photos 38, 44, 72)
  const pil = (size: V3, pos: V3, ry: number, rx: number, mat: THREE.Material) => {
    const p = pillow(size, mat);
    p.position.set(...pos);
    p.rotation.set(rx, ry, 0, 'YXZ');
    g.add(p);
  };
  pil([0.45, 0.45, 0.16], [2.75, 0.66, 3.0], Math.PI * 0.75, -0.35, m.pillowWhite);
  pil([0.45, 0.45, 0.16], [2.62, 0.64, 2.68], -Math.PI / 2 - 0.2, -0.3, m.pillowRose);
  pil([0.4, 0.4, 0.15], [2.45, 0.62, 3.08], Math.PI + 0.3, -0.3, m.pillowMustard);
  pil([0.42, 0.42, 0.15], [2.75, 0.63, 2.2], -Math.PI / 2 + 0.1, -0.35, m.pillowPeach);
  pil([0.4, 0.4, 0.14], [1.05, 0.62, 3.05], Math.PI - 0.2, -0.35, m.pillowPeach);
  return g;
}

// --- rug, pouf, coffee table, side table ------------------------------------------------------
function rug(m: Mats) {
  const r = mesh(new THREE.PlaneGeometry(2.5, 3.5), m.rug, 'striped-rug');
  r.rotation.x = -Math.PI / 2;
  r.position.set(1.31, 0.004, 1.09);
  r.castShadow = false;
  return group('rug', r);
}

/** Rounded-triangle leather pouf (photos 70, 74, 76) */
function pouf(m: Mats) {
  const shape = new THREE.Shape();
  const R = 0.3, k = 0.62;
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = R * (1 + 0.13 * Math.cos(3 * a)) * (1 - 0.04 * Math.cos(6 * a));
    const p = new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 1.05);
    if (i === 0) shape.moveTo(p.x, p.y); else shape.lineTo(p.x, p.y);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 8, curveSegments: 64 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.08, 0);
  // slump the top: soft center
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0.25) pos.setY(i, y - 0.03 * (1 - Math.min(1, Math.hypot(pos.getX(i), pos.getZ(i)) / (R * k * 1.6))));
  }
  g.computeVertexNormals();
  boxUV(g);
  const p = mesh(g, m.pouf, 'pouf');
  p.position.set(1.42, 0, 1.3);
  p.rotation.y = 0.5;
  return p;
}

/** Round sintered-stone coffee table on a fluted pedestal, tray with candles (photos 38, 42, 74, 80) */
function coffeeTable(m: Mats) {
  const g = group('coffee-table');
  const H = 0.42;
  g.add(cylinder(0.36, 0.022, [0, H - 0.011, 0], m.marble, 64));
  const flutes = 28;
  const pts: [number, number][] = [[0, 0], [0.19, 0], [0.19, 0.02], [0.16, 0.03], [0.16, H - 0.03], [0.12, H - 0.022], [0, H - 0.022]];
  g.add(lathe(pts, m.flutedGrey, flutes));
  for (let i = 0; i < flutes; i++) {
    const a = (i / flutes) * Math.PI * 2;
    g.add(cylinder(0.012, H - 0.07, [Math.cos(a) * 0.162, H / 2, Math.sin(a) * 0.162], m.flutedGrey, 6));
  }
  g.add(cylinder(0.15, 0.02, [0.05, H + 0.01, -0.03], m.teak, 40));
  g.add(cylinder(0.045, 0.08, [0.02, H + 0.06, -0.06], m.candle, 20));
  g.add(cylinder(0.05, 0.1, [0.1, H + 0.07, 0.02], new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: 0.1, transparent: true, opacity: 0.6 }), 20));
  g.add(cylinder(0.035, 0.04, [-0.17, H + 0.02, 0.12], m.ceramicWhite, 20));
  g.position.set(1.36, 0, 1.96);
  return g;
}

/** Two-tier white side table with splayed oak legs and a basket (photos 120, 123, 126, 150) */
function sideTable(m: Mats) {
  const g = group('side-table');
  g.add(cylinder(0.24, 0.025, [0, 0.49, 0], m.whiteLaminate, 48));
  g.add(cylinder(0.2, 0.018, [0, 0.2, 0], m.whiteLaminate, 48));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    g.add(tube([[Math.cos(a) * 0.23, 0, Math.sin(a) * 0.23], [Math.cos(a) * 0.15, 0.48, Math.sin(a) * 0.15]], 0.016, m.oak, 2));
  }
  g.add(cylinder(0.15, 0.12, [0, 0.27, 0], m.rattan, 24));
  g.add(box([0.17, 0.02, 0.05], [0.03, 0.512, 0.04], m.remoteBlack));
  g.add(box([0.12, 0.015, 0.04], [-0.08, 0.51, -0.05], m.whiteLaminate));
  g.position.set(2.5, 0, 0.42);
  return g;
}

/** Sage metal tray table with rattan insert and vases (photos 20, 105, 141, 165) */
function trayTable(m: Mats) {
  const g = group('tray-table');
  const H = 0.52;
  g.add(lathe([[0, 0], [0.2, 0], [0.205, 0.045], [0.195, 0.045], [0.19, 0.008], [0, 0.008]], m.sageMetal, 48).translateY(H - 0.008));
  g.add(cylinder(0.188, 0.006, [0, H + 0.002, 0], m.rattan, 40));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    g.add(tube([[Math.cos(a) * 0.19, H, Math.sin(a) * 0.19], [Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22]], 0.007, m.sageMetal, 2));
  }
  g.add(tube([[0.14, 0.18, 0], [-0.07, 0.18, 0.12], [-0.07, 0.18, -0.12], [0.14, 0.18, 0]], 0.005, m.sageMetal, 12));
  g.add(lathe([[0, 0], [0.04, 0], [0.055, 0.05], [0.04, 0.11], [0.012, 0.13], [0, 0.13]], m.ceramicWhite, 20).translateX(-0.05).translateY(H + 0.005));
  g.add(lathe([[0, 0], [0.035, 0], [0.045, 0.04], [0.03, 0.09], [0.01, 0.1], [0, 0.1]], m.ceramicGrey, 20).translateX(0.06).translateZ(0.05).translateY(H + 0.005));
  g.add(lathe([[0, 0], [0.03, 0], [0.04, 0.06], [0.01, 0.17], [0, 0.17]], m.ceramicBlack, 20).translateZ(-0.07).translateY(H + 0.005));
  g.position.set(-0.76, 0, -0.12);
  return g;
}

// --- TV wall ------------------------------------------------------------------------------------
/** Teak media console on tapered legs, x −0.52…−0.12, z 0.60…2.12 (photos 22, 99, 138) */
function mediaConsole(m: Mats) {
  const g = group('media-console');
  const x0 = -0.52, x1 = -0.12, z0 = 0.6, z1 = 2.12, y0 = 0.14, y1 = 0.44;
  g.add(boxSpan([x0, y0, z0], [x1, y1, z1], m.teak));
  // drawer/door reveals on the front (+x)
  const fronts = 3, w = (z1 - z0) / fronts;
  for (let i = 0; i < fronts; i++) {
    const za = z0 + i * w + 0.008, zb = z0 + (i + 1) * w - 0.008;
    g.add(boxSpan([x1, y0 + 0.02, za], [x1 + 0.006, y1 - 0.02, zb], m.teak));
    g.add(box([0.012, 0.012, 0.12], [x1 + 0.012, y1 - 0.06, (za + zb) / 2], m.blackMetal));
  }
  for (const [x, z] of [[x0 + 0.05, z0 + 0.06], [x1 - 0.05, z0 + 0.06], [x0 + 0.05, z1 - 0.06], [x1 - 0.05, z1 - 0.06]]) {
    g.add(tube([[x, y0, z], [x + (x < -0.3 ? -0.02 : 0.02), 0, z + (z < 1 ? -0.02 : 0.02)]], 0.016, m.teak, 2));
  }
  // set-top box and a small speaker on top
  g.add(box([0.22, 0.05, 0.3], [-0.3, y1 + 0.025, 2.0], m.blackShelf));
  g.add(cylinder(0.06, 0.04, [-0.3, y1 + 0.02, 0.75], m.rattan, 20));
  return g;
}

/** 60-inch television on a center pedestal, angled slightly toward the sofa (photos 0, 22, 96) */
function television(m: Mats) {
  const g = group('television');
  const W = 1.33, H = 0.77, y = 0.53;
  g.add(box([0.035, H, W], [0, y + H / 2, 0], m.tvBody));
  const s = mesh(new THREE.PlaneGeometry(W - 0.02, H - 0.02), m.screen, 'screen');
  s.rotation.y = Math.PI / 2;
  s.position.set(0.019, y + H / 2, 0);
  s.castShadow = false;
  g.add(s);
  g.add(box([0.05, 0.08, 0.1], [-0.01, y - 0.04, 0], m.tvBody));
  g.add(box([0.25, 0.012, 0.4], [-0.01, 0.446, 0], m.tvBody));
  g.position.set(-0.3, 0, 1.43);
  g.rotation.y = -0.08;
  return g;
}

/**
 * Wall-mounted oak shelving on wall strips with black wire brackets, a hanging cabinet,
 * and a low cabinet on legs below (photos 90, 92, 138, 141, 144, 168, 171, 186).
 */
function shelving(m: Mats) {
  const g = group('wall-shelving');
  const X = -1.06, D = 0.3;
  const strips = [0.18, 1.01, 1.84];
  for (const z of strips) g.add(boxSpan([X, 0.22, z - 0.015], [X + 0.035, 1.98, z + 0.015], m.oak));
  const shelf = (za: number, zb: number, y: number, d = D) => {
    g.add(boxSpan([X + 0.035, y, za], [X + 0.035 + d, y + 0.018, zb], m.oak));
    for (const z of [za + 0.03, zb - 0.03]) g.add(tube([[X + 0.035 + d - 0.01, y, z], [X + 0.035, y + 0.32, z]], 0.0025, m.blackMetal, 2));
  };
  shelf(0.195, 0.995, 1.3);
  shelf(0.195, 0.995, 1.66);
  shelf(1.025, 1.825, 1.42);
  shelf(1.025, 1.825, 1.76);
  shelf(0.195, 0.995, 0.98, 0.22);
  // hanging cabinet with a drop-front (photo 141, 144)
  g.add(boxSpan([X + 0.035, 0.92, 1.03], [X + 0.37, 1.24, 1.82], m.oak));
  g.add(boxSpan([X + 0.37, 0.94, 1.04], [X + 0.375, 1.22, 1.81], m.birch));
  // low cabinet on legs under the shelves (photo 102, 144, 147)
  const lx0 = X + 0.02, lx1 = X + 0.42;
  g.add(boxSpan([lx0, 0.18, 0.2], [lx1, 0.56, 1.0], m.oak));
  g.add(boxSpan([lx1, 0.2, 0.21], [lx1 + 0.006, 0.36, 0.99], m.birch));
  g.add(boxSpan([lx1, 0.38, 0.21], [lx1 + 0.006, 0.54, 0.99], m.birch));
  for (const z of [0.24, 0.96]) for (const x of [lx0 + 0.04, lx1 - 0.04]) g.add(cylinder(0.014, 0.18, [x, 0.09, z], m.oak, 10));
  g.add(box([0.25, 0.25, 0.25], [X + 0.25, 0.685, 0.4], m.blackShelf)); // subwoofer-like black box
  // props: pug figurines, vases, a plant, the hare print, a red gift box, a storage tub
  const pug = (x: number, y: number, z: number, s = 1) => {
    const p = group('pug');
    p.add(sphere(0.06 * s, [0, 0.06 * s, 0], m.ceramicWhite, [1, 0.9, 1.2]));
    p.add(sphere(0.045 * s, [0, 0.13 * s, 0.05 * s], m.ceramicWhite));
    p.add(sphere(0.022 * s, [0, 0.12 * s, 0.09 * s], m.ceramicBlack));
    p.position.set(x, y, z);
    p.rotation.y = Math.PI / 2;
    return p;
  };
  g.add(pug(X + 0.18, 1.778, 1.25), pug(X + 0.2, 1.778, 1.5, 0.8));
  g.add(lathe([[0, 0], [0.05, 0], [0.07, 0.08], [0.05, 0.18], [0.02, 0.22], [0, 0.22]], m.ceramicBlack, 20).translateX(X + 0.16).translateY(1.778).translateZ(1.65));
  g.add(lathe([[0, 0], [0.045, 0], [0.06, 0.06], [0.03, 0.13], [0, 0.14]], m.ceramicGrey, 20).translateX(X + 0.16).translateY(1.678).translateZ(0.45));
  const plantPot = cylinder(0.06, 0.09, [X + 0.18, 1.363, 0.8], m.rattan, 16);
  const plant = mesh(new THREE.IcosahedronGeometry(0.09, 1), m.plantGreen);
  plant.position.set(X + 0.18, 1.48, 0.8);
  g.add(plantPot, plant);
  const hare = mesh(new THREE.PlaneGeometry(0.24, 0.29), m.paper(harePrint()), 'hare-print');
  hare.position.set(X + 0.06, 1.85, 0.55);
  hare.rotation.set(0, Math.PI / 2, 0);
  hare.rotateX(-0.08);
  g.add(hare, boxSpan([X + 0.045, 1.678, 0.4], [X + 0.06, 1.98, 0.7], m.oak));
  g.add(box([0.12, 0.07, 0.16], [X + 0.2, 1.453, 1.3], new THREE.MeshStandardMaterial({ color: '#c4202c', roughness: 0.5 })));
  g.add(box([0.26, 0.2, 0.3], [X + 0.2, 1.08, 0.55], m.storageBox));
  return g;
}

// --- lamps ---------------------------------------------------------------------------------------
/** Black perforated drum pendant with a gold interior (photos 2, 4) */
function drumPendant(m: Mats) {
  const g = group('drum-pendant');
  const r = 0.225, h = 0.3, bottom = 1.68;
  const drum = mesh(new THREE.CylinderGeometry(r, r, h, 64, 1, true), m.perforated);
  drum.castShadow = false; // the bulb sits inside it
  drum.position.y = bottom + h / 2;
  const inner = mesh(new THREE.CylinderGeometry(r - 0.004, r - 0.004, h, 64, 1, true), m.pendantInner);
  inner.position.y = bottom + h / 2;
  inner.material = m.pendantInner;
  inner.castShadow = false;
  g.add(drum, inner, sphere(0.05, [0, bottom + 0.12, 0], m.bulb));
  const top = ceilingAt(0.9);
  g.add(tube([[0, bottom + h, 0], [0, top, 0]], 0.003, m.blackMetal, 2));
  g.add(cylinder(0.05, 0.02, [0, top - 0.01, 0], m.blackMetal));
  g.position.set(1.02, 0, 0.9);
  (g.children[2] as THREE.Mesh).castShadow = false;
  return g;
}

/** Brass arc floor lamp behind the sofa corner, linen drum shade over the seat (photos 8, 34, 58, 64, 66) */
function arcLamp(m: Mats) {
  const g = group('arc-lamp');
  const base: V3 = [3.03, 0, 3.37], shade: V3 = [1.97, 1.87, 2.58];
  g.add(cylinder(0.15, 0.04, [base[0], 0.02, base[2]], m.ceramicBlack, 40));
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(base[0], 0.04, base[2]),
    new THREE.Vector3(base[0], 2.0, base[2]),
    new THREE.Vector3(base[0] - 0.25, 2.45, base[2] - 0.2),
    new THREE.Vector3(shade[0], 2.12, shade[2]),
  );
  g.add(mesh(new THREE.TubeGeometry(curve, 64, 0.011, 10), m.brass, 'arc'));
  g.add(tube([[shade[0], 2.12, shade[2]], [shade[0], shade[1] + 0.12, shade[2]]], 0.006, m.brass, 2));
  const s = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.28, 64, 1, true), m.linenShade, 'shade');
  s.position.set(...shade);
  s.castShadow = false;
  g.add(s, sphere(0.04, [shade[0], shade[1] + 0.02, shade[2]], m.bulb));
  return g;
}

/** Brass floor lamp with three glass globes on short arms (photos 120, 123, 126, 129) */
function globeLamp(m: Mats) {
  const g = group('globe-lamp');
  g.add(cylinder(0.12, 0.02, [0, 0.01, 0], m.brass, 40));
  g.add(cylinder(0.009, 1.55, [0, 0.79, 0], m.brass, 10));
  const globes: [number, number, number, THREE.Material][] = [[1.62, 0.085, 0.3, m.globeWhite], [1.47, 0.075, 2.4, m.globeAmber], [1.32, 0.08, 4.4, m.globeSmoke]];
  for (const [y, r, a, mat] of globes) {
    const dx = Math.cos(a) * 0.1, dz = Math.sin(a) * 0.1;
    g.add(tube([[0, y - 0.05, 0], [dx, y - 0.02, dz]], 0.005, m.brass, 2));
    g.add(sphere(r, [dx * (1 + r * 8), y + r * 0.2, dz * (1 + r * 8)], mat));
  }
  g.position.set(2.98, 0, -0.18);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.position.y > 0.9) (o as THREE.Mesh).castShadow = false; });
  return g;
}

// --- wall decor ----------------------------------------------------------------------------------
function framed(w: number, h: number, art: THREE.Texture, frameMat: THREE.Material, m: Mats) {
  const g = group('frame');
  const t = 0.02;
  g.add(box([w, t, 0.025], [0, h / 2 - t / 2, 0.0125], frameMat), box([w, t, 0.025], [0, -h / 2 + t / 2, 0.0125], frameMat));
  g.add(box([t, h, 0.025], [w / 2 - t / 2, 0, 0.0125], frameMat), box([t, h, 0.025], [-w / 2 + t / 2, 0, 0.0125], frameMat));
  const p = mesh(new THREE.PlaneGeometry(w - 2 * t, h - 2 * t), m.paper(art));
  p.position.z = 0.012;
  p.castShadow = false;
  g.add(p);
  return g;
}

function wallDecor(m: Mats) {
  const out: [number, THREE.Object3D][] = [];
  const [, east, south, west] = WALLS;
  // travel poster over the radiator, east wall (u = z + 1.45)
  out.push([1, onWall(framed(0.5, 0.7, mountainPoster(), m.blackMetal, m), east, -0.95 + 1.45, 1.42, 0.005)]);
  // dog print by the kitchen opening, west wall (u = 3.55 − z)
  out.push([3, onWall(framed(0.38, 0.5, dogPrint(), m.gilt, m), west, 3.55 + 0.2, 1.55, 0.005)]);
  // round mirror cluster over the south leg (mesh: x 0.84–1.39, y 1.5–1.85)
  const mirrors = group('mirror-cluster');
  for (const [x, y, r] of [[1.13, 1.68, 0.15], [0.9, 1.54, 0.11], [1.36, 1.8, 0.1], [0.95, 1.83, 0.075], [1.35, 1.55, 0.085]]) {
    const rim = mesh(new THREE.TorusGeometry(r, 0.008, 8, 48), m.brass);
    rim.position.set(3.24 - x, y, 0.01);
    const glass = mesh(new THREE.CircleGeometry(r, 48), m.mirror);
    glass.position.set(3.24 - x, y, 0.006);
    mirrors.add(rim, glass);
  }
  out.push([2, onWall(mirrors, south, 0, 0, 0)]);
  return out;
}

// --- dining and kitchen --------------------------------------------------------------------------
function chair(m: Mats) {
  const g = group('bentwood-chair');
  const S = 0.42, H = 0.45;
  g.add(cushion([S, 0.03, S], [0, H, 0], 0.01, m.chairBlack));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(tube([[x * 0.17, H, z * 0.17], [x * 0.2, 0, z * 0.21]], 0.013, m.chairBlack, 2));
  g.add(tube([[-0.17, H, -0.18], [-0.18, 0.82, -0.2]], 0.012, m.chairBlack, 2), tube([[0.17, H, -0.18], [0.18, 0.82, -0.2]], 0.012, m.chairBlack, 2));
  const back = mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24, Math.PI * 0.9), m.chairBlack);
  back.position.set(0, 0.78, -0.13);
  back.rotation.set(Math.PI / 2, 0, Math.PI * 0.05);
  back.scale.set(1, 0.45, 1);
  g.add(back);
  return g;
}

function dining(m: Mats) {
  const g = group('dining');
  // shag rug under the table
  g.add(boxSpan([-2.6, 0, -2.85], [-0.62, 0.012, -1.25], m.shag));
  // oak table on black legs, 1.30 × 0.80 (photos 18, 20, 159)
  const T = group('dining-table');
  T.add(boxSpan([-0.65, 0.72, -0.4], [0.65, 0.75, 0.4], m.oak));
  for (const [x, z] of [[-0.55, -0.32], [0.55, -0.32], [-0.55, 0.32], [0.55, 0.32]]) T.add(tube([[x, 0.72, z], [x * 1.06, 0, z * 1.1]], 0.02, m.chairBlack, 2));
  T.add(cylinder(0.16, 0.012, [0.25, 0.756, 0], m.ceramicGrey, 32));
  T.add(lathe([[0, 0], [0.03, 0], [0.04, 0.12], [0.012, 0.2], [0, 0.2]], m.ceramicBlack, 16).translateX(0.28).translateY(0.762));
  T.position.set(-1.61, 0, -2.05);
  g.add(T);
  const c1 = chair(m); c1.position.set(-1.8, 0, -2.62); g.add(c1);
  const c2 = chair(m); c2.position.set(-2.4, 0, -2.02); c2.rotation.y = -Math.PI / 2; g.add(c2);
  const stool = group('stool');
  stool.add(cylinder(0.16, 0.03, [0, 0.45, 0], m.birch, 32));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; stool.add(tube([[Math.cos(a) * 0.11, 0.44, Math.sin(a) * 0.11], [Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17]], 0.014, m.birch, 2)); }
  stool.add(box([0.2, 0.06, 0.15], [0, 0.51, 0], m.pillowMustard));
  stool.position.set(-1.45, 0, -1.55);
  g.add(stool);
  // mustard-oak sideboard on the north wall, cork board, lamp and dried grass (photos 18, 20)
  g.add(boxSpan([-2.95, 0.16, -3.56], [-1.75, 0.78, -3.16], m.mustardOak));
  g.add(boxSpan([-2.95, 0.18, -3.16], [-2.36, 0.76, -3.155], m.mustardOak), boxSpan([-2.34, 0.18, -3.16], [-1.75, 0.76, -3.155], m.mustardOak));
  for (const x of [-2.9, -1.8]) for (const z of [-3.5, -3.22]) g.add(cylinder(0.015, 0.16, [x, 0.08, z], m.oak, 8));
  const cork = cylinder(0.19, 0.02, [-2.35, 1.45, -3.56], m.cork, 48);
  cork.rotation.x = Math.PI / 2;
  g.add(cork);
  g.add(lathe([[0, 0], [0.06, 0], [0.07, 0.1], [0.02, 0.2], [0, 0.2]], m.ceramicWhite, 20).translateX(-2.75).translateY(0.78).translateZ(-3.37));
  const lampShade = mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.14, 32, 1, true), m.linenShade);
  lampShade.position.set(-2.75, 1.03, -3.37);
  g.add(lampShade);
  g.add(cylinder(0.08, 0.2, [-1.95, 0.88, -3.37], m.terracotta, 20));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.add(tube([[-1.95, 0.95, -3.37], [-1.95 + Math.cos(a) * 0.25, 1.65 + (i % 3) * 0.1, -3.37 + Math.sin(a) * 0.18]], 0.006, m.driedGrass, 2));
  }
  // black dome pendant over the table
  const dome = lathe([[0.005, 0.2], [0.03, 0.2], [0.05, 0.16], [0.12, 0.08], [0.17, 0.0]], m.domeBlack, 40);
  dome.position.set(-1.61, 1.5, -2.05);
  g.add(dome, sphere(0.04, [-1.61, 1.53, -2.05], m.bulb));
  g.add(tube([[-1.61, 1.7, -2.05], [-1.61, ceilingAt(-2.05), -2.05]], 0.003, m.blackMetal, 2));
  return g;
}

function kitchen(m: Mats) {
  const g = group('kitchen');
  const X = -3.18;
  // counter run with mint fronts (photo 105), storage object (−2.92, −0.20) in the scan
  g.add(boxSpan([X, 0.1, -0.55], [X + 0.6, 0.88, 0.44], m.mintCabinet));
  g.add(boxSpan([X, 0.88, -0.57], [X + 0.63, 0.92, 0.44], m.counter));
  g.add(boxSpan([X, 0, -0.55], [X + 0.55, 0.1, 0.44], m.blackShelf));
  g.add(boxSpan([X, 1.45, -0.55], [X + 0.35, 2.15, 0.44], m.whiteCabinet));
  g.add(boxSpan([X + 0.2, 0.92, -0.1], [X + 0.48, 1.3, 0.12], m.blackShelf));
  // black cube shelf (scan object −3.03, −0.97: 0.84 × 0.99 × 0.37)
  const sh = group('cube-shelf');
  const sx0 = X, sx1 = X + 0.38, z0 = -1.4, z1 = -0.56, h = 0.99;
  sh.add(boxSpan([sx0, 0, z0], [sx1, 0.03, z1], m.blackShelf), boxSpan([sx0, h - 0.03, z0], [sx1, h, z1], m.blackShelf), boxSpan([sx0, 0.48, z0], [sx1, 0.51, z1], m.blackShelf));
  sh.add(boxSpan([sx0, 0, z0], [sx1, h, z0 + 0.03], m.blackShelf), boxSpan([sx0, 0, z1 - 0.03], [sx1, h, z1], m.blackShelf), boxSpan([sx0, 0, (z0 + z1) / 2 - 0.015], [sx1, h, (z0 + z1) / 2 + 0.015], m.blackShelf));
  sh.add(boxSpan([sx0, 0, z0], [sx0 + 0.02, h, z1], m.blackShelf));
  sh.add(box([0.3, 0.28, 0.34], [X + 0.2, 0.18, -1.2], m.rattan), box([0.3, 0.25, 0.34], [X + 0.2, 0.65, -0.8], m.storageBox));
  g.add(sh);
  return g;
}

export function buildFurniture(m: Mats) {
  const items = group('furniture', sofa(m), rug(m), pouf(m), coffeeTable(m), sideTable(m), trayTable(m), mediaConsole(m), television(m), shelving(m), drumPendant(m), arcLamp(m), globeLamp(m), dining(m), kitchen(m));
  return { items, wallDecor: wallDecor(m) };
}

