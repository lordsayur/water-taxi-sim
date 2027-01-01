import * as THREE from 'three';
import type { Duty } from '../shared/careers';
import { PONTOON, faceOf, type Service } from '../shared/harbour';
import { TRIM, casement, cooler, hang, hip, sign, type Kit, type Wall } from './city';
import type { V } from './solid';

// The three stations where a boatman trains and goes on duty (shared/careers.ts): a two-storey house in the colours of
// each service, on a pontoon of client/harbour.ts, with what tells it apart: the watch room and its radar, the hose tower
// and its red doors, the crane and its lifebuoys.

const LOOK: Record<Duty, { wall: string; upper: string; trim: string; roof: string; name: string }> = {
  police: { wall: '#dfe7ee', upper: '#c7d6e6', trim: '#27488f', roof: '#3d5f8f', name: 'POLIS MARIN' },
  fire: { wall: '#ecd9c4', upper: '#e2b9a2', trim: '#b3281f', roof: '#a8483a', name: 'BOMBA' },
  rescue: { wall: '#f0e6d2', upper: '#f2cf9e', trim: '#d9641c', roof: '#c9702f', name: 'RIVER ASSISTANCE' },
};

/** The house on the deck, `D` high, of the pontoon of `v`. */
export function station(k: Kit, v: Service, kind: Duty, D: number): void {
  const { solid: s, board, wood, roof, lamp, glass } = k;
  const { wall: low, upper, trim, roof: tin, name } = LOOK[kind];
  const f = faceOf(v);
  const at = (x: number, y: number, z: number): V => [v.x + f * x, y, v.z + z];
  const wall = (x: number, z: number, nx: number, nz: number): Wall => ({ at: at(x, D, z), n: [f * nx, nz] });
  const [W, L, H, H2] = [4.6, 10.4, 3.1, 2.7];
  const X = -1.3;
  const [front, back, top] = [X + W / 2, X - W / 2, D + H + H2];

  // Two floors of painted boards, a band of the service's colour between them, and white corners.
  board.box(at(X, D + H / 2, 0), [W, H, L], low);
  board.box(at(X, D + H + H2 / 2, 0), [W, H2, L], upper);
  s.box(at(X, D + 0.12, 0), [W + 0.14, 0.24, L + 0.14], trim);
  s.box(at(X, D + H, 0), [W + 0.18, 0.3, L + 0.18], trim);
  for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(at(X + (a * W) / 2, D + (H + H2) / 2, (b * L) / 2), [0.2, H + H2, 0.2], TRIM);
  hip(k, v.x + f * X, top + 0.1, v.z, W + 1.4, L + 1.3, 1.7, tin);

  // The balcony over the water, on posts, with a rail.
  const out = front + 1.5;
  wood.box(at(front + 0.75, D + H - 0.02, 0), [1.5, 0.14, L], '#a98a64');
  for (const z of [-5, -1.7, 1.7, 5]) {
    s.box(at(out - 0.1, D + H / 2, z), [0.16, H, 0.16], TRIM);
    s.box(at(out - 0.06, D + H + 0.5, z), [0.1, 1, 0.1], TRIM);
  }
  for (const y of [0.5, 0.98]) s.box(at(out - 0.06, D + H + y, 0), [0.08, 0.08, L], TRIM);
  for (const e of [-1, 1]) s.box(at(front + 0.72, D + H + 0.98, e * (L / 2 - 0.05)), [1.45, 0.08, 0.08], TRIM);
  lamp.box(at(front + 0.8, D + H - 0.12, 0), [0.3, 0.06, 6], '#fff3d6');

  // Its name on a board along the balcony, to the river.
  const yaw = (f * Math.PI) / 2;
  board.box(at(out + 0.03, D + H + 0.52, 0), [0.08, 0.86, 7.4], TRIM);
  for (const e of [-1, 1]) s.box(at(out + 0.04, D + H + 0.52 + e * 0.46, 0), [0.12, 0.08, 7.5], trim);
  sign(k.root, name, at(out + 0.09, D + H + 0.54, 0), 6.6, 0.74, yaw, trim);

  const [face, over] = [wall(front, 0, 1, 0), { ...wall(front, 0, 1, 0), at: at(front, D + H, 0) }];
  const door = (u: number, w: number, color: string) => {
    hang(s, face, u, 1.15, 0.04, [w + 0.24, 2.36, 0.1], TRIM);
    hang(kind === 'fire' ? s : wood, face, u, 1.1, 0.07, [w, 2.2, 0.1], color);
  };
  for (const u of [-3.4, 0, 3.4]) casement(k, over, u, 1.25, 1.5, 1.2, { shutter: u ? trim : '' });
  for (const e of [-1, 1]) for (const y of [0, H]) casement(k, { at: at(X, D + y, (e * L) / 2), n: [0, e] }, 0, 1.55, 1.3, 1.1);
  for (const u of [-3, 0, 3]) casement(k, wall(back, 0, -1, 0), u, 1.6, 1.2, 1.1, { shutter: trim });
  cooler(k, wall(back, 0, -1, 0), 1.5, H + 1.4, 1.4);

  const mast = (x: number, z: number, y: number, h: number, flag: string) => {
    s.rod(at(x, y, z), at(x, y + h, z), 0.05, 0.03, '#c9d0d6', 6);
    s.box(at(x, y + h - 0.4, z + 0.52), [0.03, 0.6, 0.96], flag);
  };
  mast(2.9, 6.2, D, 6.4, trim);
  if (kind === 'police') {
    door(0, 1.1, trim);
    for (const u of [-2.9, 2.9]) casement(k, face, u, 1.5, 1.7, 1.3);
    // The watch room on the roof, glass all round, with the radar and the lamps.
    board.box(at(X, top + 1.9, 0), [2.2, 0.9, 2.6], low);
    glass.box(at(X, top + 2.75, 0), [2.1, 0.86, 2.5], '#4d6a76');
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(at(X + a * 1.06, top + 2.75, b * 1.26), [0.1, 0.9, 0.1], TRIM);
    s.box(at(X, top + 3.24, 0), [2.7, 0.14, 3.1], trim);
    s.rod(at(X, top + 3.3, 0), at(X, top + 4.2, 0), 0.07, 0.05, '#c9d0d6', 8);
    s.pad(at(X, top + 4.24, 0), [0.16, 0.14, 1.7], 0.05, TRIM);
    for (const [e, c] of [[-1, '#ff2b2b'], [1, '#2f6bff']] as const) lamp.box(at(X + 1, top + 3.42, e * 0.8), [0.3, 0.22, 0.5], c);
    // Chequers under the eaves.
    for (let i = 0; i < 26; i++) for (const j of [0, 1]) if ((i + j) % 2) hang(s, over, -5 + i * 0.4, 2.2 + j * 0.2, 0.05, [0.4, 0.2, 0.04], trim);
  } else if (kind === 'fire') {
    // Two bays with red shutters, and the tower the hoses are hung to dry in.
    for (const u of [-2.9, 0.4]) {
      door(u, 2.6, '#b3281f');
      for (let i = 1; i < 8; i++) hang(s, face, u, i * 0.28, 0.13, [2.6, 0.035, 0.02], '#8c1d17');
    }
    casement(k, face, 3.7, 1.5, 1.1, 1.2);
    const [tx, tz] = [X - 0.7, 3.6];
    board.box(at(tx, top + 2.4, tz), [2.1, 4.8, 2.1], upper);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(at(tx + a * 1.05, top + 2.4, tz + b * 1.05), [0.16, 4.8, 0.16], TRIM);
    for (const y of [1.9, 4.1]) s.box(at(tx, top + y, tz), [2.2, 0.16, 2.2], trim);
    for (const y of [2.4, 2.75, 3.1, 3.45]) for (const e of [-1, 1]) s.box(at(tx + e * 1.06, top + y, tz), [0.05, 0.16, 1.4], '#8c6a58');
    hip(k, v.x + f * tx, top + 4.85, v.z + tz, 2.7, 2.7, 1.1, tin);
    lamp.ball(at(tx, top + 6.1, tz), 0.2, '#ff2b2b', [1, 1, 1], 8);
    // Hose on a reel and a row of extinguishers by the doors.
    for (const e of [-0.12, 0.12]) s.rod(at(2.7 + e, D + 0.62, -6.1), at(2.7 + e + 0.03, D + 0.62, -6.1), 0.46, 0.46, '#c4161c', 16);
    s.rod(at(2.6, D + 0.62, -6.1), at(2.8, D + 0.62, -6.1), 0.36, 0.36, '#e9dfc2', 16);
    for (let i = 0; i < 3; i++) s.rod(at(1.35, D, 2.2 + i * 0.32), at(1.35, D + 0.55, 2.2 + i * 0.32), 0.1, 0.1, '#c4161c', 10);
  } else {
    door(1.9, 1.1, trim);
    casement(k, face, -0.2, 1.5, 1.4, 1.3);
    // An open store with ropes and drums, and lifebuoys along the balcony.
    hang(s, face, -3.2, 1.2, 0.03, [2.5, 2.4, 0.06], '#3a322a');
    for (const y of [0.75, 1.5]) hang(wood, face, -3.2, y, 0.14, [2.4, 0.08, 0.28], '#a98a5e');
    for (const [i, c] of ['#2f6fb5', '#d9a531', '#b8322a', '#2f6fb5'].entries()) hang(s, face, -4.1 + i * 0.6, 0.98, 0.18, [0.36, 0.38, 0.24], c);
    for (const z of [-4.4, 4.4]) {
      const m = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(...at(out + 0.08, D + H + 0.55, z));
      s.add(new THREE.TorusGeometry(0.34, 0.1, 8, 20), '#ef6a1f', m, true);
      for (const [y1, z1] of [[0, 0.34], [0, -0.34], [0.34, 0], [-0.34, 0]]) s.box(at(out + 0.08, D + H + 0.55 + y1, z + z1), [0.22, y1 ? 0.22 : 0.15, y1 ? 0.15 : 0.22], TRIM);
    }
    // The crane that lifts a holed boat out.
    const [cx, cz] = [2.7, -5.6];
    s.rod(at(cx, D, cz), at(cx, D + 4.6, cz), 0.2, 0.16, '#e0a020', 10);
    s.bar(at(cx - 1, D + 4.5, cz), at(cx + 3.6, D + 5.3, cz), 0.22, 0.26, '#e0a020');
    s.bar(at(cx, D + 2.8, cz), at(cx + 1.9, D + 4.9, cz), 0.14, 0.14, '#e0a020');
    s.box(at(cx - 1, D + 4.35, cz), [0.7, 0.6, 0.6], '#4a4d50');
    s.rod(at(cx + 3.4, D + 2.6, cz), at(cx + 3.4, D + 5.2, cz), 0.03, 0.03, '#23272c', 5);
    s.pad(at(cx + 3.4, D + 2.5, cz), [0.2, 0.34, 0.2], 0.05, '#e0a020');
    lamp.box(at(X + 1, top + 1.5, 0), [0.4, 0.26, 0.7], '#ff8a14');
  }
  roof.quad(at(back - 0.1, D + H + 0.25, -L / 2), at(back - 0.1, D + H + 0.25, L / 2), at(back - 0.5, D + H, L / 2), at(back - 0.5, D + H, -L / 2), tin, true);
  for (const e of [-1, 1]) lamp.ball(at(3.2, D + 2.5, e * (PONTOON.z - 0.6)), 0.17, '#fff3d6', [1, 1, 1], 8), s.rod(at(3.2, D, e * (PONTOON.z - 0.6)), at(3.2, D + 2.4, e * (PONTOON.z - 0.6)), 0.05, 0.04, '#2f3a3a', 6);
}
