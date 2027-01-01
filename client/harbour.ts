import * as THREE from 'three';
import { PONTOON, SERVICES, type Service } from '../shared/harbour';
import { QUAY } from '../shared/islands';
import { bengkel } from './bengkel';
import { addPlaces } from './places';
import { station } from './stations';
import { DECK_Y } from '../shared/prefabs';
import { LIVERIES, boatGeometry, buildBoat } from './boatModel';
import { TRIM, casement, cooler, hang, hip, newKit, raise, sign, type Kit, type Wall } from './city';
import { baked, type V } from './solid';

// The pontoons where a boat is fuelled, mended and fitted out (shared/harbour.ts), built like the
// houses over the water: painted boards, rusty tin, planks, on drums lashed under the deck.

const D = 0.75; // deck
const [RED, BLUE, TEAL] = ['#8f3b38', '#2f6da3', '#2b7d74'];

function pontoon(k: Kit, v: Service): void {
  const { solid: s, wood, board, roof, lamp } = k;
  const at = (x: number, y: number, z: number): V => [v.x + x, y, v.z + z];
  const wall = (x: number, z: number, nx: number, nz: number): Wall => ({ at: at(x, D, z), n: [nx, nz] });
  const [w, l] = [PONTOON.x * 2, PONTOON.z * 2];
  wood.box(at(0, D - 0.06, 0), [w, 0.12, l], '#a98a64');
  for (let z = -l / 2 + 0.5; z < l / 2; z += 0.5) s.box(at(0, D + 0.002, z), [w, 0.01, 0.025], '#5f4c35'); // gaps between the planks
  for (const e of [-1, 1]) wood.box(at(e * (w / 2 - 0.05), D - 0.14, 0), [0.14, 0.32, l + 0.1], '#7d6549');
  for (const e of [-1, 1]) wood.box(at(0, D - 0.14, e * (l / 2)), [w, 0.32, 0.14], '#7d6549');
  for (const x of [-2.9, -1, 1, 2.9]) for (let i = 0; i < 6; i++) {
    const z = -5.75 + i * 2.3;
    s.rod(at(x, 0.12, z - 1), at(x, 0.12, z + 1), 0.52, 0.52, (i * 5 + x) % 3 > 1 ? '#3f8f86' : '#2f6fb5', 12);
    for (const r of [-0.35, 0.35]) s.rod(at(x, 0.12, z + r - 0.04), at(x, 0.12, z + r + 0.04), 0.55, 0.55, '#275a92', 12);
  }
  for (let z = -6; z <= 6; z += 3) {
    s.add(new THREE.TorusGeometry(0.34, 0.14, 6, 12), '#2b2c2e', new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(...at(w / 2 + 0.1, 0.45, z)), true);
    s.rod(at(w / 2 - 0.3, D + 0.1, z + 1.2), at(w / 2 - 0.3, D + 0.1, z + 1.7), 0.045, 0.045, '#4a4d50', 6); // cleats
  }
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    k.pile.rod(at(x * 3.7, -4, z * 6.7), at(x * 3.7, 3, z * 6.7), 0.22, 0.2, '#b9b0a0', 10);
    s.lathe(at(x * 3.7, 3, z * 6.7), [[0.26, 0], [0.26, 0.1], [0.01, 0.3]], TRIM, 10);
  }
  if (v.x < QUAY.x + 10) { // the gangway ashore
    wood.bar([v.x - 3, D, v.z], [v.x - 9, DECK_Y + 0.02, v.z], 2, 0.15, '#9a7f63');
    for (const e of [-0.95, 0.95]) {
      s.bar([v.x - 3.6, D + 1.1, v.z + e], [v.x - 9, DECK_Y + 0.96, v.z + e], 0.08, 0.08, TRIM);
      for (let i = 0; i < 4; i++) s.box([v.x - 3.7 - i * 1.7, D + 0.65 + i * 0.49, v.z + e], [0.08, 1, 0.08], TRIM);
    }
  }
  /** Tin on posts, braced at the head, its rafters showing. */
  const shelter = (color: string, z0: number, z1: number, y: number) => {
    const n = Math.round((z1 - z0) / 4.5);
    for (const e of [-1, 1]) for (let i = 0; i <= n; i++) {
      const z = z0 + 0.4 + ((z1 - z0 - 0.8) * i) / n;
      s.box(at(e * 3, (D + y) / 2, z), [0.2, y - D, 0.2], TRIM);
      for (const [dx, dz] of [[-e, 0], ...(i < n ? [[0, 1]] : []), ...(i ? [[0, -1]] : [])]) s.bar(at(e * 3, y - 0.8, z), at(e * 3 + dx * 0.75, y - 0.05, z + dz * 0.75), 0.09, 0.09, TRIM);
    }
    for (const e of [-1, 1]) wood.box(at(e * 3, y + 0.06, (z0 + z1) / 2), [0.16, 0.2, z1 - z0], '#7d6549');
    for (let z = z0 + 0.4; z < z1; z += 1.1) wood.box(at(0, y + 0.2, z), [w - 0.2, 0.12, 0.09], '#8a6a4a');
    hip(k, v.x, y + 0.3, v.z + (z0 + z1) / 2, w + 0.3, z1 - z0 + 0.6, 1.4, color);
    lamp.box(at(0, y - 0.05, (z0 + z1) / 2), [0.5, 0.1, 2.4], '#fff3d6');
  };
  /** Its name over the eaves, on both sides. */
  const name = (text: string, color: string, y: number, z: number, width: number, x: number) => {
    for (const e of [-1, 1]) {
      board.box(at(e * x, y, z), [0.12, 1.1, width + 0.6], '#f4eedd');
      for (const q of [-1, 1]) {
        s.box(at(e * x, y + q * 0.58, z), [0.18, 0.1, width + 0.8], color);
        s.box(at(e * x, y, z + q * (width / 2 + 0.34)), [0.18, 1.2, 0.1], color);
      }
      sign(k.root, text, at(e * (x + 0.1), y, z), width, 0.95, (e * Math.PI) / 2, color);
    }
  };
  /** An oil drum, ribbed. */
  const drum = (x: number, z: number, r: number, h: number, color: string) => {
    s.rod(at(x, D, z), at(x, D + h, z), r, r, color, 14);
    for (const t of [0.03, 0.35, 0.67, 0.97]) s.rod(at(x, D + h * t - 0.025, z), at(x, D + h * t + 0.025, z), r + 0.03, r + 0.03, color, 14);
  };
  /** A hut of painted boards, trimmed white at its corners. */
  const hut = (x: number, z: number, W: number, H: number, L: number, color: string) => {
    board.box(at(x, D + H / 2, z), [W, H, L], color);
    s.box(at(x, D + 0.1, z), [W + 0.12, 0.2, L + 0.12], TRIM);
    s.box(at(x, D + H - 0.08, z), [W + 0.14, 0.16, L + 0.14], TRIM);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(at(x + (a * W) / 2, D + H / 2, z + (b * L) / 2), [0.2, H, 0.2], TRIM);
  };
  const door = (face: Wall, u: number, color: string) => {
    hang(s, face, u, 1.1, 0.03, [1.24, 2.24, 0.1], TRIM);
    hang(wood, face, u, 1.05, 0.06, [1, 2.1, 0.1], color);
    hang(s, face, u + 0.36, 1.05, 0.13, [0.06, 0.16, 0.06], '#d9a531');
  };
  const lifebuoy = (x: number, y: number, z: number) => {
    const m = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(...at(x, y, z));
    s.add(new THREE.TorusGeometry(0.32, 0.09, 8, 20), '#ef6a1f', m, true);
    for (const [y1, z1] of [[0, 0.32], [0, -0.32], [0.32, 0], [-0.32, 0]]) s.box(at(x, y + y1, z + z1), [0.2, y1 ? 0.2 : 0.14, y1 ? 0.14 : 0.2], TRIM);
  };

  if (v.kind === 'fuel') {
    shelter(RED, -5, 5, 4.3);
    name('MINYAK · FUEL', '#b3241d', 5.3, 0, 6, 3.6);
    for (const [i, z] of [-2.4, 2.4].entries()) {
      s.box(at(1.6, D + 0.08, z), [1.2, 0.16, 1.7], '#b9b0a0');
      s.pad(at(1.6, D + 1.1, z), [0.72, 1.9, 1.05], 0.06, i ? '#d9a531' : '#b8322a');
      s.pad(at(1.6, D + 2.2, z), [0.6, 0.34, 1.15], 0.06, TRIM);
      s.box(at(1.97, D + 1.6, z), [0.05, 0.56, 0.8], TRIM);
      k.glass.box(at(1.99, D + 1.68, z), [0.05, 0.26, 0.64], '#36505c');
      for (const y of [0.45, 0.6, 0.75]) s.box(at(1.97, D + y, z), [0.03, 0.05, 0.7], '#5e2723'); // its louvres
      for (const e of [-1, 1]) {
        s.box(at(1.6, D + 1.35, z + e * 0.58), [0.3, 0.34, 0.12], '#2b2c2e');
        s.bar(at(1.62, D + 1.3, z + e * 0.7), at(1.78, D + 1.6, z + e * 0.7), 0.07, 0.09, '#8b9094');
        s.tube([at(1.6, D + 1.28, z + e * 0.7), at(1.75, D + 0.6, z + e * 0.8), at(1.8, D + 0.3, z + e * 0.72), at(1.7, D + 0.75, z + e * 0.56)], [0.035, 0.035, 0.035, 0.035], '#1f2022', 6);
      }
    }
    hut(-2, 0, 2, 2.9, 3.6, '#7fc4c4');
    const front = wall(-1, 0, 1, 0);
    casement(k, front, -0.75, 1.55, 1.3, 1.1, { shutter: '' });
    door(front, 0.95, '#6d4630');
    casement(k, wall(-3, 0, -1, 0), 0, 1.6, 1.3, 1.1, { shutter: '#3a7fb0' });
    for (const e of [-1, 1]) casement(k, wall(-2, e * 1.8, 0, e), 0, 1.6, 0.9, 1, {});
    cooler(k, wall(-3, 0, -1, 0), 1.2, 2.4, 1.6);
    drum(-2.9, 4.2, 0.36, 1.05, '#d9a531');
    drum(-2.1, 4.4, 0.36, 1.05, '#2f6fb5');
    drum(-2.5, 3.5, 0.36, 1.05, '#b8322a');
    // Gas bottles in a rack, a lifebuoy, and something to put a fire out with.
    for (let i = 0; i < 4; i++) s.lathe(at(-3 + i * 0.5, D, -4.2), [[0.2, 0], [0.22, 0.1], [0.22, 0.62], [0.12, 0.76], [0.07, 0.8], [0.07, 0.9], [0.01, 0.92]], i % 2 ? '#3b7d3c' : '#8b9094', 12);
    for (const y of [0.4, 0.95]) s.bar(at(-3.35, D + y, -3.93), at(-1.15, D + y, -3.93), 0.05, 0.05, TRIM);
    lifebuoy(3.14, D + 1.9, 4.6);
    s.lathe(at(2.9, D + 0.5, -4.3), [[0.11, 0], [0.12, 0.05], [0.12, 0.45], [0.04, 0.55], [0.01, 0.6]], '#b8322a', 12);
  } else if (v.kind !== 'workshop') station(k, v, v.kind, D);
  else if (!v.showroom) {
    shelter(BLUE, -6, 3, 4.3);
    name('BENGKEL PERAHU', '#21405c', 5.3, -1.5, 7, 3.6);
    // The back in boards, one end in old sheets of tin.
    board.box(at(-3.2, D + 1.75, -1.5), [0.16, 3.5, 8.6], '#d8c49a');
    for (const z of [-5.8, -1.5, 2.8]) s.box(at(-3.2, D + 1.75, z), [0.24, 3.5, 0.18], TRIM);
    casement(k, wall(-3.28, -1.5, -1, 0), 2.1, 1.9, 1.5, 1.2, { shutter: '#2f8f8a' });
    casement(k, wall(-3.12, -1.5, 1, 0), -2.1, 2.1, 1.5, 1);
    for (const [x, tin] of [[-2.35, '#9fb0b4'], [-0.75, '#a8603d']] as const) roof.box(at(x, D + 1.5, -5.85), [1.6, 3, 0.05], tin);
    // The bench, with its vice, drawers and jars; tools hung over it.
    wood.box(at(-2.55, D + 0.95, -3.8), [1.05, 0.12, 3], '#9a7f63');
    for (const z of [-5.1, -2.5]) wood.box(at(-2.55, D + 0.45, z), [0.9, 0.9, 0.12], '#7d6549');
    for (let i = 0; i < 3; i++) {
      wood.box(at(-2.5, D + 0.62, -4.55 + i * 0.75), [0.95, 0.44, 0.66], ['#a98a5e', '#8d7c6a', '#a98a5e'][i]);
      s.box(at(-2, D + 0.62, -4.55 + i * 0.75), [0.05, 0.05, 0.2], '#4a4d50');
    }
    s.box(at(-2.4, D + 1.14, -4.6), [0.4, 0.24, 0.24], '#2f6fb5');
    s.rod(at(-2.7, D + 1.16, -4.6), at(-1.95, D + 1.16, -4.6), 0.035, 0.035, '#8b9094', 6);
    s.pad(at(-2.6, D + 1.12, -3.4), [0.4, 0.24, 0.66], 0.03, '#b8322a');
    for (let i = 0; i < 4; i++) s.rod(at(-2.85, D + 1.01, -2.9 + i * 0.16), at(-2.85, D + 1.2, -2.9 + i * 0.16), 0.055, 0.055, ['#d9a531', '#efe6d2', '#3f8f6f', '#c9473f'][i], 8);
    board.box(at(-3.08, D + 2.1, -4.2), [0.06, 1.1, 2.2], '#8d7c6a');
    for (let i = 0; i < 7; i++) {
      const z = -5.1 + i * 0.3;
      s.box(at(-3.02, D + 2.05 - (i % 3) * 0.05, z), [0.04, 0.5 - (i % 2) * 0.12, 0.05], i % 3 ? '#8b9094' : '#8a5a3c');
      s.box(at(-3.02, D + 2.34, z), [0.06, 0.1, 0.15], i % 3 ? '#8b9094' : '#4a4d50');
    }
    // A boat on trestles, half mended.
    for (const z of [-3.5, 1]) {
      wood.box(at(0.8, D + 0.76, z), [1.7, 0.14, 0.2], '#8b6a42');
      for (const e of [-1, 1]) for (const q of [-1, 1]) wood.bar(at(0.8 + e * 0.85, D, z + q * 0.3), at(0.8 + e * 0.6, D + 0.72, z), 0.09, 0.09, '#8b6a42');
    }
    s.take(boatGeometry(LIVERIES[4], { engine: 'longtail', extras: 'none' }).applyMatrix4(new THREE.Matrix4().makeTranslation(...at(0.8, D + 1.35, -1.2))));
    // Paint in cans with drips and lids, planks to use, tyres.
    for (const [x, c] of [[-1, '#c0392b'], [0, '#e2b22c'], [1, '#2d6cb5']] as const) {
      s.rod(at(x * 0.7, D, 5.6), at(x * 0.7, D + 0.5, 5.6), 0.25, 0.25, '#b9bdbc', 14);
      s.rod(at(x * 0.7, D + 0.16, 5.6), at(x * 0.7, D + 0.38, 5.6), 0.26, 0.26, c, 14);
      s.rod(at(x * 0.7, D + 0.49, 5.6), at(x * 0.7, D + 0.53, 5.6), 0.22, 0.22, c, 14);
    }
    for (let i = 0; i < 5; i++) wood.box(at(-2.9 + (i % 2) * 0.32, D + 0.08 + Math.floor(i / 2) * 0.12, 4.6), [0.28, 0.1, 3 - i * 0.2], ['#b98a5a', '#a98a5e', '#c9a273'][i % 3]);
    for (let i = 0; i < 3; i++) s.add(new THREE.TorusGeometry(0.3, 0.12, 8, 14), '#2b2c2e', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(...at(2.9, D + 0.12 + i * 0.22, 4.4)), true);
    lifebuoy(3.14, D + 1.9, 2.6);
  } else {
    hut(-1.6, 0, 4, 3.5, 9, '#efd9a2');
    hip(k, v.x - 1.6, D + 3.62, v.z, 5.2, 10.2, 1.5, TEAL);
    name('BENGKEL PERAHU', '#1f5a4c', 5.35, 0, 6, 1.75);
    const front = wall(0.4, 0, 1, 0);
    // The shop window, over a board of tin.
    casement(k, front, 2.6, 1.5, 3, 1.7);
    for (const e of [-0.75, 0.75]) hang(s, front, 2.6 + e, 1.5, 0.12, [0.07, 1.7, 0.06], TRIM);
    door(front, -0.6, '#2f8f8a');
    casement(k, front, -3, 1.6, 1, 1.2, { shutter: '#2f8f8a' });
    for (const e of [-1, 1]) casement(k, wall(-1.6, e * 4.5, 0, e), e * -0.7, 1.75, 1.3, 1.3, { shutter: '#2f8f8a', hood: TEAL });
    casement(k, wall(-3.6, 0, -1, 0), 2.2, 1.75, 1.3, 1.3, { shutter: '#2f8f8a' });
    cooler(k, wall(-1.6, 4.5, 0, 1), 1.35, 2.6, 2.2);
    // Its awning on struts.
    roof.quad(at(0.4, D + 3.2, -4.6), at(0.4, D + 3.2, 4.6), at(2.8, D + 2.65, 4.6), at(2.8, D + 2.65, -4.6), '#d9a531', true);
    s.box(at(2.8, D + 2.6, 0), [0.07, 0.2, 9.2], TRIM);
    for (const z of [-4.4, 0, 4.4]) s.box(at(2.65, D + 1.3, z), [0.12, 2.6, 0.12], TRIM);
    for (const [i, part] of (['outboard60', 'outboard90', 'outboard150'] as const).entries()) {
      const e = buildBoat({ engine: part, name: '' }).engine;
      e.removeFromParent();
      e.position.set(...at(2, D + 0.95, -3.4 + i * 1.7));
      e.rotation.y = Math.PI / 2;
      const g = new THREE.Group();
      g.add(e);
      s.take(baked(g));
      const z = -3.4 + i * 1.7;
      wood.box(at(2.2, D + 0.45, z), [0.14, 0.9, 0.55], '#8b6a42');
      wood.box(at(2.2, D + 0.05, z), [0.9, 0.1, 0.7], '#7d6549');
    }
    wood.box(at(0.5, D + 2.45, 3.55), [0.08, 0.1, 1.7], '#7d6549');
    for (let i = 0; i < 4; i++) { // vests on hooks
      s.pad(at(0.6, D + 2.05, 3 + i * 0.36), [0.14, 0.58, 0.31], 0.05, i % 2 ? '#d9a531' : '#ef6a1f');
      for (const y of [1.95, 2.15]) s.box(at(0.68, D + y, 3 + i * 0.36), [0.02, 0.05, 0.31], '#e9eef0');
    }
    drum(-3.2, 5.7, 0.34, 1, '#2f6fb5');
    drum(-2.4, 5.8, 0.34, 1, '#b8322a');
    lamp.box(at(1.4, D + 2.8, 0), [0.4, 0.1, 5], '#fff3d6');
  }
}

export function addServices(scene: THREE.Scene): void {
  const k = newKit();
  SERVICES.forEach((v, i) => (v.house ? bengkel(k, v, v.house, i % 2) : pontoon(k, v)));
  addPlaces(k);
  raise(k, scene, DECK_Y - D);
}
