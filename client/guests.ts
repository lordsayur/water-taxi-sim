import * as THREE from 'three';
import { buildPerson, type Look } from './people';
import { PAINT_MANY, baked } from './solid';

// The guests of eating houses, homestays and resorts, and whoever stands about in the player's village: a few bodies drawn many
// times over, and only those near enough to be seen. Whoever builds a place tells where they are (client/places.ts).

const KINDS: [Look, string][] = [['tourist', '#d8674f'], ['woman', '#3f86a8'], ['man', '#6a9a68']];
const MOST = 32;
const SEEN = 130;
/** Where each is, and which body: an even number stands, an odd one sits. */
export interface Guest { m: THREE.Matrix4; body: number }
export const bodyOf = (seed: number, sit: boolean): number => (seed % KINDS.length) * 2 + Number(sit);
/** Those of the river's own places, and those of the player's village. */
export const guests: { river: Guest[]; own: Guest[] } = { river: [], own: [] };

export function makeGuests(scene: THREE.Scene): (eye: THREE.Vector3) => void {
  const made: THREE.InstancedMesh[] = [];
  let next = 0;
  return (eye) => {
    // A few times a second will do for people who sit still.
    if (performance.now() < next) return;
    next = performance.now() + 300;
    const near = [...guests.river, ...guests.own].filter(({ m }) => Math.hypot(m.elements[12] - eye.x, m.elements[14] - eye.z) < SEEN);
    let built = false; // a body takes longer to build than a frame has to spare
    for (let body = 0; body < KINDS.length * 2; body++) {
      const all = near.filter((g) => g.body === body).slice(0, MOST);
      if (!made[body]) {
        if (!all.length || built) continue;
        const [look, shirt] = KINDS[body >> 1];
        made[body] = new THREE.InstancedMesh(baked(buildPerson(look, shirt, { sit: body % 2 === 1, seed: body }).root), PAINT_MANY, MOST);
        made[body].frustumCulled = false;
        scene.add(made[body]);
        built = true;
      }
      const o = made[body];
      o.count = all.length;
      o.visible = all.length > 0;
      all.forEach((g, i) => o.setMatrixAt(i, g.m));
      o.instanceMatrix.needsUpdate = true;
    }
  };
}
