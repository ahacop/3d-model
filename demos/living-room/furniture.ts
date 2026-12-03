import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, boxSpan, boxUV, cushion, cylinder, lathe, mesh, pillow, place, sphere, tube, type V3 } from '../../packages/room-runtime/helpers';
import type { Mats } from './materials';
import { ceilingAt, DINING_N_Z, EAST_X, FACADE_Z, KITCHEN_W_X, onWall, WALLS } from './shell';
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

/**
 * Cloth draped over a seat: lies on the seat from the back (local +x = depth) to the front edge
 * (local x = 0), then falls down the front to y = drop. Local z runs along the seat, centred.
 * Low-frequency folds; place the result with the front edge where it belongs.
 */
function drape(len: number, depth: number, seatY: number, drop: number, mat: THREE.Material, seed = 1) {
  const fall = seatY - drop, R = 0.035;
  const total = depth + Math.PI * R / 2 + fall;
  const nu = 48, nv = 40;
  const geo = new THREE.PlaneGeometry(total, len, nu, nv);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const s = depth - (pos.getX(i) + total / 2); // s = 0 at the back, increasing toward the front and down
    const z = pos.getY(i);
    const fold = 0.012 * Math.sin(z * 9 + seed) * Math.sin(s * 5 + seed * 2) + 0.006 * Math.sin(z * 23 + s * 7);
    let x: number, y: number;
    const back = depth - s; // distance from the front edge along the top
    if (back >= 0) { x = back; y = seatY + 0.008 + Math.max(0, fold); }
    else if (-back < Math.PI * R / 2) { const a = -back / R; x = -(R + 0.008) * Math.sin(a); y = seatY - R + (R + 0.008) * Math.cos(a); }
    else { const d = -back - Math.PI * R / 2; x = -R - 0.008 - Math.abs(fold) * 0.6 * Math.min(1, d / 0.1); y = seatY - R - d; }
    pos.setXYZ(i, x, y, z + 0.01 * Math.sin(s * 6 + seed));
  }
  geo.computeVertexNormals();
  const out = mesh(geo, mat);
  out.castShadow = true;
  return out;
}

// --- BoConcept Osaka corner sofa (photos 6, 26, 28, 40, 44, 48, 72, 150) ------------------------

interface PuffyOpts {
  /** top crown, m (zero at the edges, so the seams stay crisp) */
  crown?: number;
  /** outward belly of the four sides, m */
  bulge?: number;
  /** blind tufts on the top face, local [x, z] */
  tufts?: [number, number][];
  tuftDepth?: number;
}

/**
 * Upholstered block: a box subdivided ~ every 2 cm, edges rounded to r, the top crowned and the
 * sides bellied like a filled cover, with optional blind-tuft dimples. Centred on the origin.
 */
function puffyGeometry(size: V3, r: number, o: PuffyOpts = {}) {
  const [w, h, d] = size;
  const seg = (l: number) => Math.max(4, Math.ceil(l / 0.02));
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  const pos = g.getAttribute('position');
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  const { crown = 0, bulge = 0, tufts = [], tuftDepth = 0.014 } = o;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    q.set(THREE.MathUtils.clamp(p.x, -hx, hx), THREE.MathUtils.clamp(p.y, -hy, hy), THREE.MathUtils.clamp(p.z, -hz, hz));
    const dv = p.clone().sub(q);
    if (dv.lengthSq() > 1e-12) p.copy(q).addScaledVector(dv.normalize(), r);
    const ax = p.x / (w / 2), ay = p.y / (h / 2), az = p.z / (d / 2);
    const fx = 1 - ax * ax, fy = 1 - ay * ay, fz = 1 - az * az;
    let y = p.y + crown * fx * fz * Math.max(0, ay);
    for (const [tx, tz] of tufts) {
      const k = Math.exp(-((p.x - tx) ** 2 + (p.z - tz) ** 2) / (2 * 0.016 ** 2));
      y -= tuftDepth * k * Math.max(0, ay);
    }
    pos.setXYZ(i, p.x + bulge * ax * fy * fz, y, p.z + bulge * az * fy * fx);
  }
  g.computeVertexNormals();
  boxUV(g);
  return g;
}

function puffy(min: V3, max: V3, r: number, m: THREE.Material, o?: PuffyOpts) {
  const size: V3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const c: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  return place(mesh(puffyGeometry(size, r, o), m), c);
}

/** Welt cord round a rectangle of half-size a × b in the local xy plane at z, corners rounded to rc. */
function welt(a: number, b: number, z: number, rc: number, m: THREE.Material) {
  const pts: THREE.Vector3[] = [];
  for (const [cx, cy, a0] of [[a - rc, b - rc, 0], [-a + rc, b - rc, Math.PI / 2], [-a + rc, -b + rc, Math.PI], [a - rc, -b + rc, Math.PI * 1.5]]) {
    for (let k = 0; k <= 6; k++) {
      const t = a0 + (k / 6) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.cos(t) * rc, cy + Math.sin(t) * rc, z));
    }
  }
  const out = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 160, 0.0045, 6, true), m);
  out.castShadow = false;
  return out;
}

// Measured from the LiDAR mesh: seat top 0.44, arm top 0.67, east back cushions to 0.93 with the
// headrests, chaise back to 0.78. East section x 2.10–2.98, z 0.58–3.47 with a thin track arm at
// its north end; south section is a resting unit (chaise) x 0.78–2.10, z 2.48–3.47, open west end,
// tufted seat, its back stops at x 1.15. Construction from the photos: chrome legs under a slim
// upholstered base rail, a thick box seat cushion that overhangs the rail by a couple of
// centimetres (the dark shadow line in photos 28 and 150), blind-tufted seat tops, welted box
// back cushions leaning on a lower back frame, and bolster headrests on black brackets.
function sofa(m: Mats) {
  const g = group('sectional-sofa');
  // Osaka model (pCon catalogue): 15 cm legs, a 14 cm base platform, 17 cm seat cushions to 0.45;
  // this one sits a centimetre lower (seat 0.44 in the scan)
  const LEG = 0.14, RAIL = 0.28, SEAT = 0.44, INSET = 0.025;
  const E = { x0: 2.1, x1: 2.98, z0: 0.58 }, S = { x0: 0.78, z0: 2.48, z1: 3.47 };
  const BACK_E = 2.8, BACK_S = 3.29; // inner face of the back frames (east: catalogue depth 87.5, clear of the pilaster at x 3.065)
  const ARM = E.z0 + 0.15;
  // base platforms: one per section, the full depth under the frames, in the sofa fabric; the seat
  // cushions overhang them by 2.5 cm at the front (the shadow line in photos 28 and 150)
  g.add(puffy([E.x0 + INSET, LEG, ARM], [E.x1, RAIL, S.z1], 0.02, m.sofa, { crown: 0.004, bulge: 0.004 }));
  g.add(puffy([S.x0 + INSET, LEG, S.z0 + INSET], [E.x0 + INSET + 0.01, RAIL, S.z1], 0.02, m.sofa, { crown: 0.004, bulge: 0.004 }));
  // chrome legs (Osaka model): a 19 mm round rod standing at the platform's outer corner, rising
  // straight for 9 cm, then cranked diagonally 5 cm in on each axis to a 7.5 cm square mounting plate
  const leg = (px: number, pz: number, sx: number, sz: number) => {
    const f = new THREE.Vector3(px + 0.05 * sx, 0, pz + 0.05 * sz);
    const top = new THREE.Vector3(px, LEG - 0.006, pz);
    const path = new THREE.CurvePath<THREE.Vector3>();
    const b0 = new THREE.Vector3(f.x, 0.08, f.z), b1 = new THREE.Vector3(px + 0.04 * sx, 0.104, pz + 0.04 * sz);
    path.add(new THREE.LineCurve3(f, b0));
    path.add(new THREE.QuadraticBezierCurve3(b0, new THREE.Vector3(f.x, 0.095, f.z), b1));
    const b2 = new THREE.Vector3(px + 0.008 * sx, 0.126, pz + 0.008 * sz);
    path.add(new THREE.LineCurve3(b1, b2));
    path.add(new THREE.QuadraticBezierCurve3(b2, new THREE.Vector3(px, 0.13, pz), top));
    g.add(mesh(new THREE.TubeGeometry(path, 40, 0.0095, 12, false), m.brushedSteel));
    g.add(cylinder(0.0095, 0.004, [f.x, 0.002, f.z], m.brushedSteel, 12)); // foot cap
    g.add(box([0.075, 0.006, 0.075], [px, LEG - 0.003, pz], m.brushedSteel));
  };
  const LI = 0.06; // plate centre in from the platform edges
  const fx = E.x0 + INSET + LI, bx = E.x1 - LI;
  for (const [x, z, sx, sz] of [
    [fx, ARM + LI, -1, -1], [bx, ARM + LI, 1, -1], [fx, 1.6, -1, 1], [bx, 1.6, 1, 1], [bx, S.z1 - LI, 1, 1], // east section
    [S.x0 + INSET + LI, S.z0 + INSET + LI, -1, -1], [S.x0 + INSET + LI, S.z1 - LI, -1, 1], [1.45, S.z1 - LI, 1, 1], [fx, S.z0 + INSET + LI, 1, -1], // chaise
  ] as const) leg(x, z, sx, sz);
  // back frames: a wedge in section, its front face slanting back about 19° (photo 28, chaise cushion
  // end on). From BoConcept's Osaka model (pCon catalogue, section mid seat): 15 cm deep at seat
  // height, 7.5 cm at the 0.655 top, the slope carrying on down behind the seat cushion
  const frame = (length: number) => {
    const r = 0.025, top = 0.66, base = LEG + 0.01, deep = 0.22, thin = 0.075;
    // profile in (−u, y), u in from the sofa's back edge; inset by the bevel radius
    const sh = new THREE.Shape();
    sh.moveTo(-r, base + r);
    sh.lineTo(-(deep - r), base + r);
    sh.lineTo(-(deep - r), RAIL);
    sh.lineTo(-(thin - r), top - r);
    sh.lineTo(-r, top - r);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: length - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 4, curveSegments: 4 });
    geo.translate(0, 0, r);
    geo.computeVertexNormals();
    return mesh(boxUV(geo), m.sofa);
  };
  const fe = frame(S.z1 - ARM);
  fe.position.set(E.x1, 0, ARM);
  g.add(fe);
  const fs = frame(E.x1 - 1.15);
  fs.rotation.y = -Math.PI / 2;
  fs.position.set(E.x1, 0, S.z1);
  g.add(fs);
  // slim track arm at the north end, down to the base rail (photo 150). Osaka model: a 7.5 cm panel
  // leaning out 4.5° from its foot beside the seat, which is what makes the arms look flared
  const arm = new THREE.Group();
  arm.add(puffy([E.x0, 0, -0.075], [E.x1, 0.67 - LEG - 0.01, 0], 0.03, m.sofa, { crown: 0.01, bulge: 0.006 }));
  arm.position.set(0, LEG + 0.01, ARM - 0.005);
  arm.rotation.x = -0.08;
  g.add(arm);
  // thick box seat cushions with blind tufts on a 22 cm grid
  const seat = (x0: number, x1: number, z0: number, z1: number, skip = (_x: number, _z: number) => false) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const tufts: [number, number][] = [];
    const nx = Math.max(1, Math.round(w / 0.22)), nz = Math.max(1, Math.round(d / 0.22));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + ((i + 0.5) * w) / nx, z = z0 + ((j + 0.5) * d) / nz;
      if (!skip(x, z)) tufts.push([x - cx, z - cz]);
    }
    g.add(puffy([x0 + 0.003, RAIL - 0.005, z0 + 0.003], [x1 - 0.003, SEAT - 0.018, z1 - 0.003], 0.05, m.sofa, { crown: 0.016, bulge: 0.012, tufts }));
  };
  seat(E.x0, BACK_E, ARM, 1.6);
  seat(E.x0, BACK_E, 1.6, S.z0);
  seat(E.x0, BACK_E, S.z0, BACK_S);
  // chaise: one long tufted cushion; no tufts hidden under its back cushion
  seat(S.x0, E.x0, S.z0, S.z1 - 0.02, (x, z) => x > 1.12 && z > BACK_S - 0.14);
  // welted box back cushions, leaning back on the frames
  // Osaka model: the cushion is a slight wedge, 16 cm through at the bottom and 18.5 cm near the top,
  // with a well-rounded top; WEDGE scales the thickness ±8% from bottom to top
  const WEDGE = 0.08;
  const wedge = (o: THREE.Mesh, h: number) => {
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * (1 + (WEDGE * pos.getY(i)) / (h / 2)));
    o.geometry.computeVertexNormals();
    return o;
  };
  const backCushion = (c: V3, size: V3, rotY: number, tilt: number) => {
    const [w, h, d] = size, r = 0.055;
    const b = new THREE.Group();
    b.add(wedge(mesh(puffyGeometry(size, r, { crown: 0.014, bulge: 0.012 }), m.sofa), h));
    const e = r * (1 - Math.SQRT1_2);
    for (const z of [d / 2 - e, -d / 2 + e]) b.add(wedge(welt(w / 2 - e, h / 2 - e, z, r * 0.8, m.sofaDark), h));
    b.position.set(...c);
    b.rotation.set(0, rotY, 0);
    b.rotateX(-tilt);
    g.add(b);
  };
  // Back cushions: 17 cm thick at mid height, reclined 16° (with the wedge: back face 19°, front 13°,
  // as in the Osaka model section), their backs resting on the slanted frame; the front face lands 27 cm
  // in from the sofa's back at mid height, as in the LiDAR mesh. u is the distance in from the back edge.
  const BT = 0.17, BH = 0.3, TILT = 0.28, BY = 0.62;
  const BU = 0.09 + BT / 2 / Math.cos(TILT); // back face on the frame slope (u 0.09 at mid height)
  for (const [z0, z1] of [[ARM, 1.6], [1.6, S.z0], [S.z0, S.z1 - 0.17]] as const) backCushion([E.x1 - BU, BY, (z0 + z1) / 2], [z1 - z0 - 0.015, BH, BT], -Math.PI / 2, TILT);
  // two along the south (door) wall: the chaise's and the corner seat's, which the scan lost behind the pillows
  for (const [x0, x1] of [[1.17, E.x0], [E.x0, E.x1 - 0.27]] as const) backCushion([(x0 + x1) / 2, BY, S.z1 - BU], [x1 - x0 - 0.015, BH, BT], Math.PI, TILT);
  // Osaka headrests, 56 × 18 × 14 cm (catalogue): soft bolsters on flat black brackets; mesh tops at 0.94
  const headrest = (c: V3) => {
    g.add(puffy([c[0] - 0.07, c[1] - 0.09, c[2] - 0.28], [c[0] + 0.07, c[1] + 0.09, c[2] + 0.28], 0.065, m.sofa, { bulge: 0.008 }));
    for (const o of [-0.17, 0.17]) g.add(box([0.012, 0.16, 0.03], [c[0] + 0.03, c[1] - 0.13, c[2] + o], m.blackMetal));
  };
  headrest([E.x1 - 0.1, 0.86, 1.15]);
  headrest([E.x1 - 0.1, 0.86, 2.95]);
  // sage quilt over the east seats, falling over the front edge (photos 40, 44)
  const quilt = drape(1.4, 0.62, SEAT + 0.004, 0.2, m.throwSage, 2);
  quilt.position.set(E.x0, 0, 1.72);
  g.add(quilt);
  // folded patterned throw lying lengthwise on the chaise, bands across its width (photos 26, 28, 72)
  const tg = new THREE.PlaneGeometry(0.48, 1.05, 12, 24);
  const tp = tg.getAttribute('position');
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), y = tp.getY(i);
    const edge = Math.max(0, Math.abs(x) - 0.2) * 0.25;
    tp.setZ(i, 0.004 * Math.sin(y * 11) * Math.cos(x * 7) - edge);
  }
  tg.computeVertexNormals();
  const pt = mesh(tg, m.throwPattern, 'chaise-throw');
  pt.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + 0.03);
  pt.position.set(1.3, SEAT + 0.016, 2.84);
  g.add(pt);
  // pillows in the corner and along the south leg (photos 38, 44, 72)
  const pil = (size: V3, pos: V3, ry: number, rx: number, rz: number, mat: THREE.Material) => {
    const p = pillow(size, mat);
    p.position.set(...pos);
    p.rotation.set(rx, ry, rz, 'YXZ');
    g.add(p);
  };
  // pillows leaning on the reclined backs: a big one set diagonally in the corner, a smaller one
  // tucked in front of it on each side, and one at the north end under the headrest
  const lean = (u: number) => u + 0.07; // pillow centre u, just in front of the cushion face
  pil([0.5, 0.5, 0.18], [E.x1 - 0.44, 0.68, S.z1 - 0.44], -Math.PI * 0.75, -0.45, 0, m.pillowRose);
  pil([0.44, 0.44, 0.16], [E.x1 - lean(0.29), 0.65, 2.66], -Math.PI / 2 - 0.22, -0.4, 0.07, m.pillowWhite);
  pil([0.38, 0.38, 0.14], [2.3, 0.62, S.z1 - lean(0.3)], Math.PI + 0.25, -0.38, -0.09, m.pillowMustard);
  pil([0.42, 0.42, 0.15], [E.x1 - lean(0.27), 0.64, 0.98], -Math.PI / 2 + 0.1, -0.42, -0.05, m.pillowPeach);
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

/**
 * BoConcept Bermuda footstool, medium: 76 × 76 cm, 37 cm high (catalogue); mesh 0.72 × 0.78, ≤0.40.
 * Soft rounded triangle with pillow-bulged sides, sitting straight on the floor. The top is split
 * into three panels by seams meeting in a Y at the centre and running to the middle of each side,
 * then down the sides (photos 70, 72, 74, 76). Stitched seams, no piping.
 */
function pouf(m: Mats) {
  const R = 0.43, H = 0.38;
  const outline = (a: number) => (1 + 0.13 * Math.cos(3 * a)) / 1.13;
  const profile: [number, number][] = [[0, 0.01], [0.84, 0.01], [0.93, 0.035], [0.98, 0.11], [1, 0.2], [0.985, 0.28], [0.94, 0.33], [0.85, 0.36], [0.6, 0.376], [0.3, 0.381], [0, 0.38]].map(([r, y]) => [r, (y * H) / 0.38] as [number, number]);
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * R, y)), 120);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const f = outline(Math.atan2(z, x));
    pos.setX(i, x * f);
    pos.setZ(i, z * f);
  }
  g.computeVertexNormals();
  boxUV(g);
  const p = group('pouf', mesh(g, m.pouf));
  // stitched seams: walk the lathe profile from the centre out and down at each mid-side angle
  // (cos 3a = −1), plus a shorter vertical seam at each corner; a hair proud of the surface
  const seam = (a: number, from: number) => {
    const f = outline(a), pts: THREE.Vector3[] = [];
    for (let k = from; k < profile.length; k++) {
      const [r, y] = profile[profile.length - 1 - k];
      if (r < 0.02 && k > from) continue;
      const rr = r * R * f + 0.002;
      pts.push(new THREE.Vector3(Math.cos(a) * rr, y + (r < 0.9 ? 0.002 : 0), Math.sin(a) * rr));
    }
    p.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.0025, 5), m.poufSeam));
  };
  for (const a of [Math.PI / 3, Math.PI, (5 * Math.PI) / 3]) seam(a, 0);
  for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) seam(a, 4);
  p.position.set(1.44, 0, 1.32);
  p.rotation.y = 0.35;
  return p;
}

/**
 * BoConcept Santiago coffee table, round Ø80, 44 cm high, 2.5 cm ceramic top (catalogue; mesh top
 * at 0.43). Stone-look ceramic top on a fluted ash-grey pedestal, tray with candles (photos 38, 42, 74, 80).
 */
function coffeeTable(m: Mats) {
  const g = group('coffee-table');
  const H = 0.44;
  g.add(cylinder(0.4, 0.025, [0, H - 0.0125, 0], m.marble, 72));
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

/** Two-tier white side table, Ø44 (mesh top x 2.29–2.73 at 0.49), beside the sofa arm; splayed oak legs, basket (photos 120, 123, 126, 150) */
function sideTable(m: Mats) {
  const g = group('side-table');
  g.add(cylinder(0.215, 0.025, [0, 0.49, 0], m.whiteLaminate, 48));
  g.add(cylinder(0.175, 0.018, [0, 0.2, 0], m.whiteLaminate, 48));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    g.add(tube([[Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.13, 0.48, Math.sin(a) * 0.13]], 0.016, m.oak, 2));
  }
  g.add(cylinder(0.13, 0.12, [0, 0.27, 0], m.rattan, 24));
  g.add(box([0.17, 0.02, 0.05], [0.03, 0.512, 0.04], m.remoteBlack));
  g.add(box([0.12, 0.015, 0.04], [-0.08, 0.51, -0.05], m.whiteLaminate));
  g.position.set(2.51, 0, 0.36);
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
/** IKEA NYMÖ shade, black/brass-colour, Ø44 × 33 cm (catalogue; model inferred from photos 2, 4) */
function drumPendant(m: Mats) {
  const g = group('drum-pendant');
  const r = 0.22, h = 0.33, bottom = 1.65;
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

/**
 * Framed vintage ad poster above the sofa, between the two east-wall pilasters (z 0.7…2.0, centred
 * at z 1.35), bottom 26 cm above the headrests. Assumed 50 × 63.5 cm print (11 × 14 in proportions)
 * in a 6 cm white mat and a slim black frame. The art is the owner's own copy of a copyrighted image:
 * it is loaded from the git-ignored room assets and never committed or deployed; without it the
 * frame shows a plain mat.
 */
function posterFrame(m: Mats, art: THREE.Texture | null) {
  const g = group('poster-frame');
  const PW = 0.5, PH = 0.635, MAT = 0.06, F = 0.025, D = 0.03;
  const W = PW + 2 * (MAT + F), H = PH + 2 * (MAT + F);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.55 }); // matte black, not metal
  g.add(box([W, F, D], [0, H / 2 - F / 2, D / 2], frameMat), box([W, F, D], [0, -H / 2 + F / 2, D / 2], frameMat));
  g.add(box([F, H, D], [W / 2 - F / 2, 0, D / 2], frameMat), box([F, H, D], [-W / 2 + F / 2, 0, D / 2], frameMat));
  const mat = mesh(new THREE.PlaneGeometry(W - 2 * F, H - 2 * F), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.9 }));
  mat.position.z = 0.012;
  const print = mesh(new THREE.PlaneGeometry(PW, PH), art ? new THREE.MeshStandardMaterial({ map: art, roughness: 0.7 }) : new THREE.MeshStandardMaterial({ color: '#e6e1d6', roughness: 0.9 }));
  print.position.z = 0.0125;
  for (const p of [mat, print]) p.castShadow = false;
  g.add(mat, print);
  return g;
}

function wallDecor(m: Mats, poster: THREE.Texture | null) {
  const out: [number, THREE.Object3D][] = [];
  const [, east, south, west] = WALLS;
  // vintage ad poster over the sofa, between the pilasters (east wall u = z − FACADE_Z)
  out.push([1, onWall(posterFrame(m, poster), east, 1.35 - FACADE_Z, 1.2 + 0.4025, 0.002)]);
  // travel poster over the radiator, east wall (u = z − FACADE_Z)
  out.push([1, onWall(framed(0.5, 0.7, mountainPoster(), m.blackMetal, m), east, -0.95 - FACADE_Z, 1.42, 0.005)]);
  // dog print by the kitchen opening, west wall (u = 3.55 − z)
  out.push([3, onWall(framed(0.38, 0.5, dogPrint(), m.gilt, m), west, 3.55 + 0.2, 1.55, 0.005)]);
  // round mirror cluster over the south leg (mesh: x 0.84–1.39, y 1.5–1.85)
  const mirrors = group('mirror-cluster');
  for (const [x, y, r] of [[1.13, 1.68, 0.15], [0.9, 1.54, 0.11], [1.36, 1.8, 0.1], [0.95, 1.83, 0.075], [1.35, 1.55, 0.085]]) {
    const rim = mesh(new THREE.TorusGeometry(r, 0.008, 8, 48), m.brass);
    rim.position.set(EAST_X - x, y, 0.01);
    const glass = mesh(new THREE.CircleGeometry(r, 48), m.mirror);
    glass.position.set(EAST_X - x, y, 0.006);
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
  // mustard-oak sideboard on the north wall, cork board, lamp and dried grass (photos 18, 20);
  // scanned against the wall at z −3.57, so it moves with the wall (N = shift to the plan's wall)
  const N = DINING_N_Z + 3.57;
  g.add(boxSpan([-2.95, 0.16, -3.56 + N], [-1.75, 0.78, -3.16 + N], m.mustardOak));
  g.add(boxSpan([-2.95, 0.18, -3.16 + N], [-2.36, 0.76, -3.155 + N], m.mustardOak), boxSpan([-2.34, 0.18, -3.16 + N], [-1.75, 0.76, -3.155 + N], m.mustardOak));
  for (const x of [-2.9, -1.8]) for (const z of [-3.5 + N, -3.22 + N]) g.add(cylinder(0.015, 0.16, [x, 0.08, z], m.oak, 8));
  const cork = cylinder(0.19, 0.02, [-2.35, 1.45, -3.56 + N], m.cork, 48);
  cork.rotation.x = Math.PI / 2;
  g.add(cork);
  g.add(lathe([[0, 0], [0.06, 0], [0.07, 0.1], [0.02, 0.2], [0, 0.2]], m.ceramicWhite, 20).translateX(-2.75).translateY(0.78).translateZ(-3.37 + N));
  const lampShade = mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.14, 32, 1, true), m.linenShade);
  lampShade.position.set(-2.75, 1.03, -3.37 + N);
  g.add(lampShade);
  g.add(cylinder(0.08, 0.2, [-1.95, 0.88, -3.37 + N], m.terracotta, 20));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.add(tube([[-1.95, 0.95, -3.37 + N], [-1.95 + Math.cos(a) * 0.25, 1.65 + (i % 3) * 0.1, -3.37 + N + Math.sin(a) * 0.18]], 0.006, m.driedGrass, 2));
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
  const X = KITCHEN_W_X;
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

export function buildFurniture(m: Mats, poster: THREE.Texture | null = null) {
  const items = group('furniture', sofa(m), rug(m), pouf(m), coffeeTable(m), sideTable(m), trayTable(m), mediaConsole(m), television(m), shelving(m), drumPendant(m), arcLamp(m), globeLamp(m), dining(m), kitchen(m));
  return { items, wallDecor: wallDecor(m, poster) };
}

