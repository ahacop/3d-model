import * as THREE from 'three';
import { boxSpan } from '../../packages/room-runtime/helpers';
import type { BuiltRoom, PhotoPose, RoomLayout, RoomModule } from '../../packages/room-runtime/types';
import type { WallDef } from '../../packages/room-runtime/walls';
import { buildLivingRoom } from '../living-room';
import { livingMaterials } from '../living-room/materials';
import { DOOR } from '../living-room/shell';
import { buildHallway } from '../hallway';
import { hallwayToLiving, PARTITION } from '../hallway/placement';
import { SHARED_WALL } from '../hallway/shell';

/**
 * The living room and the hallway in one scene, joined through the living-room door.
 * Everything is in living-room coordinates; the hallway is placed by `hallwayToLiving()`
 * (registered from both LiDAR meshes and the shared door, see ../hallway/placement.ts).
 */

/** Living-room z of its south face */
const SOUTH_Z = 3.55;

function transformWall(def: WallDef, m: THREE.Matrix4): WallDef {
  return { ...def, origin: def.origin.clone().applyMatrix4(m), u: def.u.clone().transformDirection(m), n: def.n.clone().transformDirection(m) };
}

function transformPhoto(p: PhotoPose, m: THREE.Matrix4): PhotoPose {
  const v = (a: number[], dir: boolean) => {
    const t = new THREE.Vector3(a[0], a[1], a[2]);
    return (dir ? t.transformDirection(m) : t.applyMatrix4(m)).toArray();
  };
  return { ...p, position: v(p.position, false), forward: v(p.forward, true), up: v(p.up, true) };
}

/** Painted lining across the depth of the shared partition, so the doorway reads as one opening */
function doorLining() {
  const m = livingMaterials();
  const g = new THREE.Group();
  g.name = 'shared-door-lining';
  const z0 = SOUTH_Z, z1 = SOUTH_Z + PARTITION;
  g.add(boxSpan([DOOR.x0 - 0.02, 0, z0], [DOOR.x0, DOOR.h, z1], m.doorPaint));
  g.add(boxSpan([DOOR.x1, 0, z0], [DOOR.x1 + 0.02, DOOR.h, z1], m.doorPaint));
  g.add(boxSpan([DOOR.x0 - 0.02, DOOR.h, z0], [DOOR.x1 + 0.02, DOOR.h + 0.03, z1], m.doorPaint));
  g.add(boxSpan([DOOR.x0, -0.01, z0], [DOOR.x1, 0.004, z1], m.floor));
  return g;
}

function combinedLayout(living: RoomLayout, hall: RoomLayout, m: THREE.Matrix4): RoomLayout {
  const p2 = ([x, z]: number[]) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(m); return [v.x, v.z]; };
  const d2 = ([x, y, z]: number[]) => { const v = new THREE.Vector3(x, y, z).transformDirection(m); return [v.x, v.y, v.z]; };
  const yaw = Math.atan2(m.elements[8], m.elements[0]); // rotation about +Y (makeRotationY: e[0] = cos, e[8] = sin)
  const hallPolygon = hall.polygon.map(p2);
  return {
    note: 'Living room (Nov 25) and hallway (Nov 29) scans, joined at the shared door by registering the two LiDAR meshes.',
    rooms: [
      { name: 'Living room', polygon: living.polygon, color: '#e7eae1' },
      { name: 'Hallway', polygon: hallPolygon, color: '#e9e1d2' },
    ],
    polygon: [...living.polygon, ...hallPolygon],
    walls: [
      ...living.walls,
      ...hall.walls.map((w) => ({ ...w, a: p2(w.a), b: p2(w.b), u: d2(w.u) })),
    ],
    objects: [
      ...living.objects,
      ...hall.objects.map((o) => {
        const c = new THREE.Vector3(o.center[0], o.center[1], o.center[2]).applyMatrix4(m);
        return { ...o, center: [c.x, c.y, c.z], rotY: o.rotY + yaw };
      }),
    ],
  };
}

export async function buildHome(): Promise<BuiltRoom> {
  const [living, hall] = await Promise.all([buildLivingRoom({ withHallway: { southThickness: PARTITION - SHARED_WALL, partition: PARTITION } }), buildHallway({ attached: true })]);
  const toLiving = hallwayToLiving();

  // hallway geometry and lights, carried into living-room coordinates
  const hallPlaced = new THREE.Group();
  hallPlaced.name = 'hallway-placed';
  hallPlaced.applyMatrix4(toLiving);
  hallPlaced.add(hall.group);
  const hallLights = new THREE.Group();
  hallLights.applyMatrix4(toLiving);
  hallLights.add(hall.lights);
  // one ambient term for the whole flat: the living room's
  hall.lights.getObjectByName('hallway-hemisphere')?.removeFromParent();

  const group = new THREE.Group();
  group.name = 'living-room-and-hallway';
  group.add(living.group, hallPlaced, doorLining());
  const lights = new THREE.Group();
  lights.name = 'home-lights';
  lights.add(living.lights, hallLights);

  // the cutaway compares the camera with each wall in scene coordinates
  const hallWalls = hall.walls.map(({ def, group: g }) => ({ def: transformWall(def, toLiving), group: g }));
  const toHall = toLiving.clone().invert();
  const local = new THREE.Vector3();
  const inDoor = (x: number, z: number) => x > DOOR.x0 + 0.12 && x < DOOR.x1 - 0.12 && z > SOUTH_Z - 0.3 && z < SOUTH_Z + PARTITION + 0.3;

  return {
    ...living,
    layout: living.layout && hall.layout ? combinedLayout(living.layout, hall.layout, toLiving) : living.layout,
    group,
    lights,
    walls: [...living.walls, ...hallWalls],
    ceiling: [...living.ceiling, ...hall.ceiling],
    wallTop: Math.max(living.wallTop, hall.wallTop),
    optimize(opts) {
      const a = living.optimize?.(opts), b = hall.optimize?.(opts);
      if (!a || !b) return a ?? b;
      return { meshesBefore: a.meshesBefore + b.meshesBefore, meshesAfter: a.meshesAfter + b.meshesAfter, batches: a.batches + b.batches };
    },
    walkable: (x, z) => {
      if (living.walkable(x, z) || inDoor(x, z)) return true;
      local.set(x, 0, z).applyMatrix4(toHall);
      return hall.walkable(local.x, local.z);
    },
    camera: { orbit: [5.5, 9.5, 10.5], target: [-0.4, 0.8, 2.6], walk: living.camera.walk, walkLook: living.camera.walkLook },
    photos: [...(living.photos ?? []), ...(hall.photos ?? []).map((p) => transformPhoto(p, toLiving))],
  };
}

export const home: RoomModule = { id: 'living-room-hallway', label: 'Living room + hallway', build: buildHome };
