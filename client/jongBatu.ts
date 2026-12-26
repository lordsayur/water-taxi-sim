import * as THREE from 'three';
import { JONG_BATU } from '../shared/islands';
import { lettering } from './boatModel';
import { lightAtNight } from './weather';
import { Solid, type V } from './solid';

// Jong Batu, after photographs: tilted beds of brown and rust stone, steep at the bow, under a
// cap of dark earth with a few saplings; rubble at its foot, and the No. 43 light beside it.

const noise = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const BEDS = ['#8f7b66', '#a88c70', '#7b6a5a', '#a98468', '#9c8468', '#c0a583', '#96705a', '#857463'];

/** The outcrop: ring upon ring, each bed standing in or out a little from the next. */
function rock(s: Solid): void {
  const [ring, rise] = [64, 22];
  const { rx, rz } = JONG_BATU;
  /** Height of the back of the rock along its length: highest just behind the bow (-x). */
  const crest = (x: number) => 8.8 - 3.4 * THREE.MathUtils.smoothstep(x, -4, rx) + 0.5 * Math.sin(x * 1.3);
  /** Beds dip steeply towards the bow. */
  const bed = (x: number, y: number, z: number) => (x * 0.62 + y * 0.72 + z * 0.16) / 0.85 + 0.35 * Math.sin(z * 0.8 + y * 0.5);
  const at = (i: number, j: number): V => {
    const a = ((i % ring) / ring) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const t = j / rise;
    // Walls to four fifths of the way, then in over the top.
    const wall = Math.min(1, t / 0.8);
    const over = Math.max(0, (t - 0.8) / 0.2);
    const k = (1.06 - 0.24 * wall ** 2) * (1 - over);
    let x = Math.sign(ca) * Math.abs(ca) ** 0.75 * rx * k;
    let z = Math.sign(sa) * Math.abs(sa) ** 0.75 * rz * k;
    const y = -1.4 + (crest(x) + 1.4) * (wall ** 0.9 * 0.93 + 0.07 * Math.sin((over * Math.PI) / 2));
    x -= (1 - over) * Math.max(0, -ca) * wall * 1.3; // the bow leans out
    const b = bed(x, y, z);
    const step = 1 + (1 - over) * ((noise(Math.floor(b)) - 0.5) * 0.13 + (noise((i % ring) * 7 + j * 31) - 0.5) * 0.05);
    x *= step;
    z *= step;
    return [x, y, z];
  };
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const [p, q, r, n] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  const tri = (...abc: V[]) => {
    [p, q, r].forEach((v, i) => v.set(...abc[i]));
    n.subVectors(q, p).cross(r.clone().sub(p)).normalize();
    const mid = p.clone().add(q).add(r).divideScalar(3);
    const b = Math.floor(bed(mid.x, mid.y, mid.z));
    const speck = noise(mid.x * 3 + mid.y * 5 + mid.z);
    if (n.y > 0.55 && mid.y > 4) c.set(speck > 0.75 ? '#5d6b38' : '#51463a');
    else if (mid.y < 0.7) c.set('#57503f');
    else c.set(BEDS[((b % BEDS.length) + BEDS.length) % BEDS.length]);
    // Earth washed down from the cap.
    if (mid.y > crest(mid.x) - 2.4 && mid.x > -5 && mid.x < 1.5 && speck > 0.25) c.lerp(new THREE.Color('#4b4035'), 0.75);
    c.multiplyScalar(0.86 + speck * 0.26);
    for (const v of abc) {
      pos.push(...v);
      col.push(c.r, c.g, c.b);
    }
  };
  for (let j = 0; j < rise; j++) for (let i = 0; i < ring; i++) {
    const [a, b, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    tri(a, d, b);
    tri(a, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  s.take(g);
  // The mud it stands on, and fallen blocks, most of them astern.
  s.lathe([0, 0, 0], [[1.22, -2], [1.16, 0.1], [0.9, 0.5]], '#5f5645', 26, false, [rx, 1, rz]);
  for (let k = 0; k < 46; k++) {
    const a = k < 26 ? (noise(k) - 0.5) * 1.7 : noise(k) * Math.PI * 2;
    const [d, size] = [1.03 + noise(k + 90) * 0.16, 0.35 + noise(k + 50) * 0.75];
    s.box([Math.cos(a) * rx * d, 0.25 + noise(k + 20) * 0.5, Math.sin(a) * rz * d], [size * 1.7, size * 0.7, size * 1.1], BEDS[k % BEDS.length], [noise(k + 1), a, noise(k + 2) * 0.7]);
  }
}

/** A thin tree: a stem that forks, bare or in leaf. */
function sapling(s: Solid, foot: V, h: number, seed: number, bark: string, leaves: string | null): void {
  const grow = (a: V, dir: V, len: number, r: number, depth: number, key: number) => {
    const b = a.map((v, i) => v + dir[i] * len) as V;
    s.rod(a, b, r, r * 0.6, bark, 5);
    if (leaves && depth < 2) s.add(new THREE.IcosahedronGeometry(len * 0.62, 0), leaves, new THREE.Matrix4().makeScale(1, 0.75, 1).setPosition(...b));
    if (!depth) return;
    for (let k = 0; k < 3; k++) {
      const turn = key * 1.7 + k * 2.1;
      const lean = 0.45 + noise(key * 3 + k) * 0.35;
      const d = new THREE.Vector3(dir[0] + Math.cos(turn) * lean, dir[1], dir[2] + Math.sin(turn) * lean).normalize();
      grow(b, [d.x, d.y, d.z], len * (0.62 + noise(key + k) * 0.15), r * 0.6, depth - 1, key * 3 + k + 1);
    }
  };
  grow(foot, [0.08, 0.99, 0], h * 0.4, h * 0.018, leaves ? 2 : 3, seed);
}

/** The red river light, No. 43, on its concrete pad. */
function light(s: Solid, glow: Solid): void {
  const [x, z] = JONG_BATU.light;
  const [RED, RAIL] = ['#c93f3a', '#d2504a'];
  s.box([x, 0.2, z], [4.6, 1.2, 3.6], '#77705f').box([x, 0.86, z], [5, 0.24, 4], '#8b8474');
  s.rod([x, 0.9, z], [x, 7.6, z], 0.5, 0.5, RED, 14);
  s.box([x, 7.7, z], [2.9, 0.16, 2.9], RED);
  for (const e of [-1.4, 1.4]) for (const f of [-1.4, 1.4]) s.bar([x + e, 7.7, z + f], [x + e, 9.2, z + f], 0.08, 0.08, RAIL);
  for (const y of [8.45, 9.2]) for (const e of [-1.4, 1.4]) {
    s.bar([x - 1.4, y, z + e], [x + 1.4, y, z + e], 0.08, 0.08, RAIL);
    s.bar([x + e, y, z - 1.4], [x + e, y, z + 1.4], 0.08, 0.08, RAIL);
  }
  // The ladder leans on the bow side.
  const [lo, hi] = [[x - 1.9, 1, z], [x - 1.55, 8.6, z]] as V[];
  for (const e of [-0.3, 0.3]) s.bar([lo[0], lo[1], z + e], [hi[0], hi[1], z + e], 0.09, 0.09, RAIL);
  for (let k = 1; k < 13; k++) {
    const [lx, ly] = [lo[0] + ((hi[0] - lo[0]) * k) / 13, lo[1] + ((hi[1] - lo[1]) * k) / 13];
    s.bar([lx, ly, z - 0.3], [lx, ly, z + 0.3], 0.06, 0.06, RAIL);
  }
  s.box([x, 8.6, z], [0.8, 1.7, 0.8], '#6d7478').rod([x, 9.4, z], [x, 10.5, z], 0.05, 0.05, '#8a9296');
  s.box([x, 10.6, z], [0.9, 0.06, 0.7], '#27364a', [0.35, 0, 0]);
  s.box([x - 0.35, 8.75, z + 1.47], [1.5, 1, 0.05], '#f4f4f0');
  glow.ball([x, 9.75, z], 0.2, '#ff5a4a', [1, 1.2, 1], 8);
}

export function buildJongBatu(): THREE.Group {
  const [s, glow] = [new Solid(), new Solid()];
  rock(s);
  sapling(s, [-5.6, 8.2, 1.4], 4.6, 2, '#b9ad93', '#6d8a3c');
  sapling(s, [-3.4, 8.3, 2.2], 3.8, 5, '#b9ad93', '#7d9a45');
  sapling(s, [-4.6, 8.3, -1.8], 4.2, 9, '#a89c84', '#5f7d36');
  sapling(s, [1.2, 7.4, -2], 2.6, 4, '#a89c84', '#6d8a3c');
  sapling(s, [5.4, 5.4, 1.6], 4.4, 7, '#dcd8cc', null);
  light(s, glow);
  const g = new THREE.Group();
  const body = s.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  body.castShadow = body.receiveShadow = true;
  const number = lettering('43', 1.5, 0.95);
  number.position.set(JONG_BATU.light[0] - 0.35, 8.75, JONG_BATU.light[1] + 1.51);
  g.add(body, glow.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true }), 0xff3322, 3)), number);
  g.position.set(JONG_BATU.x, 0, JONG_BATU.z);
  g.rotation.y = JONG_BATU.yaw;
  return g;
}
