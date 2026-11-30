import * as THREE from 'three';

/**
 * Where the hallway sits relative to the living room.
 *
 * The two scans are separate sessions in different house zones (living room: area-1, Nov 25;
 * hallway: area-3, Nov 29) with no house.json alignment, so their frames are unrelated. The
 * placement was registered from the scans themselves:
 *
 * - Hallway photos 6, 87 and 176 show the living room (striped rug, round table, sofa) through
 *   the hallway's south door at x −2.32…−1.52 (0.80 m). The living room's only door is in its
 *   south wall at x −0.86…−0.04 (0.82 m). Both walls are the same partition, so the living room
 *   is turned ~180° and lies south of the hallway.
 * - The rooms are square to each other (owner: the hallway meets the living room flush, not at
 *   an angle), so the turn is exactly 180°. Each scan's walls are square to its own frame within 1°.
 * - The offset puts the two door gaps on top of each other: at wall height the hallway mesh's
 *   gap is x −2.30…−1.65 and the living room's, mapped across, −2.35…−1.60 (same centre).
 *   The two faces are then 7.5 cm apart, the thickness of the partition.
 * - A free 2D fit of the two meshes drifts 3° (and 17 cm along the wall) because each scan
 *   only sees a sliver of the other through the doors; it is not used.
 * - Floors meet at the same level (mesh floor at the door: 1.3 cm on both sides).
 *
 * `LIVING_TO_HALLWAY` maps living-room coordinates into hallway coordinates: rotate about +Y
 * by `rotY`, then translate by (x, 0, z).
 */
export const LIVING_TO_HALLWAY = { rotY: Math.PI, x: -2.37, z: 5.21 };

/** Gap between the living room's south face and the hallway's south face */
export const PARTITION = 0.075;

/** Hallway room coordinates → living-room coordinates */
export function hallwayToLiving() {
  const { rotY, x, z } = LIVING_TO_HALLWAY;
  const livingToHall = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, 0, z);
  return livingToHall.invert();
}
