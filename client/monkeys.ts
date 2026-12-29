import * as THREE from 'three';
import { Solid } from './solid';

// Proboscis monkeys (bekantan), sitting out on the mangrove crowns of the islets as they do by
// rivers, on the side the boats pass. Now and then one leaps to another crown.
// ponytail: they sit, turn and leap, no more; upgrade path is jointed ones like client/people.ts.

export interface Perch { at: THREE.Vector3; yaw: number }

const [FUR, BACK, LIMB, PALE, FACE] = ['#b0622f', '#7f3f1f', '#a89c8c', '#e6cfa6', '#d08a62'];

/** Facing +z, seat at the origin, about 0.8 m tall: the male, with the nose. */
function monkey(leaping = false): THREE.BufferGeometry {
  const s = new Solid();
  s.tube([[0, 0.1, -0.02], [0, 0.32, 0], [0, 0.5, 0.03]], [[0.2, 0.18], [0.2, 0.19], [0.13, 0.11]], FUR, 9);
  s.ball([0, 0.24, 0.09], 0.16, PALE, [0.95, 1.15, 0.8], 8);
  s.ball([0, 0.4, -0.07], 0.15, BACK, [1.05, 1.1, 0.7], 8);
  s.ball([0, 0.66, 0.05], 0.125, FUR, [1, 1, 1], 9);
  s.ball([0, 0.73, 0.01], 0.11, BACK, [1, 0.7, 1], 8);
  s.ball([0, 0.65, 0.12], 0.095, FACE, [0.95, 1, 0.65], 8);
  s.tube([[0, 0.67, 0.18], [0, 0.62, 0.235], [0, 0.55, 0.235]], [0.022, 0.036, 0.028], FACE, 7);
  for (const e of [-1, 1]) {
    s.ball([e * 0.04, 0.69, 0.175], 0.014, '#17120e', [1, 1, 1], 5);
    s.ball([e * 0.125, 0.67, 0.04], 0.03, FACE, [0.5, 1, 0.8], 5);
    if (leaping) {
      s.tube([[e * 0.13, 0.48, 0.03], [e * 0.2, 0.68, 0.16], [e * 0.17, 0.92, 0.26]], [0.05, 0.04, 0.03], LIMB, 6);
      s.tube([[e * 0.1, 0.12, 0], [e * 0.17, -0.12, -0.05], [e * 0.14, -0.42, -0.14]], [0.075, 0.05, 0.035], LIMB, 6);
    } else {
      s.tube([[e * 0.13, 0.48, 0.03], [e * 0.22, 0.32, 0.14], [e * 0.17, 0.22, 0.29]], [0.05, 0.04, 0.03], LIMB, 6);
      s.tube([[e * 0.11, 0.08, 0.03], [e * 0.21, 0.27, 0.24], [e * 0.18, 0, 0.33]], [0.075, 0.055, 0.035], LIMB, 6);
    }
  }
  s.tube(leaping ? [[0, 0.1, -0.15], [0, 0.05, -0.45], [0, 0.2, -0.85]] : [[0, 0.08, -0.15], [0, -0.12, -0.27], [0, -0.55, -0.3]], [0.03, 0.026, 0.022], PALE, 5);
  return s.geometry();
}

const HOP = 1.1; // seconds in the air
/** One troop to a list of perches, always with some left free to leap to. Call the answer every frame. */
export function addMonkeys(scene: THREE.Scene, troops: Perch[][]): (t: number, x: number, z: number, day: number) => void {
  const [sat, flying] = [monkey(), monkey(true)];
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const o = new THREE.Object3D();
  const all = troops.filter((p) => p.length > 2).map((perches, n) => {
    const count = Math.ceil(perches.length * 0.65);
    const sitting = new THREE.InstancedMesh(sat, paint.clone(), count);
    const leaper = new THREE.Mesh(flying, paint);
    leaper.visible = false;
    sitting.castShadow = true;
    const at = Array.from({ length: count }, (_, i) => i); // whose perch is whose
    // The first is the big male, the rest females and young.
    const size = at.map((i) => (i ? 0.85 + ((i * 0.618) % 1) * 0.35 : 1.6));
    const put = (i: number, turn: number, scale = size[i]) => {
      const { at: p, yaw } = perches[at[i]];
      o.position.copy(p);
      o.rotation.set(0, yaw + turn, 0);
      o.scale.setScalar(scale);
      o.updateMatrix();
      sitting.setMatrixAt(i, o.matrix);
    };
    at.forEach((i) => put(i, 0));
    sitting.boundingSphere = new THREE.Sphere().setFromPoints(perches.map((p) => p.at));
    sitting.boundingSphere.radius += 2;
    scene.add(sitting, leaper);
    return { perches, sitting, leaper, at, size, put, hop: null as { i: number; to: number; from: number } | null, next: 3 + n * 2 };
  });
  return (t, x, z, day) => {
    for (const m of all) {
      const { center } = m.sitting.boundingSphere!;
      const near = Math.hypot(center.x - x, center.z - z) < 260;
      m.sitting.visible = near;
      m.leaper.visible = near && !!m.hop;
      if (!near) continue;
      m.at.forEach((_, i) => m.put(i, 0.5 * Math.sin(t * 0.35 + i * 2.3) * Math.sin(t * 0.13 + i), m.hop?.i === i ? 0 : m.size[i]));
      m.sitting.instanceMatrix.needsUpdate = true;
      if (!m.hop && t > m.next && day > 0.25) { // they sleep at night
        const i = Math.floor(Math.random() * m.at.length);
        const here = m.perches[m.at[i]].at;
        const to = m.perches.findIndex((p, k) => !m.at.includes(k) && p.at.distanceTo(here) < 9);
        if (to >= 0) m.hop = { i, to, from: t };
        m.next = t + (to >= 0 ? 4 + Math.random() * 6 : 0.5);
      }
      if (!m.hop) continue;
      const k = Math.min(1, Math.max(0, (t - m.hop.from) / HOP));
      const [a, b] = [m.perches[m.at[m.hop.i]].at, m.perches[m.hop.to].at];
      m.leaper.position.lerpVectors(a, b, k).y += 4 * 1.5 * k * (1 - k);
      m.leaper.rotation.set(0.9 * k, Math.atan2(b.x - a.x, b.z - a.z), 0, 'YXZ');
      m.leaper.scale.setScalar(m.size[m.hop.i]);
      if (k < 1) continue;
      m.at[m.hop.i] = m.hop.to;
      m.hop = null;
    }
  };
}
