import * as THREE from 'three';
import { CLOSED } from '../shared/careers';
import { onRiver } from '../shared/islands';
import { PAINT_MANY, Solid } from './solid';

// What the services work with that is not on their boats (shared/careers.ts): the buoys round closed water, and the ladder a
// kitten comes down.

/** Red and white buoys round the waters where nobody may fish: one draw for all of them. They ride the waves near by. */
export function makeBuoys(scene: THREE.Scene): (surface: (x: number, z: number) => number, eye: THREE.Vector3) => void {
  const s = new Solid();
  s.lathe([0, -0.35, 0], [[0.05, 0], [0.42, 0.12], [0.46, 0.4], [0.4, 0.55], [0.13, 0.7]], '#d8322a', 14);
  s.rod([0, 0.3, 0], [0, 1.5, 0], 0.09, 0.07, '#f4f4f0', 8);
  s.rod([0, 0.75, 0], [0, 1.05, 0], 0.1, 0.095, '#d8322a', 8);
  // The board: no fishing, a red ring with a bar across, to both sides.
  for (const e of [-1, 1]) {
    s.rod([0, 1.75, e * 0.02], [0, 1.75, e * 0.05], 0.34, 0.34, '#d8322a', 18);
    s.rod([0, 1.75, e * 0.05], [0, 1.75, e * 0.055], 0.26, 0.26, '#f7f7f3', 18);
    s.bar([-0.19, 1.94, e * 0.06], [0.19, 1.56, e * 0.06], 0.07, 0.02, '#d8322a');
  }
  const at = CLOSED.flatMap(({ x, z, r }) => Array.from({ length: 9 }, (_, i) => [x + Math.cos(i * 0.698) * r, z + Math.sin(i * 0.698) * r])).filter(([x, z]) => onRiver(x, z, 2));
  const mesh = new THREE.InstancedMesh(s.geometry(), PAINT_MANY, at.length);
  const m = new THREE.Matrix4();
  at.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeRotationY(i * 1.3).setPosition(x, 0, z)));
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return (surface, eye) => {
    let near = false;
    at.forEach(([x, z], i) => {
      if (Math.hypot(x - eye.x, z - eye.z) > 150) return;
      near = true;
      mesh.setMatrixAt(i, m.makeRotationY(i * 1.3).setPosition(x, surface(x, z), z));
    });
    mesh.visible = near || CLOSED.some((c) => Math.hypot(c.x - eye.x, c.z - eye.z) < 420);
    if (near) mesh.instanceMatrix.needsUpdate = true;
  };
}

/** Metres of ladder as built; it is stretched to what it has to span. */
const LADDER = 8;
/** The ladder, its foot at the group's own place: `span` stretches it from there to `to`, `up` 0 to 1 how far it is out. */
export function makeLadder(scene: THREE.Scene): { root: THREE.Object3D; span(from: THREE.Vector3, to: THREE.Vector3, up: number): void } {
  const s = new Solid();
  for (const e of [-0.24, 0.24]) s.bar([e, 0, 0], [e, 0, LADDER], 0.06, 0.09, '#c3cbd1');
  for (let i = 0; i < 24; i++) s.bar([-0.24, 0, 0.2 + i * 0.33], [0.24, 0, 0.2 + i * 0.33], 0.04, 0.04, i % 6 ? '#dfe4e8' : '#d8322a');
  const root = s.mesh();
  root.visible = false;
  scene.add(root);
  return {
    root,
    span(from, to, up) {
      root.position.copy(from);
      root.lookAt(to);
      root.scale.set(1, 1, Math.max(0.02, (from.distanceTo(to) / LADDER) * up));
    },
  };
}
