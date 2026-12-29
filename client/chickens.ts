import * as THREE from 'three';
import { BREEDS, FLOCK, COOP_HOLDS, roost, type Breed, type Hen } from '../shared/chickens';
import { COOP, YARD, isletY } from '../shared/home';
import { PAINT_MANY, Solid } from './solid';

// The chickens on the player's islet (shared/chickens.ts), those running about, the one in her hands
// and those in the cage: five instanced meshes for them all. Plumage is modelled in greys, tinted by breed.

/** Facing +z, feet at y = 0, about 0.45 m tall. Each part turns about its own origin, put at these joints. */
const [NECK, WING, HIP]: [number, number, number][] = [[0, 0.27, 0.11], [0.092, 0.29, 0.05], [0.045, 0.16, 0]];
function parts(): Record<'body' | 'head' | 'face' | 'wing' | 'leg', THREE.BufferGeometry> {
  const [body, head, face, wing, leg] = Array.from({ length: 5 }, () => new Solid());
  body.tube([[0, 0.29, -0.13], [0, 0.235, -0.04], [0, 0.225, 0.05], [0, 0.27, 0.12]], [0.055, 0.108, 0.104, 0.062], '#ffffff', 10);
  for (const [x, y, z, g] of [[0, 0.5, -0.27, '#777777'], [-0.04, 0.45, -0.3, '#8f8f8f'], [0.04, 0.45, -0.3, '#8f8f8f'], [-0.02, 0.38, -0.33, '#666666'], [0.02, 0.38, -0.33, '#666666']] as const)
    body.tube([[x * 0.4, 0.29, -0.13], [x, (y + 0.31) / 2 + 0.03, z * 0.72], [x, y, z]], [[0.035, 0.028], [0.032, 0.026], [0.01, 0.012]], g, 6);
  head.tube([[0, -0.03, -0.015], [0, 0.06, 0.02], [0, 0.13, 0.03]], [0.066, 0.046, 0.034], '#f0f0f0', 8);
  head.ball([0, 0.16, 0.04], 0.044, '#ffffff', [0.92, 1, 1.05], 9);
  for (const [y, z, r] of [[0.205, 0.062, 0.017], [0.215, 0.036, 0.021], [0.204, 0.01, 0.017]]) face.ball([0, y, z], r, '#e0281e', [0.45, 1.2, 0.8], 6);
  face.rod([0, 0.158, 0.076], [0, 0.148, 0.118], 0.016, 0.002, '#f0b02e', 7);
  for (const e of [-1, 1]) {
    face.ball([e * 0.012, 0.122, 0.076], 0.014, '#e0281e', [0.6, 1.4, 0.7], 6);
    face.ball([e * 0.037, 0.172, 0.057], 0.0115, '#fff6dd', [0.6, 1, 1], 7);
    face.ball([e * 0.0425, 0.172, 0.06], 0.0065, '#120d08', [0.6, 1, 1], 6);
  }
  wing.ball([0, -0.05, -0.065], 0.085, '#c9c9c9', [0.3, 0.85, 1.35], 9);
  wing.ball([0, -0.065, -0.13], 0.06, '#8c8c8c', [0.28, 0.7, 1.3], 8);
  leg.rod([0, 0.01, 0], [0, -0.155, 0.005], 0.017, 0.009, '#eaa52c', 6);
  for (const a of [-0.55, 0, 0.55, Math.PI]) leg.rod([0, -0.152, 0.005], [Math.sin(a) * 0.055, -0.156, 0.005 + Math.cos(a) * (a > 3 ? 0.03 : 0.06)], 0.008, 0.004, '#eaa52c', 5);
  return { body: body.geometry(), head: head.geometry(), face: face.geometry(), wing: wing.geometry(), leg: leg.geometry() };
}

export interface Coop {
  /** `held` is where the one in hand is, in home axes: middle, and which way she faces. */
  draw(t: number, hens: Hen[], cage: Breed[], held: { at: THREE.Vector3; yaw: number } | null, eye: THREE.Vector3): void;
}
export function buildChickens(home: THREE.Object3D): Coop {
  const all = new THREE.Group();
  home.add(all);
  const MOST = FLOCK + COOP_HOLDS + 1;
  const made = parts();
  const mesh = Object.fromEntries(Object.entries(made).map(([k, g]) => {
    const m = new THREE.InstancedMesh(g, PAINT_MANY, k === 'wing' || k === 'leg' ? MOST * 2 : MOST);
    if (k !== 'face' && k !== 'leg') m.setColorAt(0, new THREE.Color());
    m.castShadow = true;
    m.frustumCulled = false; // its bounds would be those of the first frame
    all.add(m);
    return [k, m];
  })) as unknown as Record<keyof typeof made, THREE.InstancedMesh>;
  const tints = Object.fromEntries(Object.entries(BREEDS).map(([k, b]) => [k, new THREE.Color(b.tint)])) as Record<Breed, THREE.Color>;
  const [base, part, turn, euler, at, size] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
  let n = 0;
  const pose = (m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, k = 1) =>
    m.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size.setScalar(k));
  /** One bird: `peck` 0 to 1 head down, `flap` 0 to 1 wings open, `step` the swing of her legs. */
  const bird = (breed: Breed, x: number, y: number, z: number, yaw: number, peck: number, flap: number, step: number, roll = 0) => {
    pose(base, x, y, z, peck * 0.35, yaw, roll, BREEDS[breed].size);
    const put = (m: THREE.InstancedMesh, i: number, j: [number, number, number], side: number, rx: number, rz: number) => {
      m.setMatrixAt(i, pose(part, j[0] * side, j[1], j[2], rx, 0, rz).premultiply(base));
      if (m.instanceColor) m.setColorAt(i, tints[breed]);
    };
    put(mesh.body, n, [0, 0, 0], 1, 0, 0);
    for (const m of [mesh.head, mesh.face]) put(m, n, NECK, 1, peck * 1.75 + Math.sin(step * 2) * 0.12, 0);
    [-1, 1].forEach((e, i) => {
      put(mesh.wing, n * 2 + i, WING, e, 0, e * flap * 1.9);
      put(mesh.leg, n * 2 + i, HIP, e, Math.sin(step + i * Math.PI) * 0.7 - peck * 0.35, 0);
    });
    n++;
  };
  /** Head down for a few quick pecks, up for a look round. */
  const pecks = (t: number) => (Math.sin(t * 0.9) > 0 ? Math.max(0, Math.sin(t * 7)) ** 0.6 : 0);
  return {
    draw(t, hens, cage, held, eye) {
      home.worldToLocal(at.copy(eye));
      all.visible = Math.hypot(at.x, at.z - YARD.v) < 110;
      if (!all.visible) return;
      n = 0;
      hens.forEach((h, i) => {
        const wild = h.mood === 'flee' || h.up > 0;
        if (h.mood === 'held') {
          if (held) bird(h.breed, held.at.x, held.at.y - 0.22 * BREEDS[h.breed].size, held.at.z, held.yaw, 0, 0.45 + 0.45 * Math.sin(t * 31), t * 19, Math.sin(t * 13) * 0.2);
        } else bird(h.breed, h.u, h.y, h.v, h.yaw, h.mood === 'peck' ? pecks(t + i * 3.1) : 0, h.up > 0 ? 0.5 + 0.5 * Math.sin(t * 34) : wild ? 0.3 + 0.2 * Math.sin(t * 28) : 0, h.speed > 0.05 ? h.gone * 13 : 0);
      });
      const y = isletY(Math.hypot(COOP.u, COOP.v - YARD.v) / YARD.r) + 0.05;
      cage.forEach((breed, i) => {
        const { u, v } = roost(i);
        bird(breed, u, y, v, i * 2.4 + 0.5 * Math.sin(t * 0.4 + i), pecks(t * 0.8 + i * 1.7), 0, 0);
      });
      for (const [k, m] of Object.entries(mesh)) {
        m.count = k === 'wing' || k === 'leg' ? n * 2 : n;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
