import * as THREE from 'three';
import { Solid, type V } from './solid';

// The people of the river, built in code so shirts, headwear and pose are parameters and
// the walk is a real stride: a boatman, men in baju melayu with songkok, women in baju
// kurung and tudung. Feet at y = 0 (standing) or hips at y = 0 (sitting), facing +z.

export type Look = 'boatman' | 'man' | 'woman' | 'tourist';
export interface Person {
  root: THREE.Group;
  /** Metres walked so far; null stands still. */
  stride: (metres: number | null) => void;
  /** Both arms up, waving for help at time `t`. */
  wave: (t: number) => void;
}

/** A life vest, worn over the torso of a sitting figure. */
export function vestMesh(): THREE.Mesh {
  const s = new Solid();
  for (const x of [-0.09, 0.09]) s.box([x, 0.32, 0.125], [0.14, 0.34, 0.07], '#ef6a1f');
  s.box([0, 0.32, -0.125], [0.33, 0.34, 0.06], '#ef6a1f');
  s.box([0, 0.3, 0.165], [0.3, 0.035, 0.01], '#f4f0df');
  s.box([0, 0.3, -0.158], [0.32, 0.035, 0.01], '#f4f0df');
  return s.mesh();
}

const SKINS = ['#b97f58', '#a56b46', '#c99069'];
const HIP = 0.82;

export function buildPerson(look: Look, shirt: THREE.ColorRepresentation, opts: { sit?: boolean; seed?: number } = {}): Person {
  const { sit = false, seed = 0 } = opts;
  const skin = SKINS[seed % SKINS.length];
  const cloth = new THREE.Color(shirt);
  const dark = cloth.clone().multiplyScalar(0.72);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = sit ? 0.08 : HIP;
  root.add(body);

  const torso = new Solid();
  if (look === 'woman') {
    // Baju kurung: one loose fall from shoulder to knee.
    torso.lathe([0, 0, 0], sit ? [[0.2, -0.08], [0.215, 0.05], [0.17, 0.3], [0.165, 0.42], [0.06, 0.52]] : [[0.225, -0.3], [0.2, 0.0], [0.165, 0.28], [0.165, 0.42], [0.06, 0.52]], cloth, 12, true, [1, 1, 0.74]);
    if (!sit) torso.lathe([0, 0, 0], [[0.215, -0.74], [0.19, -0.28]], dark, 12, true, [1, 1, 0.76]); // kain
  } else {
    torso.lathe([0, 0, 0], [[0.165, -0.1], [0.17, 0.08], [0.19, 0.34], [0.17, 0.46], [0.06, 0.53]], cloth, 12, true, [1, 1, 0.64]);
    if (look === 'man') torso.lathe([0, 0, 0], [[0.195, sit ? -0.1 : -0.3], [0.185, 0.02], [0.18, 0.04]], '#5a2438', 12, true, [1, 1, 0.7]); // sampin
    if (look === 'boatman') {
      for (const x of [-0.09, 0.09]) torso.box([x, 0.24, 0.115], [0.13, 0.34, 0.06], '#e2662a'); // life vest
      torso.box([0, 0.24, -0.115], [0.31, 0.34, 0.05], '#e2662a');
    }
  }
  torso.rod([0, 0.5, 0], [0, 0.6, 0.01], 0.05, 0.05, skin, 8);
  torso.ball([0, 0.7, 0.015], 0.112, skin, [0.9, 1.12, 0.98], 12);
  torso.box([0, 0.69, 0.125], [0.028, 0.045, 0.035], skin);
  for (const x of [-0.04, 0.04]) torso.box([x, 0.725, 0.113], [0.022, 0.018, 0.02], '#1d1512');
  if (look === 'woman') {
    torso.ball([0, 0.715, -0.012], 0.135, dark, [0.95, 1.12, 0.95], 12);
    torso.box([0, 0.705, 0.075], [0.15, 0.17, 0.09], skin); // the face, framed
    for (const x of [-0.035, 0.035]) torso.box([x, 0.725, 0.121], [0.02, 0.016, 0.01], '#1d1512');
    torso.lathe([0, 0, 0], [[0.185, 0.4], [0.16, 0.5], [0.105, 0.61]], dark, 12, true, [1, 1, 0.85]);
  } else if (look === 'man') {
    torso.rod([0, 0.765, 0], [0, 0.865, -0.005], 0.112, 0.102, '#16161a', 14); // songkok
  } else if (look === 'tourist') {
    torso.lathe([0, 0.755, 0], [[0.23, 0], [0.13, 0.015], [0.12, 0.11], [0.04, 0.14]], '#e6d3a0', 14); // straw hat
    torso.box([0, 0.727, 0.12], [0.13, 0.035, 0.02], '#15181c'); // sunglasses
    torso.box([0.02, 0.2, 0.15], [0.12, 0.085, 0.07], '#202227'); // camera
  } else {
    torso.ball([0, 0.755, 0], 0.118, '#24436b', [0.95, 0.75, 1], 12); // cap
    torso.box([0, 0.765, 0.13], [0.15, 0.015, 0.12], '#24436b');
  }
  body.add(torso.mesh());

  const limb = (at: V, make: (s: Solid) => void): THREE.Group => {
    const g = new THREE.Group();
    const s = new Solid();
    make(s);
    g.add(s.mesh());
    g.position.set(...at);
    body.add(g);
    return g;
  };
  const trousers = look === 'man' || look === 'woman' ? dark : look === 'tourist' ? new THREE.Color('#c9b68a') : new THREE.Color('#33373d');
  const legs = [-1, 1].map((x) =>
    limb([x * 0.085, 0, 0], (s) => {
      if (sit) {
        s.rod([0, 0, 0], [0, 0.02, 0.38], 0.082, 0.066, trousers);
        s.rod([0, 0.02, 0.38], [0, -0.3, 0.42], 0.062, 0.05, trousers);
        s.box([0, -0.31, 0.47], [0.08, 0.05, 0.21], '#3a2c24');
      } else {
        s.rod([0, -0.76, 0], [0, 0, 0], 0.055, 0.082, trousers);
        s.box([0, -0.79, 0.04], [0.085, 0.06, 0.23], '#3a2c24');
      }
    }),
  );
  const arms = [-1, 1].map((x) =>
    limb([x * 0.2, 0.43, 0], (s) => {
      const hand: V = sit ? [x * -0.05, -0.36, 0.26] : [x * 0.05, -0.5, 0.05];
      const elbow: V = sit ? [x * 0.03, -0.26, 0.04] : [x * 0.04, -0.26, -0.01];
      s.rod([0, 0, 0], elbow, 0.05, 0.043, cloth);
      s.rod(elbow, hand, 0.042, 0.035, look === 'boatman' ? skin : cloth);
      s.ball(hand, 0.045, skin, [1, 1, 1], 8);
    }),
  );
  if (look === 'boatman' && sit) {
    arms[1].rotation.x = 0.95; // one hand back on the tiller
    arms[1].rotation.z = -0.25;
  }
  root.traverse((o) => { o.castShadow = false; });

  return {
    root,
    stride(metres) {
      if (sit) return;
      const swing = metres === null ? 0 : Math.sin((metres / 0.72) * Math.PI) * (look === 'woman' ? 0.3 : 0.5);
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.8;
      arms[1].rotation.x = swing * 0.8;
      body.position.y = HIP + (metres === null ? 0 : Math.abs(Math.cos((metres / 0.72) * Math.PI)) * 0.03 - 0.015);
    },
    wave(t) {
      arms.forEach((a, i) => { a.rotation.x = -2.7 + 0.45 * Math.sin(t * 7 + i * 2); });
    },
  };
}
