import * as THREE from 'three';
import { box, boxSpan, boxUV, cushion, cylinder, mesh, tube, type V3 } from '../../packages/room-runtime/helpers';
import { buildWall, type WallDef } from '../../packages/room-runtime/walls';
import type { Mats } from './materials';

/**
 * Architecture of the November 25 living-room scan, in room meters (floor y = 0).
 * Wall faces come from the LiDAR mesh's vertical planes (RoomPlan's beautified walls were
 * up to 9 cm off and missed the dining wing's outline). North (−z) is the terrace facade.
 */

/** East wall face: Wohnen is 4.25 m wide on the architect's floor plan (the scan had 4.30 m) */
export const EAST_X = 3.19;
/*
 * From the architect's floor plan (data/floor-plan.jpeg, 66.3 px/m, scale checked against its printed
 * 4.25 m and the east-wall dimension chain; ±1.5 cm): the Kochen/Wohnen partition is 16.5 cm thick
 * and ends 3.86 m from the Diele wall; Kochen is 2.01 m wide; Essen's north wall is 14 cm further
 * south than the scan put it.
 */
/** free (kitchen-end) edge of the TV wall */
export const WEST_END_Z = -0.31;
/** kitchen face of the Kochen/Wohnen partition */
export const PARTITION_K_X = -1.225;
/** Kochen/Essen west wall face */
export const KITCHEN_W_X = -3.23;
/** Essen north wall face */
export const DINING_N_Z = -3.43;
/** Room face of the terrace glazing (plan: framed line z −1.55…−1.40; scan −1.45) */
export const FACADE_Z = -1.4;
/** Essen's terrace-side glazing, room face (plan: framed line 21 cm deep, x −0.40…−0.19) */
export const TERRACE_W_X = -0.4;
/** Kochen door from the Diele (plan: 80 cm opening, hinged on the east jamb, opens into Kochen) */
export const KITCHEN_DOOR = { x0: -2.3, x1: -1.5 };
/** The ceiling rises toward the south: 2.30 m at the dining window, 2.69 m at the south wall. */
export const ceilingAt = (z: number) => 2.49 + 0.055 * z;
export const CEILING_MAX = ceilingAt(3.55);
/** Ceiling beam over the kitchen end of the TV wall (z −0.56…−0.13), underside 2.41 m */
export const BEAM = { z0: -0.56, z1: -0.13, bottom: 2.41 };

/** Interior floor outline (x, z), counter-clockwise seen from above */
export const POLYGON: [number, number][] = [
  [EAST_X, FACADE_Z], [EAST_X, 3.55], [-1.06, 3.55], [-1.06, WEST_END_Z], [PARTITION_K_X, WEST_END_Z], [PARTITION_K_X, 3.55],
  [KITCHEN_W_X, 3.55], [KITCHEN_W_X, DINING_N_Z], [TERRACE_W_X, DINING_N_Z], [TERRACE_W_X, FACADE_Z],
];

export function insideRoom(x: number, z: number) {
  let inside = false;
  for (let i = 0, j = POLYGON.length - 1; i < POLYGON.length; j = i++) {
    const [xi, zi] = POLYGON[i], [xj, zj] = POLYGON[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

const UP = new THREE.Vector3(0, 1, 0);
/** Wall from a to b, a → b running left to right as seen from inside the room (u × up = n). */
function wall(name: string, a: [number, number], b: [number, number], extra: Partial<WallDef> = {}): WallDef {
  const origin = new THREE.Vector3(a[0], 0, a[1]);
  const d = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]);
  const length = d.length();
  const u = d.normalize();
  const n = new THREE.Vector3().crossVectors(u, UP);
  const top = Math.max(ceilingAt(a[1]), ceilingAt(b[1])) + 0.02;
  return { name, origin, u, n, length, thickness: 0.2, openings: [], panels: [], crown: false, height: top, baseboardGaps: [[0, length]], ...extra };
}

/** Window glazing: French windows (north facade) span x −0.26…3.06, glass 0.17 m behind the wall face */
export const STEP = { z0: -1.58, z1: -1.25, h: 0.14 }; // moves with the facade
export const WINDOW = { x0: -0.26, x1: 3.06, top: 2.2 };
export const DINING_WINDOW = { x0: -1.64, x1: -0.8, sill: 1.0, head: 2.2 }; // x from the floor plan
export const DOOR = { x0: -0.77, x1: 0.03, h: 2.1 }; // x from the floor plan (80 cm opening)

export const WALLS: WallDef[] = [
  wall('facade', [TERRACE_W_X, FACADE_Z], [EAST_X, FACADE_Z], {
    thickness: 0.3, ext: [0, 0.3], // inside corner at the dining glazing: no overlap
    openings: [{ kind: 'rect', u0: WINDOW.x0 - TERRACE_W_X, u1: WINDOW.x1 - TERRACE_W_X, v0: 0, v1: WINDOW.top }],
  }),
  wall('east', [EAST_X, FACADE_Z], [EAST_X, 3.55]),
  wall('south', [EAST_X, 3.55], [-1.06, 3.55], {
    openings: [{ kind: 'rect', u0: EAST_X - DOOR.x1, u1: EAST_X - DOOR.x0, v0: 0, v1: DOOR.h, casing: true }],
  }),
  // west wall 3.86 m, from the floor plan; the scan made it 4.00 m and a slack tape (303 cm, door
  // edge to wall end) suggested 3.91 m
  wall('west', [-1.06, 3.55], [-1.06, WEST_END_Z], { thickness: -1.06 - PARTITION_K_X, ext: [0.3, 0] }),
  wall('kitchen-east', [PARTITION_K_X, WEST_END_Z], [PARTITION_K_X, 3.55], { thickness: -1.06 - PARTITION_K_X, ext: [0, 0.3] }),
  // Kochen runs south to the Diele wall (floor plan; the scan stopped at z 0.46), door from the Diele
  wall('kitchen-south', [PARTITION_K_X, 3.55], [KITCHEN_W_X, 3.55], {
    ext: [0, 0.3], // no overlap through the thin west wall
    openings: [{ kind: 'rect', u0: PARTITION_K_X - KITCHEN_DOOR.x1, u1: PARTITION_K_X - KITCHEN_DOOR.x0, v0: 0, v1: DOOR.h, casing: true }],
  }),
  wall('dining-west', [KITCHEN_W_X, 3.55], [KITCHEN_W_X, DINING_N_Z]),
  wall('dining-north', [KITCHEN_W_X, DINING_N_Z], [TERRACE_W_X, DINING_N_Z], {
    thickness: 0.35,
    openings: [{ kind: 'rect', u0: DINING_WINDOW.x0 - KITCHEN_W_X, u1: DINING_WINDOW.x1 - KITCHEN_W_X, v0: DINING_WINDOW.sill, v1: DINING_WINDOW.head }],
  }),
  // glazed onto the recessed terrace (mesh shows no wall surface here, only frames)
  wall('dining-east', [TERRACE_W_X, DINING_N_Z], [TERRACE_W_X, FACADE_Z], {
    thickness: 0.3, ext: [0.3, 0],
    openings: [{ kind: 'rect', u0: 0.05, u1: FACADE_Z - DINING_N_Z - 0.05, v0: 0, v1: WINDOW.top }],
  }),
];

/** Mount an object in wall coordinates: local +x along u, +y up, +z into the room. */
export function onWall<T extends THREE.Object3D>(obj: T, w: WallDef, u: number, v: number, out = 0): T {
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(w.u, UP, w.n));
  obj.position.copy(w.origin).addScaledVector(w.u, u).add(new THREE.Vector3(0, v, 0)).addScaledVector(w.n, out);
  return obj;
}

/** Horizontal shape in x/z → geometry at height y(x, z), facing up or down */
function flat(points: [number, number][], y: (x: number, z: number) => number, down: boolean) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ShapeGeometry(shape);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getY(i);
    pos.setXYZ(i, x, y(x, z), z);
  }
  // shape lies in x/z with +y normal after the remap only if the winding is clockwise in x/z
  const idx = g.getIndex()!;
  const flip = !down; // ShapeGeometry's CCW (x,y) winding becomes downward-facing in (x,z)
  if (flip) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a); }
  g.computeVertexNormals();
  boxUV(g);
  return g;
}

/** Baseboard: 6 cm oak skirting, as in the photos (14, 24, 150) */
function skirting(w: WallDef, m: Mats, from = 0, to = w.length) {
  const g = new THREE.Group();
  const b = mesh(new THREE.BoxGeometry(to - from, 0.06, 0.014), m.skirting, 'baseboard');
  onWall(b, w, (from + to) / 2, 0.03, 0.007);
  g.add(b);
  return g;
}

/**
 * Wooden French windows, cream painted, set back in the wall reveal (photos 0, 18, 20, 156, 159, 162).
 * Built in wall coordinates: x = u along the wall, y up, z = out of the wall (negative = into the reveal).
 * `sashes` are [u0, u1] leaves; gaps between consecutive leaves become fixed piers.
 */
function glazing(m: Mats, w: WallDef, sashes: [number, number][], bottom: number, top: number, name: string) {
  const g = new THREE.Group();
  g.name = name;
  const zG = -0.2;
  const frame = (x0: number, x1: number, y0: number, y1: number, z: number, d: number) => g.add(boxSpan([x0, y0, z - d / 2], [x1, y1, z + d / 2], m.windowFrame));
  const u0 = sashes[0][0] - 0.07, u1 = sashes[sashes.length - 1][1] + 0.07;
  frame(u0, u0 + 0.07, bottom, top, zG, 0.1);
  frame(u1 - 0.07, u1, bottom, top, zG, 0.1);
  frame(u0, u1, top - 0.08, top, zG, 0.1);
  for (let i = 1; i < sashes.length; i++) if (sashes[i][0] > sashes[i - 1][1] + 0.01) frame(sashes[i - 1][1], sashes[i][0], bottom, top, zG, 0.12);
  for (const [x0, x1] of sashes) {
    const s = 0.075, t = top - 0.08;
    frame(x0, x0 + s, bottom, t, zG + 0.02, 0.06);
    frame(x1 - s, x1, bottom, t, zG + 0.02, 0.06);
    frame(x0, x1, bottom, bottom + 0.1, zG + 0.02, 0.06);
    frame(x0, x1, t - s, t, zG + 0.02, 0.06);
    const glass = mesh(new THREE.PlaneGeometry(x1 - x0 - 2 * s, t - s - bottom - 0.1), m.glass, 'glass');
    glass.position.set((x0 + x1) / 2, (bottom + 0.1 + t - s) / 2, zG + 0.01);
    glass.castShadow = false;
    g.add(glass);
    g.add(box([0.02, 0.14, 0.03], [x1 - 0.04, 1.05, zG + 0.065], m.brushedSteel));
  }
  return onWall(g, w, 0, 0, 0);
}

/** Marble step inside the glazing, along the facade and the dining wing's terrace side (photos 18, 156, 159) */
function windowStep(m: Mats) {
  const g = new THREE.Group();
  g.add(boxSpan([TERRACE_W_X, 0, STEP.z0], [EAST_X, STEP.h, STEP.z1], m.stepStone));
  g.add(boxSpan([TERRACE_W_X, 0, STEP.z1], [EAST_X, 0.05, STEP.z1 + 0.012], m.skirting));
  g.add(boxSpan([TERRACE_W_X - 0.32, 0, DINING_N_Z], [TERRACE_W_X + 0.15, STEP.h, STEP.z1], m.stepStone));
  g.add(boxSpan([TERRACE_W_X - 0.332, 0, DINING_N_Z], [TERRACE_W_X - 0.32, 0.05, STEP.z1], m.skirting));
  return g;
}

/** Simple casement window set in the dining wall reveal, radiator below (photos 18, 20) */
function diningWindow(m: Mats) {
  const g = new THREE.Group();
  const { x0, x1, sill, head } = DINING_WINDOW;
  const z = DINING_N_Z - 0.22;
  const frame = (a: number, b: number, c: number, d: number) => g.add(boxSpan([a, c, z - 0.035], [b, d, z + 0.035], m.windowFrame));
  frame(x0, x0 + 0.07, sill, head); frame(x1 - 0.07, x1, sill, head);
  frame(x0, x1, sill, sill + 0.08); frame(x0, x1, head - 0.08, head);
  const glass = mesh(new THREE.PlaneGeometry(x1 - x0 - 0.14, head - sill - 0.16), m.glass, 'glass');
  glass.position.set((x0 + x1) / 2, (sill + head) / 2, z + 0.01);
  glass.castShadow = false;
  g.add(glass);
  g.add(boxSpan([x0 - 0.03, sill - 0.02, DINING_N_Z - 0.24], [x1 + 0.03, sill, DINING_N_Z + 0.02], m.windowFrame)); // sill board
  g.add(radiator(m, (x0 + x1) / 2, DINING_N_Z + 0.06, 0, 0.78, 0.55));
  return g;
}

/** Panel radiator: vertical ribs (photos 4, 120, 129). rotY 0 = against a north wall. */
export function radiator(m: Mats, x: number, z: number, rotY: number, width: number, height = 0.6) {
  const g = new THREE.Group();
  const ribs = Math.round(width / 0.035);
  for (let i = 0; i < ribs; i++) {
    g.add(box([0.022, height, 0.07], [-width / 2 + (i + 0.5) * (width / ribs), 0.15 + height / 2, 0], m.radiator));
  }
  g.add(box([width, 0.02, 0.08], [0, 0.15 + height, 0], m.radiator));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

/** Six-panel hallway door, open flat against the west wall (photos 14, 24, 195) */
/**
 * Switch and outlets at the kitchen end of the TV wall (west wall, wall end at u = 4.00),
 * from the owner's tape measurements and photo 105:
 * - triple rocker switch plate 8 × 22.5 cm, right edge 20 cm from the wall end, bottom 98.5 cm up;
 * - double Schuko outlet 9.5 cm tall, right edge 20 cm from the wall end, bottom 22.5 cm up;
 * - phone (TAE) jack to its left, the pair spanning 28 cm. A plug in the left socket and in the
 *   phone jack, white cords dropping to the floor and running toward the shelving.
 * Built in the wall's frame: x = u along the wall, y up, z out of the wall.
 */
function wallDevices(m: Mats) {
  const g = new THREE.Group();
  g.name = 'switch-and-outlets';
  const END = WALLS[3].length;
  const plate = (w: number, h: number, u: number, v: number) => g.add(cushion([w, h, 0.011], [u, v, 0.0055], 0.003, m.switchPlastic));
  const faceUp = (o: THREE.Mesh) => { o.rotation.x = Math.PI / 2; return o; };
  // triple rocker switch: three square rockers in one frame, indicator on the bottom one
  const sw: V3 = [END - 0.2 - 0.04, 0.985 + 0.1125, 0];
  plate(0.08, 0.225, sw[0], sw[1]);
  for (const dv of [0.071, 0, -0.071]) g.add(cushion([0.062, 0.064, 0.008], [sw[0], sw[1] + dv, 0.013], 0.002, m.switchPlastic));
  g.add(box([0.006, 0.004, 0.002], [sw[0] + 0.012, sw[1] - 0.071 - 0.02, 0.0175], m.ceramicGrey));
  // double outlet: two round recessed Schuko sockets
  const OV = 0.225 + 0.0475, ou0 = END - 0.2 - 0.16;
  plate(0.16, 0.095, ou0 + 0.08, OV);
  const sockets = [ou0 + 0.04, ou0 + 0.12];
  for (const u of sockets) {
    g.add(faceUp(cylinder(0.026, 0.004, [u, OV, 0.012], m.switchPlastic, 32)));
    g.add(faceUp(cylinder(0.019, 0.002, [u, OV, 0.0145], m.socketRecess, 32)));
    for (const s of [-1, 1]) g.add(faceUp(cylinder(0.0025, 0.001, [u + s * 0.0095, OV, 0.0158], m.remoteBlack, 10)));
  }
  // plug in the left socket
  const pu = sockets[0];
  g.add(faceUp(cylinder(0.018, 0.026, [pu, OV, 0.028], m.switchPlastic, 28, 0.02)));
  g.add(faceUp(cylinder(0.009, 0.022, [pu, OV, 0.052], m.switchPlastic, 16)));
  // phone jack with a plug
  const ju = ou0 - 0.04 - 0.04, JV = 0.225 + 0.045;
  plate(0.08, 0.09, ju, JV);
  g.add(box([0.05, 0.055, 0.004], [ju, JV, 0.012], m.socketRecess));
  g.add(box([0.016, 0.03, 0.026], [ju, JV - 0.004, 0.026], m.switchPlastic));
  // cords: the power cord drops straight down then turns along the floor toward the shelving;
  // the phone cord drops a little to the left and follows it (named 'cord' so a plan can drop them)
  g.add(Object.assign(tube([[pu, OV - 0.02, 0.06], [pu, OV - 0.08, 0.058], [pu - 0.005, 0.1, 0.045], [pu - 0.02, 0.012, 0.05], [pu - 0.2, 0.004, 0.09], [pu - 0.6, 0.004, 0.12], [pu - 1.0, 0.004, 0.11]], 0.0028, m.cable, 64), { name: 'cord' }));
  g.add(Object.assign(tube([[ju, JV - 0.02, 0.04], [ju - 0.01, 0.15, 0.04], [ju - 0.03, 0.06, 0.04], [ju - 0.07, 0.006, 0.07], [ju - 0.3, 0.003, 0.11], [ju - 0.75, 0.003, 0.14]], 0.002, m.cable, 64), { name: 'cord' }));
  g.traverse((o) => { (o as THREE.Mesh).castShadow = false; });
  return onWall(g, WALLS[3], 0, 0, 0);
}

function doorLeaf(m: Mats) {
  const g = new THREE.Group();
  g.name = 'door';
  // leaf 87 cm wide (owner's tape, 2026-11-29); it laps the 82 cm scanned opening's frame
  const w = 0.87, h = DOOR.h - 0.01, t = 0.04;
  g.add(box([w, h, t], [w / 2, h / 2, 0], m.doorPaint));
  // raised panels: 2 columns × 3 rows on the visible face
  const rows = [[0.12, 0.85], [0.95, 1.55], [1.65, 1.98]];
  for (const [y0, y1] of rows) for (const c of [0, 1]) {
    const pw = (w - 0.27) / 2;
    const x0 = 0.1 + c * (pw + 0.07);
    g.add(box([pw, y1 - y0, 0.012], [x0 + pw / 2, (y0 + y1) / 2, t / 2 + 0.006], m.doorPaint));
  }
  g.add(box([0.03, 0.2, 0.01], [w - 0.07, 1.02, t / 2 + 0.015], m.brass));
  g.add(box([0.12, 0.02, 0.02], [w - 0.1, 1.05, t / 2 + 0.03], m.brass));
  // hinged on the outer edge of the 9.5 cm casing, not inside the opening: with the door open the
  // whole casing shows, then a ~1.2 cm hinge gap, then the leaf (photos 14, 195); opened ~95°
  // so it rests along the west wall
  g.position.set(DOOR.x0 - 0.095 - 0.012 - t / 2, 0, 3.536);
  g.rotation.y = Math.PI / 2 + 0.06;
  // hinges: a knuckle at the leaf's room-side hinge corner, and a leaf plate bridging the gap
  // to the casing's outer edge, where it is screwed on
  const door = new THREE.Group();
  door.add(g);
  const knuckle = new THREE.Vector3(-0.007, 0, t / 2 + 0.002).applyEuler(g.rotation).add(g.position);
  const casingEdge = DOOR.x0 - 0.095;
  for (const y of [0.3, 1.75]) {
    door.add(cylinder(0.007, 0.11, [knuckle.x, y, knuckle.z], m.brass, 16));
    door.add(boxSpan([knuckle.x, y - 0.05, knuckle.z - 0.001], [casingEdge + 0.006, y + 0.05, knuckle.z + 0.001], m.brass));
  }
  return door;
}

/** Kochen's door to the Diele, shown closed (six panels like the living-room door), set in the opening */
function kitchenDoor(m: Mats) {
  const g = new THREE.Group();
  g.name = 'kitchen-door';
  const w = KITCHEN_DOOR.x1 - KITCHEN_DOOR.x0, h = DOOR.h - 0.01, t = 0.04;
  g.add(box([w, h, t], [KITCHEN_DOOR.x0 + w / 2, h / 2, 3.55 + 0.03], m.doorPaint));
  const rows = [[0.12, 0.85], [0.95, 1.55], [1.65, 1.98]];
  for (const [y0, y1] of rows) for (const c of [0, 1]) {
    const pw = (w - 0.27) / 2;
    const x0 = KITCHEN_DOOR.x0 + 0.1 + c * (pw + 0.07);
    g.add(box([pw, y1 - y0, 0.012], [x0 + pw / 2, (y0 + y1) / 2, 3.55 + 0.03 - t / 2 - 0.006], m.doorPaint));
  }
  // handle on the kitchen side, on the free (west) edge
  g.add(box([0.03, 0.2, 0.01], [KITCHEN_DOOR.x0 + 0.07, 1.02, 3.55 + 0.03 - t / 2 - 0.005], m.brass));
  g.add(box([0.12, 0.02, 0.02], [KITCHEN_DOOR.x0 + 0.1, 1.05, 3.55 + 0.03 - t / 2 - 0.02], m.brass));
  return g;
}

/** Hallway seen through the open door: oak floor, kilim runner, white walls (photos 14, 24) */
function hallway(m: Mats) {
  const g = new THREE.Group();
  g.name = 'hallway';
  const z0 = 3.75, z1 = 5.2;
  g.add(boxSpan([-2.4, -0.02, z0], [1.0, 0, z1], m.floor));
  g.add(boxSpan([-2.4, 0, z1], [1.0, 2.6, z1 + 0.1], m.wall));
  g.add(boxSpan([-2.4, 2.6, z0], [1.0, 2.7, z1], m.ceiling));
  g.add(boxSpan([-1.6, 0, 4.15], [0.8, 0.006, 4.85], m.kilim));
  g.add(boxSpan([0.2, 0, z1 - 0.45], [0.9, 0.9, z1], m.whiteCabinet));
  return g;
}

/** Terrace beyond the facade with dusk rooftops behind (photos 156, 159, 162) */
function terrace(m: Mats) {
  const g = new THREE.Group();
  g.name = 'terrace';
  g.add(boxSpan([TERRACE_W_X, -0.02, -4.3], [4.2, 0.1, FACADE_Z - 0.3], m.terraceTile));
  // glass/steel railing and a privacy screen
  for (let x = -0.3; x <= 4.2; x += 1.1) g.add(box([0.04, 1.0, 0.04], [x, 0.6, -4.25], m.iron));
  g.add(boxSpan([-0.35, 1.08, -4.28], [4.2, 1.12, -4.22], m.iron));
  const rail = mesh(new THREE.PlaneGeometry(4.55, 0.9), m.glass, 'railing-glass');
  rail.position.set(1.93, 0.6, -4.25);
  rail.castShadow = false;
  g.add(rail);
  for (const [x, z, r, h] of [[0.2, -2.2, 0.22, 0.4], [2.6, -2.0, 0.18, 0.35], [3.5, -3.6, 0.25, 0.45]] as const) {
    const pot = mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 20), m.terracotta, 'planter');
    pot.position.set(x, 0.1 + h / 2, z);
    g.add(pot);
    const leaves = mesh(new THREE.IcosahedronGeometry(r * 1.4, 1), m.foliage, 'foliage');
    leaves.position.set(x, 0.1 + h + r, z);
    leaves.scale.set(1, 1.3, 1);
    g.add(leaves);
  }
  return g;
}

/** Rooftops at dusk, only seen through the windows: hidden with the ceiling in overhead views */
function backdrop(m: Mats) {
  const g = new THREE.Group();
  g.name = 'dusk-backdrop';
  const sky = mesh(new THREE.PlaneGeometry(16, 6), m.dusk, 'dusk');
  sky.position.set(1.4, 2.0, -7.5);
  sky.castShadow = sky.receiveShadow = false;
  const side = sky.clone();
  side.position.set(-6.5, 2.0, -2.5);
  side.rotation.y = Math.PI / 2;
  g.add(sky, side);
  return g;
}

export interface ShellOptions {
  /**
   * The modeled hallway is attached on the other side of the south wall: skip the painted
   * stand-in seen through the door, thin the south wall to its share of the partition, and stop
   * the east/west walls' corner overlaps at the hallway's face instead of 30 cm past it.
   */
  withHallway?: { southThickness: number; partition: number };
}

export function buildShell(m: Mats, opts: ShellOptions = {}) {
  const walls = WALLS.map((def) => {
    const h = opts.withHallway;
    if (h && (def.name === 'south' || def.name === 'kitchen-south')) def = { ...def, thickness: h.southThickness };
    if (h && def.name === 'west') def = { ...def, ext: [h.partition, def.ext?.[1] ?? 0.3] };
    if (h && def.name === 'east') def = { ...def, ext: [def.ext?.[0] ?? 0.3, h.partition] };
    const group = buildWall({ ...def, material: m.wall, trimMaterial: m.wall });
    if (def.name !== 'facade') group.add(skirting(def, m));
    return { def, group };
  });
  // south wall: skirting stops at the door; facade carries none (the step runs along it)
  const south = walls[2];
  south.group.remove(south.group.children[south.group.children.length - 1]);
  south.group.add(skirting(south.def, m, 0, EAST_X - DOOR.x1 - 0.09), skirting(south.def, m, EAST_X - DOOR.x0 + 0.09, south.def.length));
  const kSouth = walls[5];
  kSouth.group.remove(kSouth.group.children[kSouth.group.children.length - 1]);
  const [ku0, ku1] = [PARTITION_K_X - KITCHEN_DOOR.x1, PARTITION_K_X - KITCHEN_DOOR.x0];
  kSouth.group.add(skirting(kSouth.def, m, 0, ku0 - 0.09), skirting(kSouth.def, m, ku1 + 0.09, kSouth.def.length), kitchenDoor(m));

  const floor = new THREE.Group();
  floor.name = 'floor';
  const oak = mesh(flat(POLYGON, () => 0, false), m.floor, 'oak-floor');
  oak.castShadow = false;
  floor.add(oak);
  // kitchen tiles: the whole Kochen strip, from the dining edge (photo 105) to the Diele wall
  const tiles = mesh(flat([[PARTITION_K_X, 3.55], [KITCHEN_W_X, 3.55], [KITCHEN_W_X, -1.35], [PARTITION_K_X, -1.35]], () => 0.003, false), m.tile, 'tiles');
  tiles.castShadow = false;
  floor.add(tiles);
  // floor continues under the facade into the window reveal
  floor.add(boxSpan([TERRACE_W_X, -0.02, FACADE_Z - 0.3], [EAST_X, 0, FACADE_Z], m.floor));

  const ceiling = new THREE.Group();
  ceiling.name = 'ceiling';
  const plane = mesh(flat(POLYGON, (_x, z) => ceilingAt(z), true), m.ceiling, 'ceiling');
  plane.castShadow = false;
  ceiling.add(plane);
  // window head soffit along the facade, continuing as a header over the dining opening (photos 18, 111, 135)
  const soffit = new THREE.Group();
  soffit.add(boxSpan([-1.06, 2.2, FACADE_Z - 0.17], [EAST_X, ceilingAt(FACADE_Z + 0.15) + 0.02, FACADE_Z + 0.15], m.ceiling));
  ceiling.add(soffit, backdrop(m));
  // ceiling beam across the room at the kitchen end of the TV wall: underside 2.41 m (owner's tape;
  // mesh 2.40), against 2.50 m beside it. Mesh: z −0.56…−0.13, from the TV-wall line to the east wall.
  const beam = boxSpan([PARTITION_K_X, BEAM.bottom, BEAM.z0], [EAST_X, ceilingAt(BEAM.z1) + 0.02, BEAM.z1], m.ceiling);
  beam.name = 'ceiling-beam';
  ceiling.add(beam);

  const extras = new THREE.Group();
  extras.name = 'architecture';
  extras.add(windowStep(m), diningWindow(m));
  // facade: balcony door, fixed pier, triple window; dining side: two leaves and a fixed light
  walls[0].group.add(glazing(m, WALLS[0], ([[0.16, 0.87], [1.01, 1.81], [1.81, 2.61], [2.61, 3.34]] as [number, number][]).map(([a, b]): [number, number] => [a - 0.35 - TERRACE_W_X, b - 0.35 - TERRACE_W_X]), STEP.h, WINDOW.top, 'facade-windows'));
  walls[8].group.add(glazing(m, WALLS[8], [[0.12, FACADE_Z - DINING_N_Z - 0.83], [FACADE_Z - DINING_N_Z - 0.83, FACADE_Z - DINING_N_Z - 0.12]], STEP.h, WINDOW.top, 'terrace-door'));
  // outside views hide with the wall they are seen through (dollhouse cutaway)
  walls[0].group.add(terrace(m));
  if (!opts.withHallway) walls[2].group.add(hallway(m));
  // door leaf belongs to the west wall so the cutaway hides it with that wall
  walls[3].group.add(doorLeaf(m), wallDevices(m));
  // living-room radiator under the travel poster, east wall north end (photos 4, 120)
  walls[1].group.add(radiator(m, EAST_X - 0.06, -0.85, -Math.PI / 2, 0.75, 0.55));
  // east-wall piers, positions and widths from the floor plan (from the south wall: 1.36 clear,
  // pier 26, 1.355 clear, pier 25.5); depths from the mesh (13 and 17.5 cm; photos 6, 52, 150)
  const pier = (z0: number, z1: number, depth: number) => {
    const face = EAST_X - depth;
    walls[1].group.add(boxSpan([face, 0, z0], [EAST_X + 0.01, ceilingAt(z1), z1], m.wall), boxSpan([face - 0.006, 0, z0 - 0.006], [face, 0.06, z1 + 0.006], m.skirting));
  };
  pier(3.55 - 3.23, 3.55 - 2.975, 0.13); // behind the sofa arm
  pier(3.55 - 1.62, 3.55 - 1.36, 0.175); // behind the sofa
  // shallow 5 cm step continuing south from the second pier (mesh face 7 cm off the wall)
  walls[1].group.add(boxSpan([EAST_X - 0.07, 0, 3.55 - 1.36], [EAST_X + 0.01, ceilingAt(3.55 - 0.86), 3.55 - 0.86], m.wall), boxSpan([EAST_X - 0.076, 0, 3.55 - 1.36], [EAST_X - 0.07, 0.06, 3.55 - 0.854], m.skirting));

  return { walls, floor, ceiling, extras };
}
