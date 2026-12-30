import * as THREE from 'three';
import { BENGKEL, walksOf, type Service } from '../shared/harbour';
import { DECK_Y } from '../shared/prefabs';
import { LIVERIES, boatGeometry, buildBoat } from './boatModel';
import { TRIM, casement, hang, sign, type Kit, type Wall } from './city';
import { baked, type V } from './solid';

// A workshop in the village (shared/harbour.ts, `house`): a timber house on stilts with a veranda, and
// a garage beside it that a boat sails into, joined to the walkway behind it by a bridge. Built in its own axes, +x to the river.

const F = DECK_Y;
/** Eaves and ridge of the house, then of the garage. */
const [EAVE, RIDGE, LOW, LOW_RIDGE] = [F + 3, F + 5.1, 4.5, 6.3];
/** The house's front wall, with the veranda before it, and where house and garage meet. */
const [FRONT, PARTY] = [3.4, 0.2];
const DARK = '#6b4a31';
const LOOKS = [
  { wood: ['#b08154', '#a8764a', '#b98b5e', '#9f6f45'], roof: '#96403a', shutter: '#2f8f8a', name: '#1f5a4c' },
  { wood: ['#a3917a', '#97866f', '#ad9b83', '#8f7d66'], roof: '#33718f', shutter: '#c9862c', name: '#21405c' },
];

export function bengkel(k: Kit, v: Service, { face: f }: NonNullable<Service['house']>, look: number): void {
  const { solid: s, wood, board, roof, lamp, pile } = k;
  const { x: X, z: Z, z0, z1 } = BENGKEL;
  const paint = LOOKS[look];
  const at = (x: number, y: number, z: number): V => [v.x + f * x, y, v.z + f * z];
  const face = (x: number, y: number, z: number, nx: number, nz: number): Wall => ({ at: at(x, y, z), n: [f * nx, f * nz] });

  /** A wall of lapped boards from one corner to the other, each leaning out over the one below. */
  const boards = (xa: number, za: number, xb: number, zb: number, y0: number, y1: number) => {
    const n = Math.round((y1 - y0) / 0.3);
    const h = (y1 - y0) / n;
    const along = za === zb;
    for (let i = 0; i < n; i++) {
      board.box(at((xa + xb) / 2, y0 + (i + 0.5) * h, (za + zb) / 2), along ? [Math.abs(xb - xa), h + 0.03, 0.1] : [0.1, h + 0.03, Math.abs(zb - za)], paint.wood[(i * 3 + (i >> 2)) % 4]);
      s.box(at((xa + xb) / 2, y0 + i * h + 0.015, (za + zb) / 2), along ? [Math.abs(xb - xa), 0.03, 0.17] : [0.17, 0.03, Math.abs(zb - za)], DARK); // the shadow under its edge
    }
  };
  /** A tin roof with its ridge along x, boarded gables, and white boards along the edges. */
  const gable = (xa: number, xb: number, za: number, zb: number, eave: number, ridge: number, walls: number[]) => {
    const [zm, half] = [(za + zb) / 2, (zb - za) / 2];
    const pitch = (ridge - eave) / half;
    const over = 0.7;
    const [x0, x1, low] = [xa - over, xb + over, eave - over * pitch + 0.12];
    const top = ridge + 0.12;
    for (const e of [-1, 1]) {
      const edge = zm + e * (half + over);
      roof.quad(at(x0, low, edge), at(x1, low, edge), at(x1, top, zm), at(x0, top, zm), paint.roof, true);
      s.box(at((x0 + x1) / 2, low - 0.04, edge), [x1 - x0, 0.2, 0.07], TRIM);
      for (const x of [x0, x1]) s.bar(at(x, low - 0.04, edge), at(x, top, zm), 0.07, 0.26, TRIM);
      for (let x = xa; x <= xb + 0.01; x += (xb - xa) / 6) wood.bar(at(x, eave - 0.02, zm + e * half), at(x, ridge - 0.02, zm), 0.1, 0.12, DARK); // rafters
    }
    s.bar(at(x0, top + 0.03, zm), at(x1, top + 0.03, zm), 0.36, 0.1, new THREE.Color(paint.roof).multiplyScalar(0.72));
    // The gables: tebar layar, upright boards stepped to the slope, with a sunburst of slats for the air.
    for (const x of walls) {
      const n = Math.round((half * 2) / 0.34);
      for (let i = 0; i < n; i++) {
        const z = -half + ((i + 0.5) * half * 2) / n;
        const h = (half - Math.abs(z)) * pitch;
        board.box(at(x, eave + h / 2, zm + z), [0.1, h, (half * 2) / n - 0.03], paint.wood[(i * 3) % 4]);
      }
      wood.box(at(x, eave, zm), [0.2, 0.2, half * 2 + 0.1], DARK);
    }
  };
  /** A crossed pair of finials at the top of a gable, as on the old houses. */
  const horns = (x: number, y: number, z: number) => { for (const e of [-1, 1]) s.bar(at(x, y - 0.35, z - e * 0.35), at(x, y + 0.55, z + e * 0.5), 0.08, 0.16, TRIM); };
  const rail = (a: [number, number], b: [number, number]) => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.28);
    for (const y of [0.18, 0.98]) s.bar(at(a[0], F + y, a[1]), at(b[0], F + y, b[1]), 0.09, 0.09, TRIM);
    for (let i = 1; i < n; i++) s.box(at(a[0] + ((b[0] - a[0]) * i) / n, F + 0.58, a[1] + ((b[1] - a[1]) * i) / n), [0.06, 0.74, 0.06], TRIM);
  };
  const tyre = (x: number, y: number, z: number, turned = false) =>
    s.add(new THREE.TorusGeometry(0.32, 0.13, 6, 14), '#2b2c2e', new THREE.Matrix4().makeRotationY(turned ? Math.PI / 2 : 0).setPosition(...at(x, y, z)), true);

  // --- the house ---
  for (const x of [-6.7, -3.3, 0, FRONT, 6.7]) {
    for (const z of [-6.7, -3.4, 0]) pile.rod(at(x, -4, z), at(x, F - 0.1, z), 0.2, 0.17, '#8d7a63', 9);
    wood.box(at(x, F - 0.28, -3.4), [0.2, 0.24, 7.1], DARK);
  }
  for (const z of [-6.7, 0]) for (const [a, b] of [[-6.7, -3.3], [-3.3, 0], [0, FRONT], [FRONT, 6.7]]) wood.bar(at(a, 0.5, z), at(b, F - 0.4, z), 0.09, 0.14, DARK);
  wood.box(at(0, F - 0.08, (PARTY - Z) / 2), [X * 2, 0.16, PARTY + Z], '#a98a64');
  for (let z = -Z + 0.4; z < PARTY; z += 0.4) s.box(at((FRONT + X) / 2, F + 0.004, z), [X - FRONT, 0.012, 0.03], '#5f4c35');
  s.box(at(0, F - 0.1, -Z), [X * 2 + 0.1, 0.26, 0.1], TRIM);
  s.box(at(X, F - 0.1, (PARTY - Z) / 2), [0.1, 0.26, PARTY + Z], TRIM);

  boards(-X, -Z, FRONT, -Z, F, EAVE);
  boards(-X, PARTY, FRONT, PARTY, F, EAVE);
  boards(-X, -Z, -X, PARTY, F, EAVE);
  boards(FRONT, -Z, FRONT, PARTY, F, EAVE);
  for (const x of [-X, FRONT]) for (const z of [-Z, PARTY]) s.box(at(x, (F + EAVE) / 2, z), [0.24, EAVE - F, 0.24], TRIM);
  gable(-X, X, -Z, PARTY, EAVE, RIDGE, [-X, X - 0.1]);
  for (const x of [-X - 0.7, X + 0.7]) horns(x, RIDGE, (PARTY - Z) / 2);

  // The front: door between shuttered windows, under the veranda.
  const front = face(FRONT + 0.06, F, -3.4, 1, 0);
  hang(s, front, 0, 1.12, 0.03, [1.5, 2.28, 0.1], TRIM);
  for (const e of [-1, 1]) {
    hang(wood, front, e * 0.33, 1.05, 0.07, [0.62, 2.1, 0.08], paint.shutter);
    for (const y of [0.55, 1.5]) hang(s, front, e * 0.33, y, 0.12, [0.4, 0.6, 0.03], new THREE.Color(paint.shutter).multiplyScalar(0.8));
    casement(k, front, e * 2.25, 1.55, 1, 1.2, { shutter: paint.shutter });
  }
  for (const x of [-4.6, -0.6]) casement(k, face(x, F, -Z - 0.06, 0, -1), 0, 1.6, 1.3, 1.2, { shutter: paint.shutter, hood: paint.roof });
  for (const z of [-5.6, -1.2]) casement(k, face(-X - 0.06, F, z, -1, 0), 0, 1.6, 1.1, 1.2, { shutter: paint.shutter });
  for (const z of [-Z + 0.12, -4.6, -2.2, PARTY - 0.12]) {
    s.box(at(X - 0.12, (F + EAVE) / 2, z), [0.18, EAVE - F, 0.18], TRIM);
    for (const e of [-1, 1]) if (Math.abs(z + e * 0.7 + 3.4) < 3.6) s.bar(at(X - 0.12, EAVE - 0.7, z), at(X - 0.12, EAVE - 0.05, z + e * 0.65), 0.08, 0.08, TRIM);
  }
  rail([X - 0.12, -Z + 0.12], [X - 0.12, -4.6]);
  rail([X - 0.12, -2.2], [X - 0.12, PARTY - 0.12]);
  rail([FRONT + 0.1, -Z + 0.12], [X - 0.12, -Z + 0.12]);
  // Steps down to a landing at the water.
  for (const z of [-4.35, -2.45]) wood.bar(at(X, F - 0.05, z), at(X + 1.5, 0.5, z), 0.1, 0.24, DARK);
  for (let i = 0; i < 6; i++) wood.box(at(X + 0.15 + i * 0.25, F - 0.25 - i * 0.33, -3.4), [0.3, 0.07, 1.9], '#a98a64');
  // On the veranda: an engine on its stand, plants in tins, a bench.
  const e = buildBoat({ engine: 'outboard60', name: '' }).engine;
  e.removeFromParent();
  e.position.set(...at(4.6, F + 1, -1));
  e.rotation.y = (f * Math.PI) / 2;
  const g = new THREE.Group();
  g.add(e);
  s.take(baked(g));
  wood.box(at(4.8, F + 0.48, -1), [0.14, 0.96, 0.55], '#8b6a42');
  wood.box(at(4.8, F + 0.05, -1), [0.9, 0.1, 0.8], DARK);
  wood.box(at(4, F + 0.45, -5.7), [0.55, 0.08, 1.7], '#a98a64');
  for (const z of [-6.4, -5]) wood.box(at(4, F + 0.22, z), [0.45, 0.42, 0.08], DARK);
  for (const [i, z] of [-6.5, -5.9, -5.3].entries()) {
    s.rod(at(6.4, F, z), at(6.4, F + 0.34, z), 0.15, 0.19, ['#c9473f', '#e2b22c', '#2f6fb5'][i], 10);
    for (let q = 0; q < 5; q++) k.leaf.ball(at(6.4 + Math.cos(q * 1.26) * 0.14, F + 0.52 + (q % 2) * 0.14, z + Math.sin(q * 1.26) * 0.14), 0.17, '#6fa054', [1, 1, 1], 6);
  }
  lamp.box(at((FRONT + X) / 2, EAVE - 0.15, -3.4), [0.4, 0.1, 1.4], '#fff3d6');

  // --- the way to the village: planks and green rails like its own, and the back door ---
  const { bridge: b, gallery: q } = walksOf(v)!;
  for (const [i, [xa, xb, za, zb]] of [b, q].entries()) {
    wood.box(at((xa + xb) / 2, F - 0.08, (za + zb) / 2), [xb - xa, 0.16, zb - za], '#a98a64');
    for (let u = 0.35; u < (i ? zb - za : xb - xa); u += 0.35) s.box(at(i ? (xa + xb) / 2 : xa + u, F + 0.004, i ? za + u : (za + zb) / 2), i ? [xb - xa, 0.012, 0.025] : [0.025, 0.012, zb - za], '#5f4c35');
    for (const z of [za + 0.25, zb - 0.25]) {
      wood.box(at((xa + xb) / 2, F - 0.26, z), [xb - xa, 0.2, 0.16], DARK);
      pile.rod(at((xa + xb) / 2, -4, z), at((xa + xb) / 2, F - 0.3, z), 0.16, 0.14, '#8d7a63', 8);
    }
  }
  const fence = (xa: number, za: number, xb: number, zb: number) => {
    const n = Math.max(1, Math.round(Math.hypot(xb - xa, zb - za) / 1.2));
    for (const y of [0.35, 0.7, 1.08]) s.bar(at(xa, F + y, za), at(xb, F + y, zb), 0.06, 0.06, '#2f8a62');
    for (let i = 0; i <= n; i++) s.box(at(xa + ((xb - xa) * i) / n, F + 0.5, za + ((zb - za) * i) / n), [0.1, 1.2, 0.1], '#2f8a62');
  };
  const rim = q[0] + 0.06;
  for (const z of [b[2] + 0.06, b[3] - 0.06]) fence(b[0], z, rim, z);
  if (b[2] - q[2] > 0.5) fence(rim, q[2] + 0.06, rim, b[2] + 0.06);
  if (q[3] - b[3] > 0.5) fence(rim, b[3] - 0.06, rim, q[3] - 0.06);
  for (const z of [q[2] + 0.06, q[3] - 0.06]) fence(rim, z, -X - 0.1, z);
  const rear = face(-X - 0.06, F, BENGKEL.door, -1, 0);
  hang(s, rear, 0, 1.1, 0.03, [1.24, 2.24, 0.1], TRIM);
  hang(wood, rear, 0, 1.05, 0.07, [1, 2.1, 0.08], paint.shutter);

  // --- the garage ---
  const far = z1 + 0.1;
  for (const x of [-X + 0.1, -3.5, 0, 3.5, X - 0.12]) {
    pile.rod(at(x, -4, far), at(x, LOW, far), 0.17, 0.15, '#8d7a63', 9);
    if (x > FRONT) pile.rod(at(x, -4, PARTY + 0.1), at(x, LOW, PARTY + 0.1), 0.17, 0.15, '#8d7a63', 9);
    wood.box(at(x, LOW, (PARTY + far) / 2), [0.16, 0.22, far - PARTY], DARK);
    for (const [z, q] of [[far, -1], [PARTY, 1]]) wood.bar(at(x, LOW - 0.9, z), at(x, LOW - 0.05, z + q * 0.85), 0.1, 0.1, DARK);
  }
  boards(-X, far, X - 0.2, far, 0.9, LOW);
  boards(-X, PARTY, -X, far, 0.9, LOW);
  boards(-X, PARTY, FRONT, PARTY, 0.9, F - 0.1);
  gable(-X, X, PARTY, far, LOW, LOW_RIDGE, [-X, X - 0.1]);
  for (const x of [-4.4, 1]) casement(k, face(x, 0, far + 0.06, 0, 1), 0, 3, 1.5, 0.9, { shutter: paint.shutter });
  sign(k.root, 'BENGKEL PERAHU', at(X + 0.13, LOW + 0.4, (PARTY + far) / 2), 3, 0.52, (f * Math.PI) / 2, paint.name);
  s.box(at(X, LOW + 0.4, (PARTY + far) / 2), [0.16, 0.62, 3.2], '#f4eedd');
  sign(k.root, 'BENGKEL PERAHU', at(-X - 0.2, LOW + 0.4, (PARTY + far) / 2), 3, 0.52, (-f * Math.PI) / 2, paint.name);
  s.box(at(-X - 0.05, LOW + 0.4, (PARTY + far) / 2), [0.2, 0.62, 3.2], '#f4eedd');
  // A walk along the house side, tyres to lie against, and what the work needs.
  wood.box(at(0, 0.82, (PARTY + z0) / 2), [X * 2 - 0.2, 0.14, z0 - PARTY], '#a98a64');
  for (let x = -6; x <= 6; x += 3) {
    pile.rod(at(x, -4, z0 - 0.1), at(x, 0.8, z0 - 0.1), 0.12, 0.12, '#8d7a63', 7);
    tyre(x + 1.2, 0.5, z0 + 0.02);
    tyre(x + 0.4, 1.35, far - 0.2);
  }
  for (const z of [z0 - 0.1, far - 0.2]) tyre(X + 0.05, 0.7, z, true);
  const back = face(0, 0, PARTY + 0.08, 0, 1);
  wood.box(at(-4.4, 1.72, PARTY + 0.42), [3, 0.1, 0.66], '#9a7f63');
  for (const x of [-5.8, -3]) wood.box(at(x, 1.28, PARTY + 0.42), [0.1, 0.84, 0.6], DARK);
  s.pad(at(-5.2, 1.9, PARTY + 0.4), [0.62, 0.26, 0.34], 0.03, '#b8322a');
  for (let i = 0; i < 4; i++) s.rod(at(-4.3 + i * 0.2, 1.77, PARTY + 0.4), at(-4.3 + i * 0.2, 1.97, PARTY + 0.4), 0.07, 0.07, ['#d9a531', '#efe6d2', '#3f8f6f', '#c9473f'][i], 8);
  for (let i = 0; i < 7; i++) {
    hang(s, back, -1.6 + i * 0.32, 2.2 - (i % 3) * 0.05, 0.04, [0.05, 0.5 - (i % 2) * 0.12, 0.04], i % 3 ? '#8b9094' : '#8a5a3c');
    hang(s, back, -1.6 + i * 0.32, 2.46, 0.04, [0.15, 0.1, 0.06], i % 3 ? '#8b9094' : '#4a4d50');
  }
  for (const [x, c] of [[2.2, '#2f6fb5'], [2.95, '#d9a531']] as const) {
    s.rod(at(x, 0.9, 0.62), at(x, 1.75, 0.62), 0.3, 0.3, c, 14);
    for (const t of [0.93, 1.32, 1.72]) s.rod(at(x, t - 0.02, 0.62), at(x, t + 0.02, 0.62), 0.33, 0.33, c, 14);
  }
  // A chain hoist on the middle beam, and lamps.
  s.pad(at(-3.5, LOW - 0.35, 4), [0.34, 0.4, 0.34], 0.05, '#d9a531');
  s.rod(at(-3.5, LOW - 1.1, 4), at(-3.5, LOW - 0.5, 4), 0.03, 0.03, '#4a4d50', 6);
  s.add(new THREE.TorusGeometry(0.12, 0.035, 6, 10, 4.6), '#4a4d50', new THREE.Matrix4().makeTranslation(...at(-3.5, LOW - 1.2, 4)), true);
  for (const x of [-1.8, 4.6]) lamp.box(at(x, LOW - 0.12, 4), [1.6, 0.09, 0.28], '#fff3d6');
  // An old perahu, keel out, stored on brackets along the outside.
  const hull = boatGeometry(LIVERIES[look + 2], { engine: 'none', extras: 'none' });
  s.take(hull.applyMatrix4(new THREE.Matrix4().makeTranslation(...at(-1.6, 1.95, far + 0.55)).multiply(new THREE.Matrix4().makeRotationY(f > 0 ? 0 : Math.PI)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(0.55, 0.55, 0.7))));
}
