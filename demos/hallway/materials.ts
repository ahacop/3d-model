import * as THREE from 'three';
import { materials, textured } from '../../packages/room-runtime/materials';

/** Procedural canvas texture (no photo crops are redistributed). */
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Kilim runner (photos 16, 40, 56, 176): navy ground, a centre column of stepped diamonds in
 * red, orange and cream, edged by zigzag bands of red / orange / grey-green.
 * u runs across the runner (0.58 m), v along it (2.0 m); 2 px per cm.
 */
function runnerTexture() {
  const W = 116, H = 400;
  return canvas(W, H, (c) => {
    c.fillStyle = '#2c3350';
    c.fillRect(0, 0, W, H);
    const zig = (x0: number, x1: number, color: string, phase: number) => {
      c.fillStyle = color;
      c.beginPath();
      const step = 16;
      c.moveTo(x0, 0);
      for (let y = 0; y <= H; y += step) c.lineTo(((y / step + phase) % 2 === 0) ? x0 : x0 + (x1 - x0) * 0.45, y);
      for (let y = H; y >= 0; y -= step) c.lineTo(((y / step + phase) % 2 === 0) ? x1 - (x1 - x0) * 0.45 : x1, y);
      c.fill();
    };
    zig(6, 30, '#c8402e', 0);
    zig(W - 30, W - 6, '#c8402e', 1);
    zig(14, 24, '#e9853a', 1);
    zig(W - 24, W - 14, '#e9853a', 0);
    // centre column of nested diamonds
    const cx = W / 2;
    for (let y = 30; y < H; y += 56) {
      const ring = (r: number, color: string) => {
        c.fillStyle = color;
        c.beginPath(); c.moveTo(cx, y - r); c.lineTo(cx + r, y); c.lineTo(cx, y + r); c.lineTo(cx - r, y); c.fill();
      };
      ring(30, '#c8402e'); ring(23, '#e9853a'); ring(16, '#ece3d0'); ring(10, '#c8402e'); ring(5, '#ece3d0');
      c.fillStyle = '#6b7a6a';
      c.fillRect(cx - 3, y + 30, 6, 26 - 4);
    }
    // grey-green guard stripes and cream end bands
    c.fillStyle = '#6b7a6a';
    c.fillRect(32, 0, 3, H); c.fillRect(W - 35, 0, 3, H);
    c.fillStyle = '#ece3d0';
    c.fillRect(0, 0, W, 6); c.fillRect(0, H - 6, W, 6);
  });
}

/** Colors sampled from the evening photos, pulled back toward daylight albedo. */
function create() {
  const base = materials();
  const std = (color: THREE.ColorRepresentation, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  return {
    // warm white emulsion, the same paint as the living room (photos 0, 24, 104)
    wall: new THREE.MeshStandardMaterial({ color: '#f1ece6', roughness: 0.93, normalMap: base.wall.normalMap, normalScale: new THREE.Vector2(0.12, 0.12) }),
    trim: std('#f2eee6', 0.5),
    ceiling: std('#f3efea', 0.95),
    // oak strip parquet, continuous with the living room's (photos 16, 104, 112)
    floor: textured({ color: '#ffe3bd', set: 'oak', repeat: 0.6, roughness: 0.5 }),
    skirting: textured({ color: '#d9a46a', set: 'oak', repeat: 3, roughness: 0.6 }),
    doorPaint: std('#f1ebde', 0.45),
    brass: base.brass,
    windowFrame: std('#eeeae2', 0.5),
    nightSky: new THREE.MeshBasicMaterial({ color: '#1d2230' }),
    roomBeyond: std('#cfc8bd', 0.95),
    kitchenTile: std('#c9b9a2', 0.5),
    granite: std('#5a4640', 0.35),
    runner: std('#ffffff', 1, { map: runnerTexture() }),
    // olive coir-look mat by the stool (photos 64, 104, 112)
    mat: textured({ color: '#7d7a45', set: 'carpet', repeat: 6, roughness: 1 }),
    matBorder: std('#5c4a32', 1),
    whiteCabinet: std('#f4f2ee', 0.45),
    shadowGap: std('#c9c5bd', 0.6),
    teak: textured({ color: '#b46a38', set: 'oak', repeat: 2, roughness: 0.5 }),
    birch: textured({ color: '#e9cfa6', set: 'oak', repeat: 3, roughness: 0.6 }),
    basket: std('#1c1c1e', 0.85),
    potGrey: std('#9a9893', 0.6),
    plantGreen: std('#2f4a26', 0.7, { flatShading: true }),
    ceramicOrange: std('#c06a37', 0.5),
    pine: textured({ color: '#a66b3b', set: 'oak', repeat: 4, roughness: 0.6 }),
    frameBlack: std('#1a1a1a', 0.5),
    frameWood: textured({ color: '#b98a58', set: 'oak', repeat: 6, roughness: 0.6 }),
    mount: std('#f4f1ea', 0.9),
    // picture frames (photos 0, 81): slim blue-grey and pale wood in the gallery
    frameBlueGrey: std('#5f7380', 0.55),
    frameLight: textured({ color: '#e3c99c', set: 'oak', repeat: 6, roughness: 0.6 }),
    shade: new THREE.MeshStandardMaterial({ color: '#eadbbd', roughness: 0.95, emissive: '#ffcf8f', emissiveIntensity: 0.6, side: THREE.DoubleSide }),
    chrome: std('#d4d4d2', 0.2, { metalness: 1 }),
    blackMetal: std('#151515', 0.5, { metalness: 0.5 }),
    bulb: new THREE.MeshBasicMaterial({ color: '#fff1d6' }),
  };
}

let cached: ReturnType<typeof create> | undefined;
/** Call after loadTextures() has resolved. */
export function hallMaterials() {
  return (cached ??= create());
}
export type HallMats = ReturnType<typeof create>;
