import * as THREE from 'three';
import { ISLANDS, SWAMP } from '../shared/islands';
import { PAINT, Solid } from './solid';

// Si Buaya, the river's crocodile (shared/croc.ts): some 5 m of him, built in code. Afloat, only his back, his
// eyes and his nostrils are out, and with the eyes shut he is a log. Also the boards that warn of him.

export interface CrocPose {
  x: number;
  z: number;
  yaw: number;
  roll?: number;
  /** 0 afloat, 1 under. */
  depth: number;
  speed: number;
  /** 0 shut, 1 wide open. */
  eyes: number;
  jaws: number;
  /** A slipper in them. */
  loot: boolean;
}

const [SKIN, BACK, RIDGE, BELLY, TOOTH] = ['#59603f', '#434a30', '#333923', '#b9b184', '#f3edda'];

/** Nose to +z, the waterline at y = 0. */
export function buildBuaya(): { root: THREE.Group; pose: (p: CrocPose, water: number, t: number, day: number) => void } {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const ridge = (s: Solid, z: number, x: number, y: number, size: number) => s.rod([x, y - size * 0.3, z + size * 0.3], [x, y + size, z - size * 0.5], size * 0.62, 0.008, RIDGE, 5);

  const trunk = new Solid();
  trunk.tube([[0, -0.2, -1], [0, -0.17, -0.6], [0, -0.15, 0], [0, -0.14, 0.6], [0, -0.12, 1.05]], [[0.3, 0.24], [0.44, 0.3], [0.52, 0.32], [0.42, 0.28], [0.29, 0.2]], SKIN, 16);
  trunk.tube([[0, -0.28, -0.9], [0, -0.28, 0], [0, -0.24, 1]], [[0.3, 0.2], [0.45, 0.23], [0.25, 0.14]], BELLY, 14);
  trunk.tube([[0, -0.05, -0.95], [0, 0, -0.4], [0, 0.02, 0.2], [0, 0, 0.8]], [[0.2, 0.13], [0.33, 0.16], [0.37, 0.16], [0.24, 0.12]], BACK, 14);
  for (let i = 0; i < 9; i++) for (const x of [-0.24, -0.08, 0.08, 0.24]) ridge(trunk, -0.85 + i * 0.2, x * (1 - Math.abs(i - 4.5) * 0.07), 0.13 - Math.abs(x) * 0.22 - Math.abs(i - 5) * 0.012, 0.07);
  // Head: broad at the cheeks, a long snout, the eyes and nostrils on top of it all.
  trunk.tube([[0, -0.08, 0.95], [0, -0.04, 1.2], [0, -0.02, 1.45], [0, -0.03, 1.62]], [[0.27, 0.18], [0.33, 0.16], [0.29, 0.13], [0.2, 0.1]], SKIN, 16);
  trunk.tube([[0, -0.03, 1.55], [0, -0.035, 1.85], [0, -0.03, 2.2], [0, -0.02, 2.42]], [[0.21, 0.09], [0.155, 0.07], [0.14, 0.06], [0.13, 0.065]], SKIN, 14);
  for (const e of [-1, 1]) {
    trunk.ball([e * 0.055, 0.045, 2.42], 0.045, BACK, [1, 0.8, 1.2], 8);
    trunk.ball([e * 0.055, 0.072, 2.44], 0.016, '#15170f', [1, 0.6, 1], 6);
    trunk.ball([e * 0.15, 0.1, 1.42], 0.1, SKIN, [0.95, 0.9, 1.25], 12); // brows
    for (let i = 0; i < 9; i++) trunk.rod([e * (0.185 - i * 0.0085), -0.075, 1.64 + i * 0.09], [e * (0.19 - i * 0.0085), -0.15 - (i % 3) * 0.012, 1.64 + i * 0.09], 0.017, 0.002, TOOTH, 5);
    for (const [z, s] of [[0.72, 1], [-0.72, -1]] as const) {
      trunk.tube([[e * 0.34, -0.22, z], [e * 0.66, -0.3, z + s * 0.06], [e * 0.78, -0.42, z + 0.26]], [0.12, 0.09, 0.06], SKIN, 9);
      for (const f of [-0.06, 0, 0.06]) trunk.rod([e * 0.78 + f, -0.43, z + 0.27], [e * 0.8 + f * 2, -0.46, z + 0.45], 0.03, 0.012, BACK, 5);
    }
  }
  root.add(trunk.mesh());

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.1, 1.3);
  const low = new Solid();
  low.tube([[0, -0.03, -0.05], [0, -0.03, 0.4], [0, -0.02, 0.85], [0, 0, 1.08]], [[0.24, 0.07], [0.15, 0.05], [0.115, 0.045], [0.095, 0.04]], BELLY, 12);
  low.tube([[0, 0.015, 0.1], [0, 0.02, 0.5], [0, 0.025, 0.95]], [[0.16, 0.02], [0.1, 0.02], [0.07, 0.02]], '#c77a6a', 10);
  for (const e of [-1, 1]) for (let i = 0; i < 7; i++) low.rod([e * (0.15 - i * 0.009), 0, 0.42 + i * 0.1], [e * (0.155 - i * 0.009), 0.085, 0.42 + i * 0.1], 0.015, 0.002, TOOTH, 5);
  jaw.add(low.mesh());
  root.add(jaw);
  // A selipar, crosswise in his teeth.
  const slipper = new Solid();
  slipper.pad([0, 0, 0], [0.62, 0.05, 0.24], 0.025, '#e8407a').pad([0, 0.03, 0], [0.6, 0.02, 0.22], 0.01, '#fff3e0');
  for (const e of [-1, 1]) slipper.tube([[0.2, 0.04, 0], [0.08, 0.12, e * 0.07], [-0.05, 0.04, e * 0.11]], [0.02, 0.022, 0.02], '#2f7fd0', 6);
  const loot = slipper.mesh();
  loot.position.set(0, 0.1, 0.85);
  jaw.add(loot);

  // The tail in three pieces, each swinging a little later than the one before.
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = root;
  const taper: [number, number][] = [[0.3, 0.24], [0.2, 0.2], [0.11, 0.16], [0.03, 0.06]];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.position.set(0, i ? 0 : -0.17, i ? -0.62 : -0.95);
    const s = new Solid();
    const [a, b] = [taper[i], taper[i + 1]];
    s.tube([[0, 0, 0.08], [0, 0.02, -0.3], [0, 0.03, -0.64]], [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], SKIN, 12);
    for (let k = 0; k < 4; k++) for (const x of i < 1 ? [-0.09, 0.09] : [0]) ridge(s, -0.05 - k * 0.15, x, a[1] + (b[1] - a[1]) * (k / 4) + 0.01, 0.1);
    g.add(s.mesh());
    parent.add(g);
    tail.push(g);
    parent = g;
  }

  // Gold, with a slit; they shine in the dark.
  const iris = new THREE.MeshBasicMaterial({ color: '#e8b62a' });
  const eyes = [-1, 1].map((e) => {
    const g = new THREE.Group();
    g.position.set(e * 0.165, 0.135, 1.46);
    const slit = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).scale(0.4, 1.7, 1), new THREE.MeshBasicMaterial({ color: '#0d0d08' }));
    slit.position.set(e * 0.03, 0.012, 0.055);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), iris), slit);
    root.add(g);
    return g;
  });
  const shine = new THREE.Color('#ffc23a');

  let swing = 0;
  let last = 0;
  let lift = 0;
  return {
    root,
    pose(p, water, t, day) {
      swing += Math.min(0.1, Math.max(0, t - last)) * (0.6 + p.speed * 2.6);
      last = t;
      const wag = 0.05 + Math.min(0.42, p.speed * 0.13);
      tail.forEach((g, i) => { g.rotation.y = Math.sin(swing - i * 0.9) * wag * (1 + i * 0.35); });
      // ponytail: he heaves with the water under his middle only; upgrade path is shipLie over his length.
      lift += ((p.loot && p.depth < 0.5 ? 1 : 0) - lift) * 0.06; // head up, to be seen with it
      root.position.set(p.x, water + 0.02 + lift * 0.12 - p.depth * 1.5 + Math.sin(t * 0.9) * 0.015, p.z);
      root.rotation.set(-p.jaws * 0.12 - lift * 0.17, p.yaw - Math.sin(swing) * wag * 0.18, (p.roll ?? 0) + Math.sin(t * 0.7) * 0.02);
      jaw.rotation.x = p.jaws * 0.75;
      loot.visible = p.loot;
      const open = p.eyes * (Math.sin(t * 1.1) > 0.985 ? 0.1 : 1);
      for (const g of eyes) g.scale.set(1, Math.max(0.02, open), 1);
      for (const g of eyes) g.visible = open > 0.03;
      iris.color.copy(shine).multiplyScalar(0.85 + 0.9 * (1 - day));
    },
  };
}

/** The boards at the way into his swamp, facing the boats that come from the west. */
export function addWarnings(scene: THREE.Scene): void {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 320];
  const x = c.getContext('2d')!;
  x.fillStyle = '#f7c51e';
  x.fillRect(0, 0, 512, 320);
  x.lineWidth = 16;
  x.strokeStyle = '#17140c';
  x.strokeRect(16, 16, 480, 288);
  x.fillStyle = '#17140c';
  x.textAlign = 'center';
  x.font = '900 84px system-ui, sans-serif';
  x.fillText('AWAS!', 256, 108);
  x.font = '900 72px system-ui, sans-serif';
  x.fillText('BUAYA 🐊', 256, 192);
  x.font = '700 38px system-ui, sans-serif';
  x.fillText('Jaga selipar biskita', 256, 260);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
  const s = new Solid();
  // At the water's edge of the two thickets either side of it.
  for (const { x: ix, z: iz, r } of ISLANDS.filter((i) => i.x < SWAMP.x - 15 && Math.hypot(i.x - SWAMP.x, i.z - SWAMP.z) < 50)) {
    const [px, y] = [ix - r - 0.6, 2.6];
    for (const e of [-0.8, 0.8]) s.rod([px + 0.08, -2, iz + e], [px + 0.08, y + 0.8, iz + e], 0.06, 0.06, '#7a5232', 7);
    s.pad([px + 0.03, y, iz], [0.05, 1.6, 2.5], 0.02, '#c9ccd0');
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), face);
    board.position.set(px - 0.01, y, iz);
    board.rotation.y = -Math.PI / 2;
    scene.add(board);
  }
  scene.add(s.mesh(PAINT));
}
