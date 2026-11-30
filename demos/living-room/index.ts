import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import scan from '../../data/demos/living-room/room.json';
import { loadTextures } from '../../packages/room-runtime/materials';
import { batchStatic } from '../../packages/room-runtime/batch';
import type { BuiltRoom, RoomLayout, RoomModule } from '../../packages/room-runtime/types';
import { livingMaterials } from './materials';
import { buildShell, type ShellOptions, CEILING_MAX, FACADE_Z, insideRoom, POLYGON, WALLS, WINDOW } from './shell';
import { buildFurniture } from './furniture';

/**
 * Living room, rebuilt from the November 25 evening scan (one session, 209 photos, LiDAR mesh).
 * Lamps are on and it is dusk outside, as in the photos.
 */

/** Furniture footprints the walker can't enter (x0, x1, z0, z1) */
const BLOCKED: [number, number, number, number][] = [
  [2.05, 3.24, 0.5, 3.55], [0.72, 3.24, 2.45, 3.55], // sofa
  [-0.6, -0.05, 0.55, 2.2], [-1.06, -0.6, 0.15, 1.9], // console, shelving
  [-2.35, -0.9, -2.55, -1.55], [-3.0, -1.7, -3.57, -3.1], [-3.18, -2.55, -1.4, 0.46], // dining, sideboard, kitchen
  [-0.35, 3.24, -1.45, -1.3], // window step
];

function lights(withHallway: boolean) {
  const g = new THREE.Group();
  g.name = 'living-room-lights';
  g.add(new THREE.HemisphereLight('#d9d3d0', '#b88a5c', 0.55)); // warm evening white balance, as in the photos
  const point = (color: string, intensity: number, pos: [number, number, number], shadow = false, distance = 0) => {
    const l = new THREE.PointLight(color, intensity, distance, 2);
    l.position.set(...pos);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.bias = -0.0008;
      l.shadow.normalBias = 0.02;
      l.shadow.radius = 6;
      l.shadow.camera.near = 0.05;
    }
    g.add(l);
    return l;
  };
  point('#ffc68a', 7, [1.02, 1.8, 0.9], true); // drum pendant
  const arc = new THREE.SpotLight('#ffcf94', 14, 0, THREE.MathUtils.degToRad(70), 0.8, 2);
  arc.position.set(1.97, 1.86, 2.58);
  arc.target.position.set(1.85, 0, 2.5);
  arc.castShadow = true;
  arc.shadow.mapSize.set(1024, 1024);
  arc.shadow.bias = -0.0006;
  arc.shadow.normalBias = 0.015;
  arc.shadow.radius = 6;
  g.add(arc, arc.target);
  point('#ffd2a0', 3.5, [1.97, 1.95, 2.58]); // shade glow up the wall
  point('#ffc790', 2.2, [3.0, 1.35, -0.12]); // globe lamp
  point('#ffc98e', 4, [-1.61, 1.45, -2.05], true); // dining pendant
  point('#ffd8a8', 1.2, [-2.75, 1.05, -3.3]); // sideboard lamp
  if (!withHallway) point('#ffe2b8', 2.5, [-0.4, 2.3, 4.5]); // hallway stand-in (the attached hallway brings its own lights)
  point('#8fb4ff', 0.6, [-0.1, 0.95, 1.43], false, 3); // television spill
  // dusk through the French windows
  RectAreaLightUniformsLib.init();
  const w = WINDOW.x1 - WINDOW.x0, h = WINDOW.top - 0.15;
  const sky = new THREE.RectAreaLight('#7f9ad6', 1.6, w, h);
  sky.position.set((WINDOW.x0 + WINDOW.x1) / 2, 0.15 + h / 2, FACADE_Z - 0.1);
  sky.lookAt(sky.position.x, sky.position.y - 0.2, sky.position.z + 1);
  g.add(sky);
  return g;
}

function layout(): RoomLayout {
  return {
    note: 'Outline from the LiDAR mesh; RoomPlan detected the French windows as a door and missed the dining wing.',
    polygon: POLYGON.map(([x, z]) => [x, z]),
    walls: WALLS.map((w) => ({
      a: [w.origin.x, w.origin.z],
      b: [w.origin.x + w.u.x * w.length, w.origin.z + w.u.z * w.length],
      u: [w.u.x, w.u.y, w.u.z],
      length: w.length,
      openings: w.openings.map((o) => ({ kind: w.name === 'south' ? 'door' : 'window', u0: o.u0, u1: o.u1 })),
    })),
    objects: [
      { category: 'sofa', center: [2.54, 0.39, 2.03], size: [0.88, 0.77, 2.89], rotY: 0 },
      { category: 'sofa', center: [1.45, 0.39, 2.97], size: [1.34, 0.78, 0.93], rotY: 0 },
      { category: 'ottoman', center: [1.42, 0.19, 1.3], size: [0.72, 0.38, 0.68], rotY: 0.5 },
      { category: 'table', center: [1.36, 0.21, 1.96], size: [0.72, 0.42, 0.72], rotY: 0 },
      { category: 'storage', center: [-0.32, 0.22, 1.36], size: [1.52, 0.44, 0.4], rotY: Math.PI / 2 },
      { category: 'television', center: [-0.3, 0.92, 1.43], size: [1.33, 0.77, 0.04], rotY: Math.PI / 2 },
      { category: 'storage', center: [-0.88, 1.0, 1.0], size: [1.7, 1.8, 0.35], rotY: Math.PI / 2 },
      { category: 'table', center: [-1.61, 0.37, -2.05], size: [1.3, 0.75, 0.8], rotY: 0 },
      { category: 'storage', center: [-2.35, 0.39, -3.36], size: [1.2, 0.78, 0.4], rotY: 0 },
      { category: 'storage', center: [-2.88, 0.46, -0.05], size: [1.0, 0.92, 0.6], rotY: Math.PI / 2 },
    ],
  };
}

export async function buildLivingRoom(opts: ShellOptions = {}): Promise<BuiltRoom> {
  await loadTextures();
  const m = livingMaterials();
  const shell = buildShell(m, opts);
  // the owner's poster print lives with the personal assets (git-ignored, never deployed)
  const poster = await new THREE.TextureLoader().loadAsync('/living-room/poster.jpg').catch(() => null);
  if (poster) { poster.colorSpace = THREE.SRGBColorSpace; poster.anisotropy = 8; }
  const { items, wallDecor } = buildFurniture(m, poster);
  for (const [i, obj] of wallDecor) shell.walls[i].group.add(obj);

  const group = new THREE.Group();
  group.name = 'living-room';
  group.add(shell.floor, shell.ceiling, shell.extras, items, ...shell.walls.map((w) => w.group));

  let optimized: ReturnType<typeof batchStatic> | undefined;
  const pad = (i: number) => String(i).padStart(4, '0');
  return {
    layout: layout(),
    group,
    lights: lights(!!opts.withHallway),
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
      if (![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => insideRoom(x + dx, z + dz))) return false;
      return !BLOCKED.some(([x0, x1, z0, z1]) => x > x0 - 0.1 && x < x1 + 0.1 && z > z0 - 0.1 && z < z1 + 0.1);
    },
    camera: { orbit: [6.2, 7.2, 7.6], target: [0.2, 0.8, 0.2], walk: [0.8, 1.6, 2.25], walkLook: [0.4, 1.25, -1.6] },
    environment: { center: [1.0, 1.3, 1.0], intensity: 0.6 },
    async loadReference(onProgress) {
      const gltf = await new GLTFLoader().loadAsync('/living-room/scan.glb', (e) => { if (e.total) onProgress?.(e.loaded / e.total); });
      gltf.scene.traverse((o) => {
        const mm = o as THREE.Mesh;
        if (mm.isMesh) (mm.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
      });
      return gltf.scene;
    },
    // the photo-coloured scan is a personal capture: kept out of git and public builds (VITE_SCAN=off)
    referenceAvailable: import.meta.env.VITE_SCAN !== 'off',
    referenceKind: 'scan',
    photos: scan.photos.map((p, i) => ({ url: `/living-room/photos/${pad(i)}.jpg`, position: p.position, forward: p.forward, up: p.up, fovY: p.fovY, aspect: p.aspect })),
  };
}

export const livingRoom: RoomModule = { id: 'living-room', label: 'Living room · Nov 25', build: buildLivingRoom };
