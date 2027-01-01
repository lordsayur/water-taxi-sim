import * as THREE from 'three';
import { facing } from './boatModel';
import { buildPerson, vestMesh } from './people';
import { PAINT_MANY, baked, place, type V } from './solid';

// Those who come along with whoever leads a party (Customer.party): two kinds of visitor many times over, so a full tour boat costs
// a few draws and not two dozen bodies.
// ponytail: they do not walk the steps, they turn up on their seats one by one; upgrade path is a walk each by instance matrix.

const MOST = 24;
const SHIRTS = ['#d98a3d', '#3f8f9a'];

export function makeParty(boat: THREE.Object3D, shore: THREE.Object3D) {
  type Kind = 'sit0' | 'sit1' | 'up0' | 'up1' | 'vest';
  const made: Partial<Record<Kind, THREE.InstancedMesh>> = {};
  const make = (k: Kind): THREE.InstancedMesh => {
    const i = Number(k.at(-1));
    const geo = k === 'vest' ? vestMesh().geometry : baked(buildPerson('tourist', SHIRTS[i], { sit: k.startsWith('sit'), seed: i }).root);
    const m = new THREE.InstancedMesh(geo, PAINT_MANY, MOST);
    m.count = 0;
    m.frustumCulled = false;
    (k.startsWith('up') ? shore : boat).add(m);
    return m;
  };
  let was = '';
  return {
    /** Who sits where, how many of them in vests, and where the rest stand, each with the way they look. */
    show(seats: V[], vests: number, standing: [x: number, y: number, z: number, yaw: number][]): void {
      const key = JSON.stringify([seats, vests, standing]);
      if (key === was) return;
      const all: Record<Kind, THREE.Matrix4[]> = { sit0: [], sit1: [], up0: [], up1: [], vest: [] };
      seats.slice(0, MOST).forEach((s, i) => {
        const m = place([s[0], s[1], s[2]], [0, facing(s), 0]);
        all[i % 2 ? 'sit1' : 'sit0'].push(m);
        if (i < vests) all.vest.push(m);
      });
      standing.slice(0, MOST).forEach(([x, y, z, yaw], i) => all[i % 2 ? 'up1' : 'up0'].push(place([x, y, z], [0, yaw, 0])));
      // A body takes longer to build than a frame has to spare: one now, and the rest the next time round.
      let built = false;
      for (const k of Object.keys(all) as Kind[]) {
        if (!made[k] && all[k].length) {
          if (built) return;
          made[k] = make(k);
          built = true;
        }
        const m = made[k];
        if (!m) continue;
        m.count = all[k].length;
        m.visible = m.count > 0;
        all[k].forEach((at, i) => m.setMatrixAt(i, at));
        m.instanceMatrix.needsUpdate = true;
      }
      if (!built) was = key;
    },
  };
}
