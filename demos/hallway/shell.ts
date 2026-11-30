import * as THREE from 'three';
import { box, boxSpan, boxUV, mesh } from '../../packages/room-runtime/helpers';
import { buildWall, type Opening, type WallDef } from '../../packages/room-runtime/walls';
import type { HallMats } from './materials';

/**
 * Architecture of the November 29 hallway scan, in hallway room meters (floor y = 0).
 * Wall faces are the LiDAR mesh's vertical planes (RoomPlan's were up to 4 cm off).
 * The hallway is an L: a 5 m corridor (south wall shared with the living room) and an arm
 * running north from its east end to the bathroom.
 */

/** Wall-face planes measured from the mesh */
export const X_W = -2.505, X_E = 2.46, X_ARM = 1.335, Z_N = 0.145, Z_S = 1.585, Z_ARM = -1.565;

/**
 * The ceiling rises gently toward the living room (south) and the east, the same fall as the
 * living room's (mesh: 2.58 m at the west end of the north wall, 2.73 m in the south-east corner).
 * North of z −0.95 the arm drops to a flat 2.42 m soffit over the bathroom door.
 */
export const ceilingAt = (x: number, z: number) => (z < ARM_SOFFIT.z ? ARM_SOFFIT.y : 2.585 + 0.08 * z + 0.01 * x);
export const ARM_SOFFIT = { z: -0.95, y: 2.42 };
export const CEILING_MAX = ceilingAt(X_E, Z_S);

/** Roof-window light well above the corridor (mesh: x −0.62…0.22, z 0.42…1.33, glass at 3.46 m) */
export const SKYLIGHT = { x0: -0.62, x1: 0.22, z0: 0.42, z1: 1.33, top: 3.46 };

/** Interior floor outline (x, z), counter-clockwise seen from above */
export const POLYGON: [number, number][] = [
  [X_W, Z_N], [X_W, Z_S], [X_E, Z_S], [X_E, Z_ARM], [X_ARM, Z_ARM], [X_ARM, Z_N],
];

export function insideHall(x: number, z: number) {
  let inside = false;
  for (let i = 0, j = POLYGON.length - 1; i < POLYGON.length; j = i++) {
    const [xi, zi] = POLYGON[i], [xj, zj] = POLYGON[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

const UP = new THREE.Vector3(0, 1, 0);
/** Wall from a to b, a → b running left to right as seen from inside (u × up = n). */
function wall(name: string, a: [number, number], b: [number, number], extra: Partial<WallDef> = {}): WallDef {
  const origin = new THREE.Vector3(a[0], 0, a[1]);
  const d = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]);
  const length = d.length();
  const u = d.normalize();
  const n = new THREE.Vector3().crossVectors(u, UP);
  const top = Math.max(ceilingAt(a[0], a[1]), ceilingAt(b[0], b[1])) + 0.02;
  return { name, origin, u, n, length, thickness: 0.15, openings: [], panels: [], crown: false, height: top, ...extra };
}
const door = (u0: number, u1: number, v1: number): Opening => ({ kind: 'rect', u0, u1, v0: 0, v1, casing: true });

/**
 * Doors, from RoomPlan (positions agree with the mesh's gaps to ±3 cm). Open ones are drawn
 * as openings with a dim room beyond; closed ones get a leaf.
 */
export const DOORS = {
  livingRoom: { wall: 'south', u0: 3.98, u1: 4.78, h: 2.11, open: true },   // x −2.32…−1.52 (photos 6, 87, 176)
  kitchen: { wall: 'south', u0: 2.42, u1: 3.21, h: 2.16, open: true },      // x −0.75…0.04, tiled (photos 87, 88)
  southEast: { wall: 'south', u0: 0.07, u1: 1.01, h: 2.16, open: false },   // x 1.45…2.39
  east1: { wall: 'east', u0: 0.21, u1: 0.96, h: 2.11, open: false },         // z −1.36…−0.61 (photos 152, 160)
  east2: { wall: 'east', u0: 2.13, u1: 2.79, h: 2.12, open: false },         // z 0.56…1.22 (photo 94)
  bathroom: { wall: 'arm-north', u0: 0.2, u1: 0.96, h: 2.11, open: true },  // x 1.54…2.30, granite floor (photos 144, 159)
  west: { wall: 'west', u0: 0.33, u1: 1.13, h: 2.13, open: true },          // z 0.46…1.26 (photos 3, 32)
  north: { wall: 'north', u0: 1.76, u1: 2.56, h: 2.06, open: true },        // x −0.75…0.06, no leaf (photo 80)
} as const;

/** Hallway's half of the 7.5 cm partition to the living room (the living room builds the other half). */
export const SHARED_WALL = 0.04;

export const WALLS: WallDef[] = [
  wall('north', [X_W, Z_N], [X_ARM, Z_N], { ext: [0.15, 0] }),
  wall('arm-west', [X_ARM, Z_N], [X_ARM, Z_ARM], { thickness: 0.12, ext: [0.15, 0.15] }),
  wall('arm-north', [X_ARM, Z_ARM], [X_E, Z_ARM], { ext: [0.12, 0.15] }),
  wall('east', [X_E, Z_ARM], [X_E, Z_S], { ext: [0.15, SHARED_WALL] }), // stops at the partition, not inside the next room
  wall('south', [X_E, Z_S], [X_W, Z_S], { thickness: SHARED_WALL, ext: [0.15, 0.15] }),
  wall('west', [X_W, Z_S], [X_W, Z_N], { ext: [SHARED_WALL, 0.15] }),
];
for (const d of Object.values(DOORS)) WALLS.find((w) => w.name === d.wall)!.openings.push(door(d.u0, d.u1, d.h));
export const wallByName = (name: string) => WALLS.find((w) => w.name === name)!;

/** Mount an object in wall coordinates: local +x along u, +y up, +z into the room. */
export function onWall<T extends THREE.Object3D>(obj: T, w: WallDef, u: number, v: number, out = 0): T {
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(w.u, UP, w.n));
  obj.position.copy(w.origin).addScaledVector(w.u, u).add(new THREE.Vector3(0, v, 0)).addScaledVector(w.n, out);
  return obj;
}

/** Horizontal shape (with holes) in x/z → geometry at height y(x, z), facing up or down */
function flat(points: [number, number][], y: (x: number, z: number) => number, down: boolean, holes: [number, number][][] = []) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, z))));
  const g = new THREE.ShapeGeometry(shape);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getY(i);
    pos.setXYZ(i, x, y(x, z), z);
  }
  const idx = g.getIndex()!;
  if (!down) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a); }
  g.computeVertexNormals();
  boxUV(g);
  return g;
}

/** 6 cm oak skirting along a wall, skipping door openings */
function skirting(w: WallDef, m: HallMats) {
  const g = new THREE.Group();
  const gaps = w.openings.filter((o) => o.kind === 'rect' && o.v0 === 0).map((o) => [o.u0 - 0.075, o.u1 + 0.075] as const).sort((a, b) => a[0] - b[0]);
  let start = 0;
  for (const [g0, g1] of [...gaps, [w.length, w.length] as const]) {
    if (g0 - start > 0.02) {
      const b = mesh(new THREE.BoxGeometry(g0 - start, 0.06, 0.014), m.skirting, 'baseboard');
      onWall(b, w, (start + g0) / 2, 0.03, 0.007);
      g.add(b);
    }
    start = Math.max(start, g1);
  }
  return g;
}

/**
 * Six-panel door leaf, closed in its opening (photos 94, 128, 144, 160): white satin paint,
 * 3 rows × 2 columns of raised panels, brass lever on a long backplate.
 * Built in wall coordinates; `hingeLeft` puts the lever on the right as seen from the hallway.
 */
function doorLeaf(m: HallMats, w: WallDef, u0: number, u1: number, h: number, hingeLeft = true) {
  const g = new THREE.Group();
  g.name = 'door-leaf';
  const W = u1 - u0 - 0.01, H = h - 0.01, t = 0.04;
  g.add(box([W, H, t], [W / 2, H / 2, 0], m.doorPaint));
  const rows = [[0.14, 0.82], [0.92, 1.56], [1.66, H - 0.12]];
  const pw = (W - 0.27) / 2;
  for (const [y0, y1] of rows) for (const c of [0, 1]) {
    const x0 = 0.1 + c * (pw + 0.07);
    for (const s of [1, -1]) g.add(box([pw, y1 - y0, 0.01], [x0 + pw / 2, (y0 + y1) / 2, s * (t / 2 + 0.005)], m.doorPaint));
  }
  const lx = hingeLeft ? W - 0.065 : 0.065;
  for (const s of [1, -1]) {
    g.add(box([0.035, 0.22, 0.008], [lx, 1.02, s * (t / 2 + 0.004)], m.brass));
    const lever = box([0.13, 0.02, 0.02], [lx + (hingeLeft ? -0.05 : 0.05), 1.06, s * (t / 2 + 0.03)], m.brass);
    g.add(lever);
  }
  const leaf = onWall(g, w, u0 + 0.005, 0, -0.02);
  return leaf;
}

/**
 * Dim room behind an open door, so the doorway doesn't open onto the void. Built in wall
 * coordinates (negative out = behind the wall): floor, side walls and back wall go with the
 * wall (hidden by the cutaway); the roof goes with the ceiling (hidden in overhead views).
 */
function beyond(m: HallMats, w: WallDef, u0: number, u1: number, depth: number, floor: THREE.Material, name: string, height = 2.5) {
  const g = new THREE.Group();
  g.name = name;
  const z1 = -w.thickness, z2 = z1 - depth;
  g.add(boxSpan([u0, -0.02, z2], [u1, 0, z1], floor));
  g.add(boxSpan([u0 - 0.05, 0, z2], [u0, height, z1], m.roomBeyond));
  g.add(boxSpan([u1, 0, z2], [u1 + 0.05, height, z1], m.roomBeyond));
  g.add(boxSpan([u0, 0, z2 - 0.05], [u1, height, z2], m.roomBeyond));
  const roof = new THREE.Group();
  roof.name = `${name}-roof`;
  roof.add(boxSpan([u0, height, z2], [u1, height + 0.05, z1], m.roomBeyond));
  for (const o of [g, roof]) o.traverse((c) => { (c as THREE.Mesh).castShadow = false; });
  return { room: onWall(g, w, 0, 0, 0), roof: onWall(roof, w, 0, 0, 0) };
}

/** Roof window light well: four plastered sides, a pine-framed roof window at the top, night sky (photos 68, 69, 72, 74, 78) */
function skylight(m: HallMats) {
  const g = new THREE.Group();
  g.name = 'skylight';
  const { x0, x1, z0, z1, top } = SKYLIGHT;
  const t = 0.03;
  const base = (x: number, z: number) => ceilingAt(x, z) - 0.01;
  // sides, each from the ceiling to the glass
  g.add(boxSpan([x0 - t, base(x0, z0), z0], [x0, top + 0.05, z1], m.ceiling));
  g.add(boxSpan([x1, base(x1, z0), z0], [x1 + t, top + 0.05, z1], m.ceiling));
  g.add(boxSpan([x0, base(x0, z1), z1], [x1, top + 0.05, z1 + t], m.ceiling));
  g.add(boxSpan([x0, base(x0, z0), z0 - t], [x1, top + 0.05, z0], m.ceiling));
  // roof window: white frame, dark glass, grey handle bar along the top (photos 68, 69)
  const f = 0.07;
  g.add(boxSpan([x0, top - 0.06, z0], [x1, top, z0 + f], m.windowFrame));
  g.add(boxSpan([x0, top - 0.06, z1 - f], [x1, top, z1], m.windowFrame));
  g.add(boxSpan([x0, top - 0.06, z0], [x0 + f, top, z1], m.windowFrame));
  g.add(boxSpan([x1 - f, top - 0.06, z0], [x1, top, z1], m.windowFrame));
  const glass = mesh(new THREE.PlaneGeometry(x1 - x0 - 2 * f, z1 - z0 - 2 * f), m.nightSky, 'roof-glass');
  glass.rotation.x = Math.PI / 2;
  glass.position.set((x0 + x1) / 2, top - 0.02, (z0 + z1) / 2);
  glass.castShadow = false;
  g.add(glass);
  g.add(box([0.08, 0.04, 0.05], [(x0 + x1) / 2 + 0.12, top - 0.09, z0 + 0.04], m.windowFrame));
  return g;
}

export interface HallShellOptions {
  /** the modeled living room is attached through the south door: no stand-in room behind it */
  attached?: boolean;
}

export function buildShell(m: HallMats, opts: HallShellOptions = {}) {
  const walls = WALLS.map((def) => {
    const group = buildWall({ ...def, material: m.wall, trimMaterial: m.trim });
    group.add(skirting(def, m));
    return { def, group };
  });
  const byName = (n: string) => walls.find((w) => w.def.name === n)!;

  // leaves in the closed doors; dim rooms behind the open ones (hidden with their wall in the cutaway)
  for (const d of Object.values(DOORS)) {
    const w = byName(d.wall);
    if (!d.open) w.group.add(doorLeaf(m, w.def, d.u0, d.u1, d.h, d.wall !== 'east'));
  }
  const roofs = new THREE.Group();
  roofs.name = 'rooms-beyond-roofs';
  const addBeyond = (wall: string, ...args: [number, number, number, THREE.Material, string, number?]) => {
    const w = byName(wall);
    const { room, roof } = beyond(m, w.def, ...args);
    w.group.add(room);
    roofs.add(roof);
  };
  // kitchen: x −1.1…0.9 behind the south wall (the hallway mesh sees its walls through the door)
  addBeyond('south', X_E - 0.9, X_E + 1.1, 2.0, m.kitchenTile, 'kitchen-beyond');
  addBeyond('arm-north', DOORS.bathroom.u0 - 0.1, DOORS.bathroom.u1 + 0.4, 1.6, m.granite, 'bathroom-beyond', 2.4);
  // west room: stops at the south wall line so it never reaches into the living room
  addBeyond('west', 0.05, DOORS.west.u1 + 0.6, 2.4, m.floor, 'west-room-beyond');
  addBeyond('north', DOORS.north.u0 - 0.6, DOORS.north.u1 + 0.6, 1.8, m.floor, 'north-room-beyond', 2.4);
  if (!opts.attached) addBeyond('south', DOORS.livingRoom.u0 - 0.1, DOORS.livingRoom.u1 + 0.6, 2.5, m.floor, 'living-room-beyond', 2.6);

  const floor = new THREE.Group();
  floor.name = 'floor';
  const oak = mesh(flat(POLYGON, () => 0, false), m.floor, 'oak-floor');
  oak.castShadow = false;
  floor.add(oak);
  // thresholds under the doorways
  for (const d of Object.values(DOORS)) {
    const w = byName(d.wall).def;
    const th = mesh(new THREE.BoxGeometry(d.u1 - d.u0, 0.006, w.thickness), m.floor, 'threshold');
    onWall(th, w, (d.u0 + d.u1) / 2, 0.003, -w.thickness / 2);
    th.castShadow = false;
    floor.add(th);
  }

  const ceiling = new THREE.Group();
  ceiling.name = 'ceiling';
  const { x0, x1, z0, z1 } = SKYLIGHT;
  const sz = ARM_SOFFIT.z;
  // two pieces so the soffit step stays a step: the sloping ceiling (with the light well) and the flat soffit
  const main = mesh(flat([[X_W, Z_N], [X_W, Z_S], [X_E, Z_S], [X_E, sz], [X_ARM, sz], [X_ARM, Z_N]], ceilingAt, true, [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]]), m.ceiling, 'ceiling');
  const soffit = mesh(flat([[X_ARM, Z_ARM], [X_ARM, sz], [X_E, sz], [X_E, Z_ARM]], () => ARM_SOFFIT.y, true), m.ceiling, 'ceiling-soffit');
  main.castShadow = soffit.castShadow = false;
  ceiling.add(main, soffit, skylight(m), roofs);
  // face of the soffit step across the arm (photos 134, 140)
  ceiling.add(boxSpan([X_ARM, ARM_SOFFIT.y, sz - 0.02], [X_E, ceilingAt(X_E, sz + 0.01) + 0.01, sz], m.ceiling));

  return { walls, floor, ceiling };
}
