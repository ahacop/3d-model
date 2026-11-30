import * as THREE from 'three';
import { box, boxSpan, mesh, type V3 } from '../../packages/room-runtime/helpers';
import { textured } from '../../packages/room-runtime/materials';
import type { BuiltRoom, RoomModule } from '../../packages/room-runtime/types';
import { buildLivingRoom } from '../living-room';
import { BEAM, ceilingAt, onWall, WALLS } from '../living-room/shell';

/**
 * The living room with the planned BoConcept TV wall instead of today's media console,
 * pedestal TV and oak wall shelving. Everything is hung on the west (TV) wall, in that wall's
 * frame: x = u along the wall (u = 3.55 − z, so +x runs toward the kitchen end, which is the
 * viewer's right when facing the wall), y up, z out of the wall.
 *
 * Catalogue sizes (BoConcept print spec pages; LG UK/CA spec pages):
 *   Lugano 192 wall cabinet, drop-down doors 192 × 38.5 × 35.5 cm   (quote os-336647-2: carcass 2160, 192 × 38.5 × 33.5,
 *                                                                    plus drop-down doors 8830 75.5 × 37 × 2 left and 8840 114 × 37 × 2 right)
 *   Lugano 77 wall cabinet, drop-down door    77 × 38.5 × 35.5 cm   (380AE00)
 *   Lugano vertical wall cabinet            38.5 × 154 × 35.5 cm    (3802600)
 *   Como wall system 1120                   51.5 × 154 × 22 cm      (3401120, 0008 matt ash grey)
 *   Lugano finish: natural (light) oak veneer, or dark oak (0702) in the dark-oak room; Como matt ash grey
 *   LG OLED65C22LB                         144.1 × 82.6 × 4.5 cm, VESA 300 × 200; 88 cm tall on its 47 × 23 cm stand
 * All outer sizes re-checked against boconcept.com/en-gb and lg.com (OLED65C2) on 2026-11-29.
 * The Como's shelves and dividers are traced from BoConcept's product image (±1 cm).
 * The 192's door split (75.5 left, 114 right) is from the BoConcept quote of 2026-11-30.
 * Not published, so modeled as a best guess: one flap on the 77, one side-hung door on the vertical, panel thickness;
 * the grey interiors, the 192's divider at the door seam and the vertical's four shelves are read off BoConcept's render.
 * Click a Lugano to open or shut its doors; `?doors=open` starts them all open.
 *
 * Constraints on this wall (measured): the room door rests along the wall from the south corner
 * to 2.98 m from the kitchen-end edge when open (wall length 3.86 m from the floor plan); outlet and phone jack at 22.5–32 cm and the
 * light switch at 98.5–121 cm, all 20–48 cm from the kitchen end (covered, with cut-outs);
 * ceiling beam 2.41 m over z −0.56…−0.13; ceiling about 2.49 m beside it.
 */

/**
 * The run sits at the kitchen end of the wall, stopping 8 cm past the outlets and covering the outlets and the light switch (the
 * backs get cut-outs), well clear of the open room door. The Lugano vertical then hangs under
 * the 2.41 m ceiling beam, so the run is mounted low. Override in the URL to try alternatives:
 * `?room=living-room-plan&bottom=0.25&gap=0.1&tv=1.4&pastOutlet=0.08` (metres; tv = TV centre as
 * room z; pastOutlet = how far the run extends past the outlet toward the kitchen end).
 */
const query = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
const num = (key: string, fallback: number) => (query.has(key) && Number.isFinite(Number(query.get(key))) ? Number(query.get(key)) : fallback);
const PLAN = {
  /** kitchen-side end of the run (u): 8 cm past the double outlet's right edge (20 cm from the wall end) */
  runEnd: WALLS[3].length - 0.2 + num('pastOutlet', 0.08),
  /** bottom of the horizontal Luganos: 20 cm hides the outlets (22.5–32 cm) behind the 77 */
  bottom: num('bottom', 0.2),
  /** gap between the horizontal run and the Como / vertical hung above it */
  gap: num('gap', 0.08),
  /** TV centre along the wall (room z): centred on the open stretch of the 192 beside the Como */
  tvZ: num('tv', NaN),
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

/**
 * Oak veneer from the shared oak grain image, re-graded with a canvas filter so the finish can be
 * lighter or darker than the floor (a colour tint can only darken a texture). Called after the
 * base room has preloaded its textures.
 */
function gradedOak(filter: string, tint: THREE.ColorRepresentation, roughness: number) {
  const mat = textured({ color: tint, set: 'oak', repeat: 1.2, roughness });
  const src = mat.map!;
  const img = src.image as HTMLImageElement | ImageBitmap;
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = filter;
  ctx.drawImage(img as CanvasImageSource, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.copy(src.repeat);
  map.anisotropy = src.anisotropy;
  mat.map = map;
  return mat;
}

/** Lugano veneer finishes. Natural oak: pale beige, lighter than the floor. Dark oak (0702): deep brown with visible grain. */
const FINISHES = {
  natural: { veneer: 'brightness(1.36) saturate(0.62) contrast(0.85)', tint: '#fff8ea', shadow: '#9c958c', roughness: 0.62 },
  dark: { veneer: 'brightness(0.5) saturate(0.75) contrast(1.15)', tint: '#e6ddd6', shadow: '#7d746c', roughness: 0.55 },
};
type Finish = keyof typeof FINISHES;

function materials(finish: Finish) {
  const f = FINISHES[finish];
  return {
    // matt ash grey lacquer (BoConcept finish 0008): light warm grey, low sheen
    ash: new THREE.MeshStandardMaterial({ color: '#a9a59c', roughness: 0.72 }),
    ashShadow: new THREE.MeshStandardMaterial({ color: '#6f6b64', roughness: 0.8 }),
    // Lugano oak veneer, matt lacquered (finish chosen per plan room)
    oak: gradedOak(f.veneer, f.tint, f.roughness),
    oakShadow: gradedOak(f.veneer, f.shadow, f.roughness + 0.08),
    // light grey interior lining, as in BoConcept's render
    interior: new THREE.MeshStandardMaterial({ color: '#c4c4c0', roughness: 0.7 }),
    // silver edges, stand and back (brushed aluminium look); black bezel around the screen
    tvFrame: new THREE.MeshStandardMaterial({ color: '#c4c6c9', roughness: 0.3, metalness: 0.85 }),
    tvBack: new THREE.MeshStandardMaterial({ color: '#b3b5b8', roughness: 0.45, metalness: 0.6 }),
    tvBezel: new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.4, metalness: 0.3 }),
    tvGlass: new THREE.MeshPhysicalMaterial({ color: '#08090b', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }),
    bookA: new THREE.MeshStandardMaterial({ color: '#e9e4d8', roughness: 0.8 }),
    bookB: new THREE.MeshStandardMaterial({ color: '#2d3a4a', roughness: 0.8 }),
    bookC: new THREE.MeshStandardMaterial({ color: '#9b4b3a', roughness: 0.8 }),
    pot: new THREE.MeshStandardMaterial({ color: '#2a3140', roughness: 0.4 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#4f6b3a', roughness: 0.85, flatShading: true }),
  };
}
type PlanMats = ReturnType<typeof materials>;

/**
 * Wall-hung Lugano: carcass plus bevelled fronts; `fronts` are widths left → right. Inside it is
 * lined light grey (as in BoConcept's render), with a divider behind each door seam on the
 * horizontals and `shelves` evenly spaced shelves in the vertical. The fronts hang on hinges:
 * drop-down flaps hinge on their bottom edge, the vertical's door on its left edge. Clicking the
 * cabinet in the viewer swings them open or shut (see `hinged`).
 */
function lugano(name: string, w: number, h: number, fronts: number[], m: PlanMats, vertical = false, shelves = 0) {
  const g = new THREE.Group();
  g.name = name;
  const T = 0.019, F = 0.019, reveal = 0.003, L = 0.001;
  // carcass: top, bottom, sides, back (the fronts close the box)
  const d = LUGANO_D - F;
  g.add(boxSpan([0, 0, 0], [w, T, d], m.oak), boxSpan([0, h - T, 0], [w, h, d], m.oak));
  g.add(boxSpan([0, 0, 0], [T, h, d], m.oak), boxSpan([w - T, 0, 0], [w, h, d], m.oak));
  g.add(boxSpan([T, T, 0], [w - T, h - T, 0.008], m.oakShadow));
  // grey lining, set back 2 mm so the oak board edges still frame the opening
  const front = d - 0.002;
  g.add(boxSpan([T, T, 0.008], [w - T, T + L, front], m.interior), boxSpan([T, h - T - L, 0.008], [w - T, h - T, front], m.interior));
  g.add(boxSpan([T, T, 0.008], [T + L, h - T, front], m.interior), boxSpan([w - T - L, T, 0.008], [w - T, h - T, front], m.interior));
  g.add(boxSpan([T, T, 0.008], [w - T, h - T, 0.008 + L], m.interior));
  if (!vertical) {
    let seam = 0;
    for (const fw of fronts.slice(0, -1)) {
      seam += fw;
      g.add(boxSpan([seam - T / 2, T, 0.008], [seam + T / 2, h - T, front], m.interior));
    }
  }
  for (let i = 1; i <= shelves; i++) {
    const y = T + (h - 2 * T) * i / (shelves + 1);
    g.add(boxSpan([T, y - T / 2, 0.008], [w - T, y + T / 2, front], m.interior));
  }
  // fronts with a hairline reveal between them, each on its hinge
  const hinges: Hinge[] = [];
  let x = 0;
  for (const fw of fronts) {
    const f = bevelSlab(fw - reveal, h - reveal, F, 0.004, m.oak);
    // veneer grain runs along the long side: lengthwise on the flaps, upright on the tall door
    if (!vertical) {
      const uv = f.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, uv.getY(i), u); }
    }
    const pivot = new THREE.Group();
    pivot.name = `${name}-door`;
    if (vertical) {
      // side-hung on the left edge, swinging out toward the room (stops at 90°, clear of the Como)
      pivot.position.set(x + reveal / 2, h / 2, d);
      f.position.set((fw - reveal) / 2, 0, 0);
      hinges.push({ pivot, axis: 'y', open: -Math.PI / 2 });
    } else {
      // drop-down flap hinged on its bottom edge, resting just past horizontal
      pivot.position.set(x + fw / 2, reveal / 2, d);
      f.position.set(0, (h - reveal) / 2, 0);
      hinges.push({ pivot, axis: 'x', open: Math.PI * 0.52 });
    }
    pivot.add(f);
    g.add(pivot);
    x += fw;
  }
  // handle-less: the bevel is the grip; a faint shadow line where the flap meets the carcass
  if (!vertical) g.add(box([w - 0.01, 0.002, 0.002], [w / 2, h - 0.004, LUGANO_D - 0.001], m.oakShadow));
  hinged(g, hinges);
  return g;
}

type Hinge = { pivot: THREE.Object3D; axis: 'x' | 'y'; open: number };
/** `?doors=open` starts every Lugano with its doors open (like BoConcept's render) */
const DOORS_OPEN = query.get('doors') === 'open';

/**
 * Makes a cabinet clickable in the viewer: its meshes stay out of the static batching
 * (`noMerge`) and `userData.onClick` eases the doors open or shut over 0.45 s.
 */
function hinged(cabinet: THREE.Object3D, hinges: Hinge[]) {
  let t = DOORS_OPEN ? 1 : 0, target = t, frame = 0;
  const pose = () => {
    const e = t * t * (3 - 2 * t);
    for (const h of hinges) h.pivot.rotation[h.axis] = h.open * e;
  };
  pose();
  cabinet.userData.noMerge = true;
  cabinet.userData.onClick = ({ redraw }: { redraw: () => void }) => {
    target = target ? 0 : 1;
    cancelAnimationFrame(frame);
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      t = target ? Math.min(1, t + dt / 0.45) : Math.max(0, t - dt / 0.45);
      pose();
      redraw();
      if (t !== target) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
}

/**
 * Como wall system 1120: 51.5 × 154 × 22 cm, matt ash grey. Traced from BoConcept's straight-on
 * product image (scaled to the published 51.5 × 154, so ±1 cm): a back panel, full-width shelves
 * with open ends (no side walls), no top board (the top dividers run up to the top edge), and
 * 2–3 vertical dividers per compartment in a pattern that repeats.
 */
function como(m: PlanMats) {
  const g = new THREE.Group();
  g.name = 'como-1120';
  const W = 0.515, H = TALL_H, D = 0.22, T = 0.013, BACK = 0.008;
  // back panel, a hair narrower than the shelves
  g.add(boxSpan([0.004, 0, 0], [W - 0.004, H, BACK], m.ash));
  // shelf centres from the floor of the unit (the lowest one is the bottom board)
  const shelves = [T / 2, 0.335, 0.595, 0.755, 1.045, 1.37];
  for (const y of shelves) g.add(boxSpan([0, y - T / 2, 0], [W, y + T / 2, D], m.ash));
  // divider centres (from the left edge) for each compartment, bottom to top
  const dividers = [
    [0.095, 0.353],
    [0.192, 0.385, 0.451],
    [0.095, 0.418],
    [0.064, 0.386],
    [0.095, 0.353],
    [0.192, 0.385, 0.451],
  ];
  const tops = [...shelves.slice(1).map((y) => y - T / 2), H];
  dividers.forEach((xs, r) => {
    const y0 = shelves[r] + T / 2, y1 = tops[r];
    for (const x of xs) g.add(boxSpan([x - T / 2, y0, BACK], [x + T / 2, y1, D], m.ash));
  });
  // a few books and a plant
  const books = (x0: number, y0: number, n: number) => {
    let x = x0;
    for (let i = 0; i < n; i++) {
      const bw = 0.018 + (i % 3) * 0.006, bh = 0.17 + ((i * 37) % 5) * 0.012;
      g.add(box([bw, bh, 0.15], [x + bw / 2, y0 + bh / 2, 0.09], [m.bookA, m.bookB, m.bookC][i % 3]));
      x += bw + 0.002;
    }
  };
  books(0.11, shelves[4] + T / 2, 7); // 31 cm compartment, between the 9.5 and 35.3 cm dividers
  books(0.11, shelves[0] + T / 2, 6); // bottom compartment
  const potY = shelves[3] + T / 2; // 28 cm compartment, between the 6.4 and 38.6 cm dividers
  const pot = mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 20), m.pot);
  pot.position.set(0.225, potY + 0.05, 0.11);
  const leaves = mesh(new THREE.IcosahedronGeometry(0.075, 1), m.leaf);
  leaves.position.set(0.225, potY + 0.16, 0.11);
  g.add(pot, leaves);
  return g;
}

/**
 * LG OLED65C22LB on its own pedestal stand, standing on the Lugano: panel 144.1 × 82.6 cm,
 * 88 cm tall with the stand (so the panel's bottom edge is 5.4 cm up), stand base 47 × 23 cm.
 * Built with its origin at the stand's centre on the surface, screen facing +z.
 */
function lgC2(m: PlanMats) {
  const g = new THREE.Group();
  g.name = 'lg-oled65c2';
  const W = 1.441, H = 0.826, PANEL = 0.006, DEPTH = 0.0451, LIFT = 0.054;
  const back = -DEPTH / 2; // panel centred over the stand
  // rear housing (electronics), lower ~60% of the back, inset from the sides
  g.add(boxSpan([-W / 2 + 0.12, LIFT + 0.05, back], [W / 2 - 0.12, LIFT + H * 0.62, back + DEPTH - PANEL], m.tvBack));
  g.add(boxSpan([-W / 2, LIFT, back + DEPTH - PANEL], [W / 2, LIFT + H, back + DEPTH], m.tvFrame));
  // black bezel across the whole front (the silver only shows on the edges, back and stand)
  const bezel = mesh(new THREE.PlaneGeometry(W, H), m.tvBezel);
  bezel.position.set(0, LIFT + H / 2, back + DEPTH + 0.0002);
  bezel.castShadow = false;
  g.add(bezel);
  // glass: borders about 6 mm at the sides and top, slightly more at the bottom
  const glass = mesh(new THREE.PlaneGeometry(W - 0.012, H - 0.016), m.tvGlass);
  glass.position.set(0, LIFT + H / 2 + 0.002, back + DEPTH + 0.0005);
  glass.castShadow = false;
  g.add(glass);
  // pedestal: low rounded base plate and a short neck into the rear housing
  const base = mesh(new THREE.BoxGeometry(0.47, 0.012, 0.23), m.tvFrame);
  base.position.set(0, 0.006, 0);
  g.add(base, boxSpan([-0.09, 0.012, back + 0.004], [0.09, LIFT + 0.12, back + 0.03], m.tvBack));
  return g;
}

/** Fit check against the ceiling, the beam, the door and the outlets/switch */
function fitReport(tvTop: number) {
  const west = WALLS[3];
  const zAt = (u: number) => west.origin.z + west.u.z * u;
  const tallLeft = PLAN.runEnd - 0.385 - 0.515, tallTop = PLAN.bottom + LUGANO_H + PLAN.gap + TALL_H;
  const [za, zb] = [zAt(PLAN.runEnd), zAt(tallLeft)];
  const underBeam = za < BEAM.z1 && zb > BEAM.z0;
  const ceiling = Math.min(ceilingAt(za), ceilingAt(zb), underBeam ? BEAM.bottom : Infinity);
  const runStartZ = zAt(PLAN.runEnd - 1.92 - 0.77);
  // the fully open 87 cm door's edge lies 0.88 m from the south wall (as modeled); with the plan's
  // 3.86 m wall that is 2.98 m from the kitchen end (a slack tape read 3.03 m)
  const doorRest = 3.55 - 0.88;
  // outlets 22.5–32 cm up and the switch plate 98.5–121 cm up, both 20–48 cm from the wall end
  const devRight = west.length - 0.2, switchLeft = west.length - 0.28;
  const outletsHidden = PLAN.runEnd >= devRight && PLAN.bottom <= 0.225 && PLAN.bottom + LUGANO_H >= 0.32;
  const tallBottom = PLAN.bottom + LUGANO_H + PLAN.gap;
  const switchHidden = PLAN.runEnd >= devRight && tallLeft <= switchLeft && tallBottom <= 0.985 && tallBottom + TALL_H >= 1.21;
  return { tallTop, ceiling, clearance: ceiling - tallTop, underBeam, doorGap: doorRest - runStartZ, outletsHidden, switchHidden, tvTop };
}

async function buildPlan(finish: Finish): Promise<BuiltRoom> {
  const room = await buildLivingRoom();
  // today's TV wall goes: media console, pedestal TV, oak shelving with its props, the tray
  // table that would sit under the new run, and the dog print the tall pieces now cover
  for (const name of ['media-console', 'television', 'wall-shelving', 'tray-table']) {
    const obj = room.group.getObjectByName(name);
    obj?.parent?.remove(obj);
  }
  room.walls[3].group.children.filter((o) => o.name === 'frame').forEach((o) => room.walls[3].group.remove(o));
  room.lights.children.filter((l) => l instanceof THREE.PointLight && l.color.getHexString() === '8fb4ff').forEach((l) => room.lights.remove(l));

  const m = materials(finish);
  const plan = new THREE.Group();
  plan.name = 'tv-wall-plan';
  const u77 = PLAN.runEnd - 0.77, u192 = u77 - 1.92;
  // quoted doors are 75.5 and 114 wide; the 2.5 cm left over in the 192 goes to the reveals, split evenly
  const l192 = lugano('lugano-192', 1.92, LUGANO_H, [0.7675, 1.1525], m);
  l192.position.set(u192, PLAN.bottom, 0);
  const l77 = lugano('lugano-77', 0.77, LUGANO_H, [0.77], m);
  l77.position.set(u77, PLAN.bottom, 0);
  const tallY = PLAN.bottom + LUGANO_H + PLAN.gap;
  // shelf count read off BoConcept's render (five equal compartments)
  const vert = lugano('lugano-vertical', 0.385, TALL_H, [0.385], m, true, 4);
  vert.position.set(PLAN.runEnd - 0.385, tallY, 0);
  const shelf = como(m);
  shelf.position.set(PLAN.runEnd - 0.385 - 0.515, tallY, 0);
  // TV stands on the 192, centred on the stretch between the Como and the run's far end
  const comoEdge = PLAN.runEnd - 0.385 - 0.515;
  const tvU = Number.isFinite(PLAN.tvZ) ? 3.55 - PLAN.tvZ : (u192 + comoEdge) / 2;
  const tv = lgC2(m);
  tv.position.set(tvU, PLAN.bottom + LUGANO_H, 0.17);
  plan.add(l192, l77, vert, shelf, tv);
  plan.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const west = room.walls[3];
  west.group.add(onWall(plan, west.def, 0, 0, 0.001));

  const fit = fitReport(PLAN.bottom + LUGANO_H + 0.88);
  const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
  const note = [
    `TV-wall plan (run bottom ${cm(PLAN.bottom)}, gap ${cm(PLAN.gap)}).`,
    `Como and Lugano vertical top at ${cm(fit.tallTop)}; ceiling there ${cm(fit.ceiling)}${fit.underBeam ? ' (under the beam)' : ''}: ${fit.clearance > 0 ? `${cm(fit.clearance)} to spare` : `${cm(-fit.clearance)} TOO TALL`}.`,
    `Run ends ${cm(fit.doorGap)} short of the open door.`,
    `Outlets ${fit.outletsHidden ? 'behind the Lugano 77' : 'not fully covered'}; light switch ${fit.switchHidden ? 'behind the Lugano vertical / Como' : 'not fully covered'} (cut-outs in the backs).`,
    `TV top with stand ${cm(fit.tvTop)}.`,
  ].join(' ');
  console.info(note);

  const z = (u: number) => 3.55 - u;
  const layout = room.layout ? {
    ...room.layout,
    note,
    objects: [
      ...room.layout.objects.filter((o) => !(o.category === 'storage' && o.center[0] < -0.2 && o.center[2] > 0) && o.category !== 'television'),
      { category: 'storage', center: [-1.06 + LUGANO_D / 2, PLAN.bottom + LUGANO_H / 2, z(u192 + 1.345)] as V3, size: [2.69, LUGANO_H, LUGANO_D] as V3, rotY: Math.PI / 2 },
      { category: 'storage', center: [-1.06 + LUGANO_D / 2, tallY + TALL_H / 2, z(PLAN.runEnd - 0.45)] as V3, size: [0.9, TALL_H, LUGANO_D] as V3, rotY: Math.PI / 2 },
      { category: 'television', center: [-1.06 + 0.17, tv.position.y + 0.054 + 0.413, z(tvU)] as V3, size: [1.441, 0.826, 0.045] as V3, rotY: Math.PI / 2 },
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

export const livingRoomPlan: RoomModule = { id: 'living-room-plan', label: 'Living room · TV wall plan', build: () => buildPlan('natural') };
export const livingRoomPlanDark: RoomModule = { id: 'living-room-plan-dark', label: 'Living room · TV wall plan · dark oak', build: () => buildPlan('dark') };
