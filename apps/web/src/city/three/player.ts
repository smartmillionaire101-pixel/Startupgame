/**
 * You, on the 3D city map and in the rides on it, drawn as the home and
 * every room draws you (player feedback: "my avatar is the same only when
 * I'm in the house. It's default when I'm in the city").
 *
 * The map's own people (../../three-kit/character.ts) are the CC0 kit's far
 * copy without our own hair, hats or glasses: fine for a crowd, but on you
 * an afro became the kit's bob and your glasses, cap and jewellery were
 * gone, so you looked like anyone. Here:
 *
 * - `makePlayer`: the full person of ../../interiors3d/character.ts (the
 *   same model, hair, headwear, glasses, garments and accessories as at
 *   home), behind the map's `Character` interface, with your ring.
 * - `fitHead`: our own hair, headwear and glasses fitted to a kit person's
 *   head (a `Human`), for you seated in a car, a taxi, a bus or on a bike.
 */
import * as THREE from 'three';
import type { Character } from '../../three-kit/character';
import type { Human } from '../../three-kit/humans/kit';
import {
  makeCharacter as makePerson,
  pose,
  type Character as Person,
} from '../../interiors3d/character';
import { hasModel, refreshModel } from '../../interiors3d/characterModel';
import { buildModelHead } from '../../interiors3d/characterHead';
import type { AvatarLook } from '../art';

let RING: THREE.BufferGeometry | null = null;

/** You on the map: what is drawn, for tests (`Actors.avatarInfo`). */
export interface PlayerCharacter extends Character {
  person: Person;
}

/** You on foot on the map, as the rooms draw you, with a ring that shows where you are. */
export function makePlayer(look: AvatarLook, ring = '#f59e0b'): PlayerCharacter {
  const person = makePerson(look, 'me');
  const root = new THREE.Group();
  root.add(person.root);
  RING ??= Object.assign(new THREE.RingGeometry(0.42, 0.55, 28).rotateX(-Math.PI / 2), {
    userData: { shared: true },
  });
  const r = new THREE.Mesh(
    RING,
    new THREE.MeshBasicMaterial({
      color: ring,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: false,
    }),
  );
  // Seen through buildings, so you never lose yourself.
  r.position.y = 0.04;
  r.renderOrder = 10;
  r.name = 'ring';
  root.add(r);
  const t0 = performance.now();
  return {
    root,
    person,
    // The map's stride phase runs at about 9–16 radians a second; the rooms' walk at 7.5.
    pose: (walk, phase) => {
      if (walk > 0.5) pose(person, 'walk', phase / 7.5);
      else pose(person, 'idle', (performance.now() - t0) / 1000);
      // The map lights real shadows: no contact blob under you.
      person.shadow.visible = false;
    },
    dispose: () => {
      refreshModel(person);
      (r.material as THREE.Material).dispose();
      root.removeFromParent();
    },
  };
}

/** Whether the CC0 model is drawn for you yet (else the low-poly person, as in the rooms). */
export const playerModelled = (p: PlayerCharacter) => hasModel(p.person);

/**
 * Our own hair (an afro, twists, braids, locs, a bun), headwear, glasses and
 * earrings on a kit person's head, as the rooms fit them (./characterHead.ts):
 * built in the head frame and hung on the Head bone. The person's outfit must
 * have been chosen with our own hair (`outfitFor(look)`), so the kit's hair is
 * hidden where ours goes.
 */
export function fitHead(h: Human, look: AvatarLook): THREE.Object3D | null {
  const fit = h.kit.fit.get(h.outfit.head);
  const frame = h.kit.frames.get(h.outfit.head);
  const bone = h.bones.get('Head');
  if (!fit || !frame || !bone) return null;
  const g = buildModelHead(look, fit, {
    ownHair: !h.outfit.modelHair,
    facialColour: h.outfit.facialHair?.colour,
  });
  // Head frame → bone space: b = c + q⁻¹ · (k · p) (../../three-kit/humans/face.ts).
  const holder = new THREE.Group();
  holder.name = 'own-head';
  holder.position.copy(frame.c);
  holder.quaternion.copy(frame.q).invert();
  holder.scale.setScalar(frame.k);
  holder.add(g);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = false;
    m.frustumCulled = false;
    // Cached and shared with the rooms: never freed with a ride.
    m.geometry.userData.shared = true;
    (m.material as THREE.Material).userData.shared = true;
  });
  bone.add(holder);
  return holder;
}
