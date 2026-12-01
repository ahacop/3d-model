import * as THREE from 'three';

/** Procedural canvas textures for the living room (no photo crops are redistributed). */
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * Black-and-cream jacquard throw on the chaise (photos 26, 28, 72): crosswise bands of
 * small geometric motifs (zigzags, diamonds, dots), mustard edge binding. Covers 1.2 m × 0.6 m once.
 */
export function throwPattern() {
  const W = 480, H = 1200; // 4 px per cm; v runs along the throw's length
  return canvas(W, H, (c) => {
    c.fillStyle = '#e7e2d6';
    c.fillRect(0, 0, W, H);
    const ink = '#2b2a29';
    let y = 24;
    let k = 0;
    while (y < H - 24) {
      const h = 40 + ((k * 37) % 50);
      c.fillStyle = ink;
      const kind = k % 4;
      if (kind === 0) for (let x = 0; x < W; x += 24) { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + 12, y); c.lineTo(x + 24, y + h); c.lineTo(x + 18, y + h); c.lineTo(x + 12, y + 14); c.lineTo(x + 6, y + h); c.fill(); }
      else if (kind === 1) for (let x = 6; x < W; x += 20) for (let yy = y + 6; yy < y + h; yy += 14) c.fillRect(x, yy, 7, 7);
      else if (kind === 2) for (let x = 0; x < W; x += 32) { c.beginPath(); c.moveTo(x + 16, y + 2); c.lineTo(x + 30, y + h / 2); c.lineTo(x + 16, y + h - 2); c.lineTo(x + 2, y + h / 2); c.fill(); c.fillStyle = '#e7e2d6'; c.fillRect(x + 13, y + h / 2 - 3, 6, 6); c.fillStyle = ink; }
      else c.fillRect(0, y + h / 2 - 5, W, 10);
      y += h + 14 + (k % 3) * 8;
      k++;
    }
    c.fillStyle = '#c9a03c';
    c.fillRect(0, 0, W, 12); c.fillRect(0, H - 12, W, 12); c.fillRect(0, 0, 10, H); c.fillRect(W - 10, 0, 10, H);
  }, false);
}

/** Seeded random, so every build draws the same grain. */
export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Flat-woven navy/white striped rug (top view and photos 70, 150): five 0.5 m columns
 * of crosswise stripes, alternate columns shifted half a stripe, so the bands step.
 * The texture covers the whole rug (2.5 × 3.5 m) once.
 */
export function rugTexture() {
  const W = 1000, H = 1400; // 4 px per cm
  return canvas(W, H, (c) => {
    c.fillStyle = '#ecebe6';
    c.fillRect(0, 0, W, H);
    const period = 0.116 * 400, dark = period * 0.5;
    const r = rng(7);
    for (let col = 0; col < 5; col++) {
      const x0 = col * 200, shift = col % 2 ? period / 2 : 0;
      for (let y = -period + shift; y < H; y += period) {
        c.fillStyle = '#272d3c';
        c.fillRect(x0, y, 200, dark);
      }
      // woven texture: faint warp lines
      for (let x = x0; x < x0 + 200; x += 3) {
        c.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`;
        c.fillRect(x, 0, 1, H);
      }
    }
    // binding along the long edges
    c.fillStyle = '#272d3c';
    c.fillRect(0, 0, 6, H);
    c.fillRect(W - 6, 0, 6, H);
  }, false);
}

/** Beige sintered-stone tabletop with soft brown veining (photos 38, 42, 74). */
export function marbleTexture() {
  return canvas(512, 512, (c) => {
    const g = c.createRadialGradient(256, 256, 20, 256, 256, 300);
    g.addColorStop(0, '#cdb9a0');
    g.addColorStop(1, '#b59a7c');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    const r = rng(11);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(${90 + r() * 40},${60 + r() * 30},${40 + r() * 20},${0.15 + r() * 0.3})`;
      c.lineWidth = 1 + r() * 5;
      c.beginPath();
      let x = r() * 512, y = r() * 512;
      c.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (r() - 0.3) * 120; y += (r() - 0.5) * 90; c.lineTo(x, y); }
      c.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = `rgba(255,245,230,${r() * 0.12})`;
      c.fillRect(r() * 512, r() * 512, 2, 2);
    }
  });
}

/** Black pendant drum: punched pattern of small holes (photos 2, 4), as an alpha map. */
export function perforationAlpha() {
  return canvas(512, 256, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#000';
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 40; col++) {
        const x = col * 12.8 + (row % 2 ? 6.4 : 0) + 3, y = row * 16 + 8;
        const big = (row + col) % 4 === 0;
        c.beginPath();
        c.arc(x, y, big ? 3.2 : 2, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
}

/** Television picture: a generic evening newscast set in blues. */
export function screenTexture() {
  return canvas(512, 288, (c) => {
    const g = c.createLinearGradient(0, 0, 512, 288);
    g.addColorStop(0, '#0d3e7a');
    g.addColorStop(0.6, '#1d6fb8');
    g.addColorStop(1, '#0a2a55');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 288);
    c.fillStyle = 'rgba(120,220,255,0.55)';
    for (let i = 0; i < 6; i++) c.fillRect(30 + i * 40, 40 + (i % 2) * 10, 22, 130);
    c.fillStyle = '#1b2433';
    c.beginPath();
    c.ellipse(370, 180, 70, 95, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#d9b49a';
    c.beginPath();
    c.ellipse(370, 105, 34, 42, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(0, 238, 512, 28);
    c.fillStyle = '#b3123a';
    c.fillRect(0, 238, 70, 28);
  }, false);
}

/** Dusk over the rooftops beyond the terrace (photos 156, 159, 162). */
export function duskTexture() {
  return canvas(2048, 768, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 768);
    sky.addColorStop(0, '#24407e');
    sky.addColorStop(0.55, '#4f6fb0');
    sky.addColorStop(0.8, '#8a8fb5');
    sky.addColorStop(1, '#b9a6a0');
    c.fillStyle = sky;
    c.fillRect(0, 0, 2048, 768);
    const r = rng(3);
    let x = 0;
    while (x < 2048) {
      const w = 90 + r() * 220, top = 330 + r() * 240;
      c.fillStyle = `rgb(${38 + r() * 20},${40 + r() * 20},${58 + r() * 20})`;
      c.fillRect(x, top, w, 768 - top);
      for (let wy = top + 25; wy < 740; wy += 42) {
        for (let wx = x + 12; wx < x + w - 20; wx += 34) {
          if (r() < 0.38) {
            c.fillStyle = r() < 0.7 ? '#f3c27a' : '#e8e2c8';
            c.fillRect(wx, wy, 16, 22);
          }
        }
      }
      if (r() < 0.4) { c.fillStyle = '#2a2c3a'; c.fillRect(x + w * 0.3, top - 40, 14, 40); }
      x += w + r() * 6;
    }
  }, false);
}

/** Vintage-style travel poster: mountain, sky and a title band (photos 4, 120, 153). */
export function mountainPoster() {
  return canvas(256, 360, (c) => {
    c.fillStyle = '#efe6d2';
    c.fillRect(0, 0, 256, 360);
    c.fillStyle = '#8fb3cf';
    c.fillRect(14, 14, 228, 250);
    c.fillStyle = '#f7f4ee';
    c.beginPath();
    c.moveTo(14, 264); c.lineTo(110, 70); c.lineTo(150, 130); c.lineTo(190, 90); c.lineTo(242, 200); c.lineTo(242, 264);
    c.fill();
    c.fillStyle = '#5c7a96';
    c.beginPath();
    c.moveTo(14, 264); c.lineTo(80, 170); c.lineTo(140, 240); c.lineTo(242, 230); c.lineTo(242, 264);
    c.fill();
    c.fillStyle = '#b8362d';
    c.fillRect(14, 280, 228, 30);
    c.fillStyle = '#2b2b2b';
    c.fillRect(30, 322, 196, 10);
  }, false);
}

/** Tarot-style dog portrait print in a cream mat (photos 18, 105). */
export function dogPrint() {
  return canvas(256, 340, (c) => {
    c.fillStyle = '#f4efe4';
    c.fillRect(0, 0, 256, 340);
    c.strokeStyle = '#3a3430';
    c.lineWidth = 3;
    c.strokeRect(34, 30, 188, 260);
    c.fillStyle = '#e4d3b8';
    c.beginPath(); c.ellipse(128, 160, 62, 70, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2d2622';
    c.beginPath(); c.ellipse(128, 182, 30, 22, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(100, 140, 9, 9, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(156, 140, 9, 9, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(74, 112, 18, 30, -0.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(182, 112, 18, 30, 0.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3a3430';
    c.fillRect(70, 262, 116, 8);
  }, false);
}

/** Etched hare in a green mat (photo 168). */
export function harePrint() {
  return canvas(200, 240, (c) => {
    c.fillStyle = '#7d8f78';
    c.fillRect(0, 0, 200, 240);
    c.fillStyle = '#f2efe6';
    c.fillRect(26, 26, 148, 188);
    c.strokeStyle = '#2b2b2b';
    c.lineWidth = 2;
    c.beginPath(); c.ellipse(100, 150, 40, 30, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(80, 110, 12, 40, -0.2, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(105, 108, 12, 40, 0.15, 0, Math.PI * 2); c.stroke();
  }, false);
}

/** Beige floor tiles with grout (photo 105). Repeats every 0.3 m when UVs are in meters. */
export function tileTexture() {
  return canvas(256, 256, (c) => {
    c.fillStyle = '#b9ab98';
    c.fillRect(0, 0, 256, 256);
    const r = rng(5);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      c.fillStyle = `rgb(${226 + r() * 10},${208 + r() * 10},${180 + r() * 10})`;
      c.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
    }
  });
}

/** Cream shaggy dining rug (photos 18, 20). */
export function shagTexture() {
  return canvas(256, 256, (c) => {
    c.fillStyle = '#e7dfd0';
    c.fillRect(0, 0, 256, 256);
    const r = rng(9);
    for (let i = 0; i < 5000; i++) {
      const v = 200 + r() * 50;
      c.fillStyle = `rgba(${v},${v - 8},${v - 22},0.6)`;
      c.fillRect(r() * 256, r() * 256, 2, 3);
    }
  });
}

/** Tileable value noise on a gx × gy lattice, sampled in lattice units. */
function latticeNoise(gx: number, gy: number, seed: number) {
  const r = rng(seed), v = new Float32Array(gx * gy).map(() => r());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = s(x - x0), fy = s(y - y0);
    const i0 = ((x0 % gx) + gx) % gx, j0 = ((y0 % gy) + gy) % gy, i1 = (i0 + 1) % gx, j1 = (j0 + 1) % gy;
    const a = v[j0 * gx + i0], b = v[j0 * gx + i1], c = v[j1 * gx + i0], d = v[j1 * gx + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

function dataTexture(size: number, rgba: Uint8ClampedArray<ArrayBuffer>, srgb: boolean) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  el.getContext('2d')!.putImageData(new ImageData(rgba, size, size), 0, 0);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let chenilleCache: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture } | undefined;
/**
 * Moss chenille of the Osaka sofa (photos 26, 28, 40, 44, 48): a fine woven rib under
 * slubby pile strands a centimetre or two long that run along u, with a soft "crushed"
 * mottle where the pile lies in different directions. One tile is 25 cm (meter UVs × 4).
 * Albedo is near-neutral: the material colour carries the hue.
 */
export function chenilleMaps() {
  if (chenilleCache) return chenilleCache;
  const N = 1024;
  const slubLong = latticeNoise(10, 300, 21), slubShort = latticeNoise(36, 420, 22), fine = latticeNoise(256, 256, 23);
  const crushA = latticeNoise(4, 4, 24), crushB = latticeNoise(9, 7, 25);
  const H = new Float32Array(N * N), M = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const rib = 0.5 + 0.5 * Math.sin((y / N) * 256 * 2 * Math.PI);
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const slub = Math.pow(slubLong(u * 10, v * 300), 1.6) * 0.6 + slubShort(u * 36, v * 420) * 0.4;
      H[y * N + x] = slub * 0.7 + rib * 0.18 + fine(u * 256, v * 256) * 0.12;
      M[y * N + x] = crushA(u * 4, v * 4) * 0.6 + crushB(u * 9, v * 7) * 0.4;
    }
  }
  const col = new Uint8ClampedArray(N * N * 4), nor = new Uint8ClampedArray(N * N * 4), rough = new Uint8ClampedArray(N * N * 4);
  const at = (x: number, y: number) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x, o = i * 4, h = H[i], m = M[i] - 0.5;
      // pile tips catch light: brighter, very slightly warmer than the woven ground
      const l = 150 + 95 * h + 40 * m;
      col[o] = l + 4 * h; col[o + 1] = l + 3 * h; col[o + 2] = l - 4 * h; col[o + 3] = 255;
      const k = 3.2, dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const len = Math.hypot(dx, dy, 1);
      nor[o] = 128 + (-dx / len) * 127; nor[o + 1] = 128 + (dy / len) * 127; nor[o + 2] = 128 + (1 / len) * 127; nor[o + 3] = 255;
      const r = 225 - 45 * h - 30 * m;
      rough[o] = rough[o + 1] = rough[o + 2] = r; rough[o + 3] = 255;
    }
  }
  chenilleCache = { map: dataTexture(N, col, true), normalMap: dataTexture(N, nor, false), roughnessMap: dataTexture(N, rough, false) };
  for (const t of Object.values(chenilleCache)) t.repeat.set(4, 4);
  return chenilleCache;
}
