/**
 * Designer luxury round 3: a picture (a mirror, a towel rail, a bathroom
 * cabinet) on an inner wall hangs within that wall as it is drawn. Inner
 * walls are drawn low (INNER_H) so you see into the rooms; a picture hung at
 * eye height there floated over the wall. It moves down onto the wall, and
 * one too tall for it (a big frame, a long mirror) is made smaller as well.
 */
import * as THREE from 'three';
import { INNER_H } from './house';

/** The highest a thing on an inner wall reaches (just under its cap). */
export const INNER_TOP = INNER_H - 0.05;
/** The lowest a picture hangs on one (clear of a sofa's back or a sideboard). */
const LOW = 0.3;

export interface WallFit {
  /** The model's scale (1: as built). */
  scale: number;
  /** Where its origin moves to, in its own frame (x across, y up, z out of the wall). */
  offset: THREE.Vector3;
}

/**
 * How a wall-mounted model (built facing +z, the wall at z = -d/2) fits on an
 * inner wall, with `lift` (m) added after: moved down first, then made
 * smaller about the middle of its bottom edge on the wall. Things standing on
 * the floor (a leaning mirror) keep their feet where they are. The group is
 * not yet in the scene (its parent's frame is the world's) and not turned
 * about anything but y.
 */
export function fitOnInnerWall(group: THREE.Object3D, d: number, lift = 0): WallFit {
  const box = new THREE.Box3();
  group.updateMatrixWorld(true);
  for (const c of group.children) if (!c.userData.contactShadow) box.expandByObject(c);
  const none = { scale: 1, offset: new THREE.Vector3() };
  if (box.isEmpty()) return none;
  // (In its own frame: the group may already stand where it goes.)
  box.translate(new THREE.Vector3(0, -group.position.y, 0));
  let top = box.max.y + lift;
  let bot = box.min.y + lift;
  if (top <= INNER_TOP) return none;
  const standing = box.min.y < 0.08;
  // Down, but not below LOW (nor off the floor).
  const dy = standing ? 0 : Math.min(0, Math.max(INNER_TOP - top, Math.min(0, LOW - bot)));
  top += dy;
  bot += dy;
  if (top <= INNER_TOP) return { scale: 1, offset: new THREE.Vector3(0, dy, 0) };
  const s = Math.max(0.2, (INNER_TOP - bot) / (top - bot));
  // Scaled about its bottom edge on the wall (local (0, b, -d/2)), which stays put.
  const b = box.min.y + dy;
  return {
    scale: s,
    offset: new THREE.Vector3(0, dy + b * (1 - s), (-d / 2) * (1 - s)),
  };
}
