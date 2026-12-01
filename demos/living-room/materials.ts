import * as THREE from 'three';
import { materials, textured } from '../../packages/room-runtime/materials';
import { chenilleMaps, duskTexture, marbleTexture, perforationAlpha, rugTexture, screenTexture, shagTexture, throwPattern, tileTexture } from './textures';

/** Colors sampled from the evening photos, pulled back toward daylight albedo. */
function create() {
  const base = materials();
  const std = (color: THREE.ColorRepresentation, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const tile = tileTexture();
  tile.repeat.set(1 / 0.3, 1 / 0.3);
  const shag = shagTexture();
  shag.repeat.set(2, 2);
  const chenille = (color: THREE.ColorRepresentation, sheenColor: THREE.ColorRepresentation) =>
    new THREE.MeshPhysicalMaterial({ color, ...chenilleMaps(), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, sheen: 1, sheenColor, sheenRoughness: 0.42 });
  const floor = textured({ color: '#ffe3bd', set: 'oak', repeat: 0.6, roughness: 0.5 });

  return {
    wall: new THREE.MeshStandardMaterial({ color: '#f1ece6', roughness: 0.93, normalMap: base.wall.normalMap, normalScale: new THREE.Vector2(0.12, 0.12) }),
    ceiling: std('#f3efea', 0.95),
    floor,
    tile: std('#ffffff', 0.5, { map: tile }),
    skirting: textured({ color: '#d9a46a', set: 'oak', repeat: 3, roughness: 0.6 }),
    stepStone: std('#d8c8ae', 0.35, { map: marbleTexture() }),
    windowFrame: std('#efe9dc', 0.5),
    doorPaint: std('#efe8d8', 0.45),
    glass: new THREE.MeshPhysicalMaterial({ color: '#9fb1c9', roughness: 0.03, metalness: 0, transmission: 0, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
    brass: base.brass,
    brushedSteel: std('#c7c7c2', 0.35, { metalness: 0.9 }),
    iron: base.iron,
    blackMetal: std('#151515', 0.5, { metalness: 0.5 }),
    radiator: std('#f3f1ec', 0.4),
    kilim: base.kilim,
    whiteCabinet: std('#f4f2ee', 0.45),
    terraceTile: std('#8d8a86', 0.9),
    terracotta: std('#9c5a3c', 0.85),
    foliage: std('#4d5e36', 0.9, { flatShading: true }),
    dusk: new THREE.MeshBasicMaterial({ map: duskTexture(), toneMapped: false, color: '#a7aec0' }),

    // furniture
    // moss chenille (photos 26, 28, 40, 44, 48): cool grey-green with a silvery pile sheen at grazing angles
    sofa: chenille('#3b483b', '#6c7b6c'),
    sofaDark: chenille('#2d362d', '#525e51'), // base rails and welts, a shade down
    throwSage: textured({ color: '#bcc1aa', set: 'wool', repeat: 3, roughness: 1, side: THREE.DoubleSide }),
    throwPattern: std('#ffffff', 0.95, { map: throwPattern(), side: THREE.DoubleSide }),
    knitGrey: textured({ color: '#a09a90', set: 'wool', repeat: 5, normalScale: 2, roughness: 1 }),
    pillowPeach: textured({ color: '#e59b7d', set: 'linen', repeat: 3 }),
    pillowRose: textured({ color: '#8c4f6a', set: 'linen', repeat: 3 }), // plum/mustard print (photos 8, 38, 44)
    pillowMustard: textured({ color: '#d4a33c', set: 'linen', repeat: 3 }),
    pillowWhite: textured({ color: '#e9e4da', set: 'linen', repeat: 3 }),
    rug: std('#ffffff', 1, { map: rugTexture() }),
    shag: std('#ffffff', 1, { map: shag }),
    pouf: textured({ color: '#544a41', set: 'leather', repeat: 2, roughness: 0.6, normalScale: 0.5 }),
    poufSeam: std('#3a322c', 0.7),
    marble: new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: marbleTexture(), roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    flutedGrey: std('#5d5953', 0.6),
    teak: textured({ color: '#b46a38', set: 'oak', repeat: 2, roughness: 0.5 }),
    oak: textured({ color: '#e0b27a', set: 'oak', repeat: 2, roughness: 0.6 }),
    mustardOak: textured({ color: '#e5aa52', set: 'oak', repeat: 2, roughness: 0.55 }),
    whiteLaminate: std('#f6f4ef', 0.35),
    birch: textured({ color: '#e9c99e', set: 'oak', repeat: 3, roughness: 0.6 }),
    rattan: textured({ color: '#a77a46', set: 'wool', repeat: 8, normalScale: 2, roughness: 1 }),
    sageMetal: std('#46564a', 0.5, { metalness: 0.6 }),
    ceramicWhite: std('#ede9e0', 0.35),
    ceramicGrey: std('#8f8a82', 0.5),
    ceramicBlack: std('#232323', 0.4),
    cork: textured({ color: '#b98a53', set: 'carpet', repeat: 8, roughness: 1 }),
    mintCabinet: std('#a9c9b1', 0.5),
    counter: std('#e9e4da', 0.4),
    blackShelf: std('#1d1b1a', 0.6),
    screenOff: std('#0a0a0b', 0.15, { metalness: 0.4 }),
    screen: new THREE.MeshBasicMaterial({ map: screenTexture(), color: '#b9c4d6' }),
    tvBody: std('#2a2a2c', 0.4, { metalness: 0.6 }),
    mirror: new THREE.MeshStandardMaterial({ color: '#cfd3d6', roughness: 0.04, metalness: 1 }),
    linenShade: new THREE.MeshStandardMaterial({ color: '#e7dfd0', roughness: 0.95, emissive: '#ffcf8f', emissiveIntensity: 0.55, side: THREE.DoubleSide }),
    perforated: new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.5, metalness: 0.5, alphaMap: perforationAlpha(), alphaTest: 0.5, side: THREE.DoubleSide }),
    pendantInner: new THREE.MeshStandardMaterial({ color: '#d1a456', roughness: 0.4, metalness: 0.6, emissive: '#ffb860', emissiveIntensity: 0.35, side: THREE.BackSide }),
    bulb: new THREE.MeshBasicMaterial({ color: '#fff1d6' }),
    globeWhite: new THREE.MeshPhysicalMaterial({ color: '#efe9df', roughness: 0.25, emissive: '#ffd9a8', emissiveIntensity: 0.5 }),
    globeSmoke: new THREE.MeshPhysicalMaterial({ color: '#8c8278', roughness: 0.2, emissive: '#ffd09a', emissiveIntensity: 0.25 }),
    globeAmber: new THREE.MeshPhysicalMaterial({ color: '#d78a52', roughness: 0.2, emissive: '#ffb070', emissiveIntensity: 0.45 }),
    domeBlack: std('#1b1b1b', 0.45, { metalness: 0.3, side: THREE.DoubleSide }),
    chairBlack: std('#1e1c1b', 0.45),
    paper: (map: THREE.Texture) => std('#ffffff', 0.85, { map }),
    gilt: base.gilt,
    plantGreen: std('#3f5a2f', 0.85, { flatShading: true }),
    driedGrass: std('#b59a6a', 0.95, { flatShading: true }),
    candle: base.candle,
    remoteBlack: std('#141414', 0.5),
    switchPlastic: std('#f4f3ef', 0.3),
    socketRecess: std('#e2e0da', 0.45),
    cable: std('#f1efe9', 0.4),
    storageBox: std('#e8e4dc', 0.6),
  };
}

let cached: ReturnType<typeof create> | undefined;
/** Call after loadTextures() has resolved. */
export function livingMaterials() {
  return (cached ??= create());
}
export type Mats = ReturnType<typeof create>;
