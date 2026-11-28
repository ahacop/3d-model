import * as THREE from 'three';
import { box, boxSpan, mesh, type V3 } from '../../packages/room-runtime/helpers';
import type { BuiltRoom, RoomModule } from '../../packages/room-runtime/types';
import { buildLivingRoom } from '../living-room';
import { BEAM, ceilingAt, DOOR, onWall, WALLS } from '../living-room/shell';

/**
 * The living room with the planned BoConcept TV wall instead of today's media console,
 * pedestal TV and oak wall shelving. Everything is hung on the west (TV) wall, in that wall's
 * frame: x = u along the wall (u = 3.55 − z, so +x runs toward the kitchen end, which is the
 * viewer's right when facing the wall), y up, z out of the wall.
 *
 * Catalogue sizes (BoConcept print spec pages; LG UK/CA spec pages):
 *   Lugano 192 wall cabinet, flip-up doors   192 × 38.5 × 35.5 cm   (380AH00)
 *   Lugano 77 wall cabinet                    77 × 38.5 × 35.5 cm   (380AE00)
 *   Lugano vertical wall cabinet            38.5 × 154 × 35.5 cm    (3802600)
 *   Como wall system 1120                   51.5 × 154 × 22 cm      (3401120, 0008 matt ash grey)
 *   LG OLED65C22LB                         144.1 × 82.6 × 4.5 cm, VESA 300 × 200
 * Not published, so modeled as a best guess: the Como's divider pattern, the Lugano door split
 * (two flaps on the 192, one on the 77, one side-hung door on the vertical), panel thickness.
 *
 * Constraints on this wall (measured): usable length runs from the light switch (plate at
 * u 3.72–3.80, 98.5–121 cm up) to where the room door rests when open (z ≈ 2.72, hinge 20 cm
 * off the wall); outlet and phone jack at 22.5–32 cm up near the kitchen end; ceiling beam
 * 2.41 m over z −0.56…−0.13; ceiling about 2.49 m elsewhere at this end.
 */

const PLAN = {
  /** kitchen-side end of the horizontal run (u); 15 cm clear of the light switch */
  runEnd: 3.57,
  /** bottom of the horizontal Luganos above the floor: clears the plugged outlets (top 32 cm) */
  bottom: 0.4,
  /** gap between the horizontal run and the Como / vertical hung above it */
  gap: 0.08,
  /** gap between the run's top and the TV's bottom edge */
  tvGap: 0.08,
};
const LUGANO_H = 0.385, LUGANO_D = 0.355, TALL_H = 1.54;

/** Bevelled front: a slab with 45° chamfers on every edge (the Lugano fronts have bevelled edges) */
function bevelSlab(w: number, h: number, t: number, bevel: number, mat: THREE.Material) {
  const shape = new THREE.Shape();
  const a = w / 2 - bevel, b = h / 2 - bevel;
  shape.moveTo(-a, -b); shape.lineTo(a, -b); shape.lineTo(a, b); shape.lineTo(-a, b); shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: t - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, bevel); // back face at z = 0
  return mesh(g, mat);
}

function materials() {
  return {
    // matt ash grey lacquer (BoConcept finish 0008): light warm grey, low sheen
    ash: new THREE.MeshStandardMaterial({ color: '#a9a59c', roughness: 0.72 }),
    ashShadow: new THREE.MeshStandardMaterial({ color: '#6f6b64', roughness: 0.8 }),
    tvFrame: new THREE.MeshStandardMaterial({ color: '#4a4b4e', roughness: 0.35, metalness: 0.7 }),
    tvBack: new THREE.MeshStandardMaterial({ color: '#3a3b3e', roughness: 0.6, metalness: 0.2 }),
    tvGlass: new THREE.MeshPhysicalMaterial({ color: '#08090b', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }),
    bracket: new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.5, metalness: 0.6 }),
    bookA: new THREE.MeshStandardMaterial({ color: '#e9e4d8', roughness: 0.8 }),
    bookB: new THREE.MeshStandardMaterial({ color: '#2d3a4a', roughness: 0.8 }),
    bookC: new THREE.MeshStandardMaterial({ color: '#9b4b3a', roughness: 0.8 }),
    pot: new THREE.MeshStandardMaterial({ color: '#2a3140', roughness: 0.4 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#4f6b3a', roughness: 0.85, flatShading: true }),
  };
}
type PlanMats = ReturnType<typeof materials>;

/** Wall-hung Lugano: carcass plus bevelled fronts; `fronts` are widths left → right */
function lugano(name: string, w: number, h: number, fronts: number[], m: PlanMats, vertical = false) {
  const g = new THREE.Group();
  g.name = name;
  const T = 0.019, F = 0.019, reveal = 0.003;
  // carcass: top, bottom, sides, back (the fronts close the box)
  const d = LUGANO_D - F;
  g.add(boxSpan([0, 0, 0], [w, T, d], m.ash), boxSpan([0, h - T, 0], [w, h, d], m.ash));
  g.add(boxSpan([0, 0, 0], [T, h, d], m.ash), boxSpan([w - T, 0, 0], [w, h, d], m.ash));
  g.add(boxSpan([T, T, 0], [w - T, h - T, 0.008], m.ashShadow));
  // fronts with a hairline reveal between them
  let x = 0;
  for (const fw of fronts) {
    const f = bevelSlab(fw - reveal, h - reveal, F, 0.004, m.ash);
    f.position.set(x + fw / 2, h / 2, d);
    g.add(f);
    x += fw;
  }
  // handle-less: the bevel is the grip; a faint shadow line where the flap meets the carcass
  if (!vertical) g.add(box([w - 0.01, 0.002, 0.002], [w / 2, h - 0.004, LUGANO_D - 0.001], m.ashShadow));
  return g;
}

/**
 * Como wall system 1120: open, geometric shelving 51.5 × 154 × 22, no back. The real divider
 * layout is not published; this is a plausible asymmetric grid on the 154 cm / 25.7 cm module.
 */
function como(m: PlanMats) {
  const g = new THREE.Group();
  g.name = 'como-1120';
  const W = 0.515, H = TALL_H, D = 0.22, T = 0.016;
  g.add(boxSpan([0, 0, 0], [W, T, D], m.ash), boxSpan([0, H - T, 0], [W, H, D], m.ash));
  g.add(boxSpan([0, 0, 0], [T, H, D], m.ash), boxSpan([W - T, 0, 0], [W, H, D], m.ash));
  const rows = 6, rh = (H - T) / rows;
  // divider position per row (fraction of the width), alternating to read as "geometric"
  const split = [0.62, 0.35, 0.7, 0.42, 0.6, 0.33];
  for (let r = 0; r < rows; r++) {
    const y0 = T + r * rh;
    if (r > 0) g.add(boxSpan([T, y0 - T, 0], [W - T, y0, D], m.ash));
    const xs = T + split[r] * (W - 2 * T);
    g.add(boxSpan([xs - T / 2, y0, 0], [xs + T / 2, y0 + rh - T, D], m.ash));
  }
  // a few books and a plant, as in the reference picture
  const books = (x0: number, y0: number, n: number) => {
    let x = x0;
    for (let i = 0; i < n; i++) {
      const bw = 0.018 + (i % 3) * 0.006, bh = 0.17 + ((i * 37) % 5) * 0.012;
      g.add(box([bw, bh, 0.15], [x + bw / 2, y0 + bh / 2, 0.09], [m.bookA, m.bookB, m.bookC][i % 3]));
      x += bw + 0.002;
    }
  };
  books(T + 0.01, T + 4 * rh, 7);
  books(W * 0.45, T + 1 * rh, 6);
  const pot = mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 20), m.pot);
  pot.position.set(W * 0.75, T + 3 * rh + 0.05, 0.11);
  const leaves = mesh(new THREE.IcosahedronGeometry(0.075, 1), m.leaf);
  leaves.position.set(W * 0.75, T + 3 * rh + 0.16, 0.11);
  g.add(pot, leaves);
  return g;
}

/** LG OLED65C22LB on a flat wall bracket: thin panel, thicker rear housing over the lower part */
function lgC2(m: PlanMats) {
  const g = new THREE.Group();
  g.name = 'lg-oled65c2';
  const W = 1.441, H = 0.826, PANEL = 0.006, DEPTH = 0.0451, BRACKET = 0.03;
  // rear housing (electronics), lower ~60% of the back, inset from the sides
  g.add(boxSpan([0.12, 0.05, BRACKET], [W - 0.12, H * 0.62, BRACKET + DEPTH - PANEL], m.tvBack));
  g.add(boxSpan([0, 0, BRACKET + DEPTH - PANEL], [W, H, BRACKET + DEPTH], m.tvFrame));
  // glass: borders about 6 mm at the sides and top, slightly more at the bottom
  const glass = mesh(new THREE.PlaneGeometry(W - 0.012, H - 0.016), m.tvGlass);
  glass.position.set(W / 2, H / 2 + 0.002, BRACKET + DEPTH + 0.0005);
  glass.castShadow = false;
  g.add(glass);
  // wall plate and arms of a flat VESA 300 × 200 bracket (hidden behind the set)
  g.add(boxSpan([W / 2 - 0.2, H * 0.25, 0], [W / 2 + 0.2, H * 0.55, 0.008], m.bracket));
  for (const dx of [-0.15, 0.15]) g.add(boxSpan([W / 2 + dx - 0.015, H * 0.2, 0], [W / 2 + dx + 0.015, H * 0.6, BRACKET], m.bracket));
  return g;
}

/** Fit check against the ceiling, the beam, the switch and the door */
function fitReport() {
  const west = WALLS[3];
  const zAt = (u: number) => west.origin.z + west.u.z * u;
  const tallLeft = PLAN.runEnd - 0.385 - 0.515, tallTop = PLAN.bottom + LUGANO_H + PLAN.gap + TALL_H;
  const zs = [zAt(PLAN.runEnd), zAt(tallLeft)];
  const underBeam = zs.some((z) => z < BEAM.z1 && z > BEAM.z0);
  const ceiling = Math.min(...zs.map((z) => ceilingAt(z)), underBeam ? BEAM.bottom : Infinity);
  const runStartZ = zAt(PLAN.runEnd - 1.92 - 0.77);
  const doorRest = 3.55 - (DOOR.x1 - DOOR.x0); // the open door lies along the wall from the corner
  return {
    tallTop, ceiling, clearance: ceiling - tallTop, underBeam,
    switchGap: 3.72 - PLAN.runEnd,
    doorGap: doorRest - runStartZ,
  };
}

async function buildPlan(): Promise<BuiltRoom> {
  const room = await buildLivingRoom();
  // today's TV wall goes: media console, pedestal TV, oak shelving with its props, and the
  // tray table that would sit under the new run
  for (const name of ['media-console', 'television', 'wall-shelving', 'tray-table']) {
    const obj = room.group.getObjectByName(name);
    obj?.parent?.remove(obj);
  }
  room.lights.children.filter((l) => l instanceof THREE.PointLight && l.color.getHexString() === '8fb4ff').forEach((l) => room.lights.remove(l));

  const m = materials();
  const plan = new THREE.Group();
  plan.name = 'tv-wall-plan';
  const u77 = PLAN.runEnd - 0.77, u192 = u77 - 1.92;
  const l192 = lugano('lugano-192', 1.92, LUGANO_H, [0.96, 0.96], m);
  l192.position.set(u192, PLAN.bottom, 0);
  const l77 = lugano('lugano-77', 0.77, LUGANO_H, [0.77], m);
  l77.position.set(u77, PLAN.bottom, 0);
  const tallY = PLAN.bottom + LUGANO_H + PLAN.gap;
  const vert = lugano('lugano-vertical', 0.385, TALL_H, [0.385], m, true);
  vert.position.set(PLAN.runEnd - 0.385, tallY, 0);
  const shelf = como(m);
  shelf.position.set(PLAN.runEnd - 0.385 - 0.515, tallY, 0);
  const tv = lgC2(m);
  tv.position.set(u192 + 0.96 - 1.441 / 2, PLAN.bottom + LUGANO_H + PLAN.tvGap, 0);
  plan.add(l192, l77, vert, shelf, tv);
  plan.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const west = room.walls[3];
  west.group.add(onWall(plan, west.def, 0, 0, 0.001));

  const fit = fitReport();
  const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
  const note = `TV-wall plan. Como and Lugano vertical top at ${cm(fit.tallTop)}; ceiling there ${cm(fit.ceiling)}${fit.underBeam ? ' (under the beam)' : ''}: ${fit.clearance > 0 ? `${cm(fit.clearance)} to spare` : `${cm(-fit.clearance)} TOO TALL`}. Run ends ${cm(fit.switchGap)} short of the light switch and ${cm(fit.doorGap)} short of the open door.`;
  console.info(note);

  const z = (u: number) => 3.55 - u;
  const layout = room.layout ? {
    ...room.layout,
    note,
    objects: [
      ...room.layout.objects.filter((o) => !(o.category === 'storage' && o.center[0] < -0.2 && o.center[2] > 0) && o.category !== 'television'),
      { category: 'storage', center: [-1.06 + LUGANO_D / 2, PLAN.bottom + LUGANO_H / 2, z(u192 + 1.345)] as V3, size: [2.69, LUGANO_H, LUGANO_D] as V3, rotY: Math.PI / 2 },
      { category: 'storage', center: [-1.06 + LUGANO_D / 2, tallY + TALL_H / 2, z(PLAN.runEnd - 0.45)] as V3, size: [0.9, TALL_H, LUGANO_D] as V3, rotY: Math.PI / 2 },
      { category: 'television', center: [-1.0, tv.position.y + 0.413, z(u192 + 0.96)] as V3, size: [1.441, 0.826, 0.045] as V3, rotY: Math.PI / 2 },
    ],
  } : undefined;

  // walking: the old console/shelving footprint is free now; the new run (35.5 cm deep) blocks a strip
  const base = room.walkable;
  const freed = (x: number, zz: number) => x > -0.88 && x < 0 && zz > 0.1 && zz < 2.3;
  const blocked = (x: number, zz: number) => x < -1.06 + LUGANO_D + 0.28 && zz > z(PLAN.runEnd) - 0.1 && zz < z(u192) + 0.1;
  return {
    ...room,
    layout,
    walkable: (x, zz) => (base(x, zz) || freed(x, zz)) && !blocked(x, zz),
    camera: { orbit: [2.7, 1.75, 1.35], target: [-0.95, 1.15, 1.2], walk: [1.9, 1.15, 1.6], walkLook: [-1.0, 1.1, 1.3] },
  };
}

export const livingRoomPlan: RoomModule = { id: 'living-room-plan', label: 'Living room · TV wall plan', build: buildPlan };
