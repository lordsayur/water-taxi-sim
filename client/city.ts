import * as THREE from 'three';
import { CAR, CITY_DOCKS, CRESCENT, GLOBES, HALLS, HUB, MERCU, OFFICES, PARK, PARK_TREES, PLAY, RIVER_STEPS, ROAD, SHOPS, SHOP_X, SPANS, STAIR, STALLS, TAMU, TENTS, UMBRELLAS, URNS, YAYASAN, jettyPiles, spanEnds, spanX, spanY } from '../shared/city';
import { CANAL, CANALS, KEDAYAN, QUAY } from '../shared/islands';
import { DECK_Y } from '../shared/prefabs';
import { lettering } from './boatModel';
import { Solid, place, type V } from './solid';
import { lightAtNight } from './weather';

// Bandar Seri Begawan's river front, drawn from the plan in shared/city.ts: the river wall and
// promenade, the eco corridor and its bridge, Yayasan's two wings framing the mosque, the Waterfront
// with the golden 60 and the old customs house, and Tamu Kianggeh along its canal.
// ponytail: landmarks are shaped by eye after photographs, the blocks behind them are plain; upgrade path is measured photos.

const Y = DECK_Y;
const [STONE, CREAM, TRIM, PAVE, GRASS, ASPHALT] = ['#b9b2a2', '#ece2cc', '#cdbf9f', '#c2b6a0', '#5c8240', '#55575a'];
/** Walls that are floodlit after dark, and windows and lamps that light up. */
export const floodlit = (strength = 0.16): THREE.MeshStandardMaterial =>
  lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 0xffd9a0, strength);
const windows = (): THREE.MeshStandardMaterial => lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.2 }), 0xffbf6b, 0.6);
const lamps = (): THREE.MeshStandardMaterial => lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 0xffd28a, 2.4);

interface Kit { solid: Solid; glass: Solid; lamp: Solid; gold: Solid; root: THREE.Group }

/** A round-headed arch between two piers, as a flat dark opening on a wall facing (nx, nz). */
function arch(k: Solid, x: number, y: number, z: number, w: number, h: number, n: [number, number], color: string): void {
  const rot = Math.atan2(n[0], n[1]);
  k.box([x, y + (h - w / 2) / 2, z], [w, h - w / 2, 0.16], color, [0, rot, 0]);
  k.add(new THREE.CylinderGeometry(w / 2, w / 2, 0.16, 14, 1, false, -Math.PI / 2, Math.PI), color,
    new THREE.Matrix4().makeRotationY(rot).multiply(place([0, 0, 0], [-Math.PI / 2, 0, 0])).setPosition(x, y + h - w / 2, z));
}

/** A hipped roof over a rectangle, eaves at y. */
function hip(k: Solid, x: number, y: number, z: number, w: number, d: number, h: number, color: string): void {
  const [a, b] = [w / 2, d / 2];
  const r = Math.min(a, b);
  const [ra, rb] = [Math.max(0.05, a - r), Math.max(0.05, b - r)];
  const c: V[] = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]];
  const t: V[] = [[x - ra, y + h, z - rb], [x + ra, y + h, z - rb], [x + ra, y + h, z + rb], [x - ra, y + h, z + rb]];
  for (let i = 0; i < 4; i++) k.quad(c[i], c[(i + 1) % 4], t[(i + 1) % 4], t[i], color, true);
  k.quad(t[0], t[1], t[2], t[3], color, true);
}

function lampPost(k: Kit, x: number, z: number, y = Y): void {
  k.solid.rod([x, y, z], [x, y + 4.4, z], 0.09, 0.06, '#2f3a3a', 6);
  k.solid.box([x, y + 0.2, z], [0.4, 0.4, 0.4], '#2f3a3a');
  k.lamp.ball([x, y + 4.6, z], 0.3, '#fff3d6', [1, 1, 1], 8);
}

function sign(root: THREE.Group, text: string, at: V, w: number, h: number, yaw: number, color: string): void {
  const s = lettering(text, w, h, color);
  s.position.set(...at);
  s.rotation.y = yaw;
  root.add(s);
}

// --- ground ------------------------------------------------------------------------------

function ground({ solid: k }: Kit): void {
  const slab = (x0: number, x1: number, z0: number, z1: number) => {
    k.box([(x0 + x1) / 2, Y - 3, (z0 + z1) / 2], [x0 - x1, 5.9, z1 - z0], STONE);
    k.box([(x0 + x1) / 2, Y - 0.03, (z0 + z1) / 2], [x0 - x1 - 1, 0.06, z1 - z0 - 1], GRASS);
  };
  // The land between the two rivers and either side of them, and where each comes to an end.
  const cuts = [QUAY.z0, ...CANALS.flatMap((c) => [c.z0, c.z1]), QUAY.z1];
  for (let i = 0; i < cuts.length; i += 2) slab(QUAY.x, QUAY.back, cuts[i], cuts[i + 1]);
  for (const c of CANALS) slab(c.x1, QUAY.back, c.z0, c.z1);
  const pave = (x0: number, x1: number, z0: number, z1: number, color = PAVE, y = 0.02) => k.box([(x0 + x1) / 2, Y + y, (z0 + z1) / 2], [Math.abs(x0 - x1), 0.05, z1 - z0], color);
  pave(QUAY.x, -313, CANAL.z1, KEDAYAN.z0); // the promenade
  pave(QUAY.x, -313, QUAY.z0, CANAL.z0);
  pave(-313, -341, CANAL.z1 + 6, ROAD.z0, '#c9c1b0', 0.02); // the Waterfront's square, down to Jalan McArthur
  pave(-350, SHOP_X + 1, CANAL.z1 + 6, ROAD.z0, '#cfc8ba', 0.05);
  for (let z = CANAL.z1 + 14; z < ROAD.z0; z += 9) pave(QUAY.x - 1, -341, z - 0.35, z + 0.35, '#8494a0', 0.05); // laid in a grid of blue-grey stone
  for (const x of [-308.5, -317.5, -326.5, -335.5]) pave(x + 0.35, x - 0.35, CANAL.z1 + 6, ROAD.z0, '#8494a0', 0.052);
  pave(ROAD.x1, YAYASAN.x1 - 8, YAYASAN.z - YAYASAN.gap - 2, YAYASAN.z + YAYASAN.gap + 2, '#d3c6ab'); // the court
  pave(-313, -441, TAMU.z - TAMU.depth - 5, CANAL.z0); // market side
  pave(-313, -441, CANAL.z1, CANAL.z1 + 6);
  pave(-341, -350, CANAL.z1 + 6, ROAD.z0 + 1, ASPHALT, 0.03); // Jalan McArthur
  for (let z = CANAL.z1 + 10; z < 66; z += 8) pave(-345.3, -345.7, z, z + 3, '#e8e4d8', 0.05);
  // Coping along every edge a boat can reach.
  const cope = (a: V, b: V) => k.bar(a, b, 0.7, 0.35, '#d9d3c4');
  const x = QUAY.x - 0.3;
  const c = Y + 0.1;
  const tide = (a: number, b: number) => k.box([QUAY.x + 0.03, 0.2, (a + b) / 2], [0.1, 1.2, b - a], '#4c4a38'); // weed and tide marks
  for (let i = 0; i < cuts.length; i += 2) {
    cope([x, c, cuts[i]], [x, c, cuts[i + 1]]);
    tide(cuts[i], cuts[i + 1]);
  }
  for (const { z0, z1, x1 } of CANALS) {
    for (const [z, s] of [[z0, -1], [z1, 1]]) {
      cope([x, c, z + s * 0.3], [x1, c, z + s * 0.3]);
      k.box([(QUAY.x + x1) / 2, 0.2, z - s * 0.03], [QUAY.x - x1, 1.2, 0.1], '#4c4a38');
    }
    cope([x1 - 0.3, c, z0], [x1 - 0.3, c, z1]);
  }
}

/** Railings along the promenade, open where a jetty joins. */
function railings(k: Kit): void {
  const line = (z0: number, z1: number) => {
    for (const y of [0.55, 1.05]) k.solid.bar([QUAY.x - 0.6, Y + y, z0], [QUAY.x - 0.6, Y + y, z1], 0.06, 0.06, '#e9e6dc');
    for (let z = z0; z <= z1 + 0.01; z += 2.4) k.solid.box([QUAY.x - 0.6, Y + 0.55, z], [0.09, 1.1, 0.09], '#e9e6dc');
    for (let z = z0 + 6; z < z1; z += 18) lampPost(k, QUAY.x - 2.2, z);
  };
  // The Waterfront's: granite posts capped in green, a lattice between them.
  const lattice = (z0: number, z1: number) => {
    const n = Math.max(1, Math.round((z1 - z0) / 4.6));
    const [x, go] = [QUAY.x - 0.6, (z1 - z0) / n];
    for (let i = 0; i <= n; i++) {
      const z = z0 + i * go;
      k.solid.box([x, Y + 0.6, z], [0.5, 1.2, 0.5], '#4a4c4e');
      k.solid.box([x, Y + 1.28, z], [0.42, 0.2, 0.42], '#2f8a76');
      if (i === n) break;
      for (const y of [0.18, 1.02]) k.solid.bar([x, Y + y, z], [x, Y + y, z + go], 0.07, 0.07, '#d9d6cc');
      for (let j = 0; j < 4; j++) for (const s of [0, 1]) {
        const [a, b] = [z + 0.25 + ((go - 0.5) * j) / 4, z + 0.25 + ((go - 0.5) * (j + 1)) / 4];
        k.solid.bar([x, Y + 0.18, s ? a : b], [x, Y + 1.02, s ? b : a], 0.035, 0.035, '#d9d6cc');
      }
    }
    for (let z = z0 + 6; z < z1; z += 18) lampPost(k, QUAY.x - 2.2, z);
  };
  // Open at the bridges' mouths and wherever a landing joins.
  const gaps = [...CANALS.map((c) => [c.z0 - 2, c.z1 + 2]), ...CITY_DOCKS.filter((d) => d.yaw).map((d) => { const m = d.half ? d.half + 2 : 3.4; return [d.pos[2] - m, d.pos[2] + m]; })].sort((a, b) => a[0] - b[0]);
  let from = QUAY.z0 + 2;
  for (const [a, b] of [...gaps, [QUAY.z1 - 2, 0]]) {
    (from > CANAL.z1 && a < YAYASAN.z ? lattice : line)(from, a);
    from = b;
  }
  // Along the Kedayan, on the eco corridor's side.
  const berth = CITY_DOCKS.find((d) => !d.yaw && d.pos[2] > 0)!.pos[0];
  for (const [a, b] of [[KEDAYAN.x1 + 1, berth - 2.6], [berth + 2.6, QUAY.x - 2]]) {
    for (const y of [0.55, 1.05]) k.solid.bar([a, Y + y, KEDAYAN.z0 - 0.6], [b, Y + y, KEDAYAN.z0 - 0.6], 0.06, 0.06, '#e9e6dc');
    for (let x = a; x <= b; x += 2.4) k.solid.box([x, Y + 0.55, KEDAYAN.z0 - 0.6], [0.09, 1.1, 0.09], '#e9e6dc');
    for (let x = a + 8; x < b; x += 17) lampPost(k, x, KEDAYAN.z0 - 2);
  }
  for (let x = -322; x > -436; x -= 19) {
    lampPost(k, x, CANAL.z0 - 1.6);
    lampPost(k, x - 8, CANAL.z1 + 1.6);
  }
}

// --- jetties -------------------------------------------------------------------------------

/** A landing: a concrete deck, a hipped shelter over it and steps into the water, built to the
 * same step as a Tambing's. Local +z runs out over the river. */
function jetty(k: Kit, i: number, roof: string): void {
  const d = CITY_DOCKS[i];
  const s = new Solid();
  const lamp = new Solid();
  const out = !!d.yaw; // over the river; the others are cut into a canal's bank
  const back = out ? -(d.pos[0] - QUAY.x) : -4;
  const deep = STAIR.hi - back;
  s.box([0, Y - 0.2, STAIR.hi - deep / 2], [out ? 6.4 : 4, 0.4, deep], '#c9c3b4');
  const n = 9;
  for (let j = 0; j < n; j++) {
    const t = (j + 0.5) / n;
    s.box([0, STAIR.hiY * (1 - t) - 0.1, STAIR.hi + (STAIR.lo - STAIR.hi) * t], [2.2, 0.18, 0.36], '#d8d2c3');
  }
  for (const e of [-1.16, 1.16]) {
    s.bar([e, STAIR.hiY - 0.25, STAIR.hi], [e, -0.9, STAIR.lo + 0.9], 0.14, 0.4, '#a8a294');
    s.bar([e, STAIR.hiY + 0.95, STAIR.hi], [e, 0.9, STAIR.lo + 0.1], 0.07, 0.07, '#f0ede4');
    for (const t of [0, 0.5, 1]) {
      const [z, y] = [STAIR.hi + (STAIR.lo + 0.1 - STAIR.hi) * t, STAIR.hiY + 0.95 - (STAIR.hiY + 0.05) * t];
      s.rod([e, y - 1.1, z], [e, y, z], 0.05, 0.05, '#f0ede4', 6);
    }
  }
  if (out) {
    for (const e of [-3.05, 3.05]) for (let z = back + 0.5; z <= 0.6; z += 2) {
      s.box([e, Y + 0.5, z], [0.08, 1, 0.08], '#f0ede4');
      if (z + 2 <= 0.6) s.box([e, Y + 1, z + 1], [0.07, 0.07, 2], '#f0ede4');
    }
    for (const p of [-2.6, 2.6]) for (const z of [0.4, -5]) s.rod([p, Y, z], [p, Y + 3, z], 0.13, 0.13, '#f0ede4', 8);
    s.box([0, Y + 3.05, -2.3], [6, 0.2, 6.4], '#f0ede4');
    hip(s, 0, Y + 3.15, -2.3, 7.4, 7.6, 1.7, roof);
    for (const p of [-2.2, 2.2]) s.box([p, Y + 0.45, -2.6], [0.5, 0.1, 3.6], '#8a6a45');
    lamp.box([0, Y + 2.9, -2.3], [0.5, 0.12, 2.4], '#fff3d6');
  }
  const m = new THREE.Matrix4().makeRotationY(d.yaw).setPosition(...d.pos);
  k.solid.take(s.geometry().applyMatrix4(m));
  if (out) k.lamp.take(lamp.geometry().applyMatrix4(m));
  if (out) for (const side of [0, 1]) sign(k.root, d.name.toUpperCase(), [d.pos[0] + (side ? 1.75 : -6.2), Y + 3.05, d.pos[2]], 4.6, 0.55, side ? Math.PI / 2 : -Math.PI / 2, '#21405c');
}

// --- Yayasan ---------------------------------------------------------------------------------

/** One of Yayasan's pavilions, after photographs: a white-columned arcade under a skirt roof, two
 * storeys of brown stone oversailing it with green-framed windows, deep eaves with a carved
 * white fascia, and a grey tiled roof stepping up to a gabled ridge along x. */
function pavilion(k: Kit, x: number, z: number, L: number, W: number, floors: number): void {
  const [STONE_BROWN, BAND, WHITE, SLATE, GREEN] = ['#a9764f', '#8a5c3c', '#f1ecdf', '#59626b', '#2f7d74'];
  const [G, F] = [5, 3.6];
  const top = Y + G + F * floors;
  const skirt = (y: number, l: number, w: number, out: number, rise: number) => {
    // A narrow roof all round a wall l by w, falling outwards.
    const [a, b] = [l / 2, w / 2];
    const inner: V[] = [[x - a, y + rise, z - b], [x + a, y + rise, z - b], [x + a, y + rise, z + b], [x - a, y + rise, z + b]];
    const outer: V[] = [[x - a - out, y, z - b - out], [x + a + out, y, z - b - out], [x + a + out, y, z + b + out], [x - a - out, y, z + b + out]];
    for (let i = 0; i < 4; i++) k.solid.quad(outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i], SLATE, true);
    k.solid.box([x, y - 0.18, z], [l + out * 2, 0.36, w + out * 2], WHITE);
  };
  // Ground floor: glass set back behind the columns.
  k.solid.box([x, Y + 0.25, z], [L + 1, 0.5, W + 1], '#8f8a80');
  k.solid.box([x, Y + G / 2, z], [L - 5, G, W - 5], '#c8b497');
  k.glass.box([x, Y + 2, z], [L - 8, 3, W - 4.8], '#46555a');
  k.glass.box([x, Y + 2, z], [L - 4.8, 3, W - 8], '#46555a');
  const cols = (n: number, at: (t: number) => [number, number]) => {
    for (let i = 0; i <= n; i++) {
      const [cx, cz] = at(i / n);
      k.solid.rod([cx, Y + 0.5, cz], [cx, Y + G - 0.6, cz], 0.36, 0.33, WHITE, 10);
      k.solid.box([cx, Y + G - 0.45, cz], [0.95, 0.4, 0.95], '#d8c79e');
    }
  };
  for (const s of [-1, 1]) {
    cols(Math.round(L / 4.2), (t) => [x + (t - 0.5) * (L - 0.8), z + s * (W / 2 - 0.4)]);
    cols(Math.round(W / 4.2), (t) => [x + s * (L / 2 - 0.4), z + (t - 0.5) * (W - 0.8)]);
  }
  skirt(Y + G - 0.1, L, W, 2, 0.8);
  // Upper floors, the top one stepping out over the one below.
  for (let f = 0; f < floors; f++) {
    const o = f === floors - 1 ? 0.9 : 0;
    const y = Y + G + F * f;
    k.solid.box([x, y + F / 2, z], [L + o, F, W + o], STONE_BROWN);
    k.solid.box([x, y + 0.25, z], [L + o + 0.3, 0.5, W + o + 0.3], BAND);
    const win = (n: number, at: (t: number) => [number, number], alongX: boolean) => {
      for (let i = 0; i < n; i++) {
        const [wx, wz] = at((i + 0.5) / n);
        const size = (w: number, h: number, d: number): V => (alongX ? [w, h, d] : [d, h, w]);
        k.solid.box([wx, y + 2, wz], size(2.1, 1.9, 0.2), GREEN);
        k.glass.box([wx, y + 2, wz], size(1.75, 1.55, 0.26), '#6fa09a');
      }
    };
    for (const s of [-1, 1]) {
      win(Math.round(L / 3.6), (t) => [x + (t - 0.5) * (L - 1.5), z + s * ((W + o) / 2)], true);
      win(Math.round(W / 3.6), (t) => [x + s * ((L + o) / 2), z + (t - 0.5) * (W - 1.5)], false);
    }
  }
  // Eaves, fascia, and the roof: a shallow hip, then a steeper gabled ridge riding on it.
  const e = 2.6;
  k.solid.box([x, top + 0.15, z], [L + e * 2, 0.3, W + e * 2], '#e4dcc8');
  for (const s of [-1, 1]) {
    k.solid.box([x, top + 0.4, z + s * (W / 2 + e)], [L + e * 2 + 0.2, 0.75, 0.2], WHITE);
    k.solid.box([x + s * (L / 2 + e), top + 0.4, z], [0.2, 0.75, W + e * 2 + 0.2], WHITE);
  }
  hip(k.solid, x, top + 0.7, z, L + e * 2, W + e * 2, 3.4, SLATE);
  const [rl, rw, ry, rh] = [L * 0.5, W * 0.42, top + 2.6, 4.4];
  for (const s of [-1, 1]) {
    k.solid.quad([x - rl / 2 - 0.8, ry, z + s * rw / 2], [x + rl / 2 + 0.8, ry, z + s * rw / 2], [x + rl / 2 + 0.8, ry + rh, z], [x - rl / 2 - 0.8, ry + rh, z], SLATE, true);
    k.solid.quad([x + s * rl / 2, ry, z - rw / 2], [x + s * rl / 2, ry, z + rw / 2], [x + s * rl / 2, ry + rh, z], [x + s * rl / 2, ry + rh, z], '#cfd6d4', true);
  }
  k.solid.bar([x - rl / 2 - 0.8, ry + rh, z], [x + rl / 2 + 0.8, ry + rh, z], 0.35, 0.3, WHITE);
}

function yayasan(k: Kit): void {
  const { x0, x1, z, gap, wing } = YAYASAN;
  // Two mirrored rows, a lower pavilion on the river and a taller one towards the mosque.
  for (const s of [-1, 1]) {
    const zc = z + s * (gap + wing / 2);
    pavilion(k, x0 - 14.5, zc, 25, wing - 3, 2);
    pavilion(k, x1 + 15, zc, 28, wing - 1, 3);
    k.solid.box([(x0 + x1) / 2, Y + 4.4, zc], [12, 8.8, 9], '#a9764f');
  }
  // The court: patterned paving on the mosque's axis, white urns of bougainvillea, cafe huts.
  const court = (a: number, b: number, w: number, color: string, y: number) => k.solid.box([(a + b) / 2, Y + y, z], [a - b, 0.05, w], color);
  court(x0 + 4, x1 - 6, 6, '#8d7b6c', 0.06);
  court(x0 + 4, x1 - 6, 3.6, '#e2d8c4', 0.075);
  for (let x = x0 + 2; x > x1 - 4; x -= 3) k.solid.box([x, Y + 0.09, z], [1.7, 0.05, 1.7], '#7c4c3a', [0, Math.PI / 4, 0]);
  for (const { i, x } of URNS) for (const s of [-1, 1]) {
    k.solid.lathe([x, Y, z + s * 8], [[0.45, 0], [0.8, 0.25], [1.05, 0.85], [0.8, 1.35], [0.9, 1.5]], '#f3efe4', 14);
    k.solid.ball([x, Y + 2, z + s * 8], 0.85, i % 2 ? '#c93a86' : '#3f7a35', [1, 0.8, 1], 8);
    if (i % 2) {
      k.solid.box([x - 5, Y + 1.1, z + s * 9.4], [2.6, 2.2, 2.2], '#6d3f2a');
      hip(k.solid, x - 5, Y + 2.2, z + s * 9.4, 3.8, 3.4, 1.1, '#cdbb93');
    }
    lampPost(k, x - 2, z + s * 5.4);
  }
  sign(k.root, 'KOMPLEKS YAYASAN SULTAN HAJI HASSANAL BOLKIAH', [x0 + 0.6, Y + 5.9, z - gap - wing / 2], 15, 0.8, Math.PI / 2, '#f6e3a8');
  sign(k.root, 'YAYASAN', [x0 + 0.6, Y + 5.9, z + gap + wing / 2], 8, 1, Math.PI / 2, '#f6e3a8');
  riverSteps(k);
  street(k);
  car(k);
}

/** Jalan Masjid Omar Ali Saifuddien (ROAD), and its zebra crossing from the river steps to the court. */
function street(k: Kit): void {
  const { x0, x1, median, z0, z1, link, turn, zebra } = ROAD;
  const [LINE, KERB] = ['#eceade', '#d9d3c4'];
  const flat = (a: number, b: number, c: number, d: number, color: string, y: number) => k.solid.box([(a + b) / 2, Y + y, (c + d) / 2], [Math.abs(a - b), 0.05, Math.abs(c - d)], color);
  const mid = (x0 + x1) / 2;
  flat(x0, x1, z0, z1, ASPHALT, 0.06);
  flat(x1, -350, z0, z0 + link, ASPHALT, 0.06); // to Jalan McArthur
  for (let x = x1 - 3; x > -341; x -= 5) flat(x, x - 2.4, z0 + link / 2 - 0.07, z0 + link / 2 + 0.07, LINE, 0.075);
  flat(x1, x1 - 3.4, z0 + link, z1 - turn, PAVE, 0.05); // the pavement before Yayasan
  flat(x1, KEDAYAN.x1 + 20, z1 - turn, z1, ASPHALT, 0.06); // inland, to the mosque
  for (let x = x1 - 3; x > KEDAYAN.x1 + 22; x -= 5) flat(x, x - 2.4, z1 - turn / 2 - 0.07, z1 - turn / 2 + 0.07, LINE, 0.075);
  const clear = (z: number, m: number) => Math.abs(z - zebra.z) > zebra.half + m;
  for (let z = z0 + link + 2; z < z1 - 2; z += 5) if (clear(z + 1, 2.5)) for (const s of [-1, 1]) flat(mid + s * 4 - 0.07, mid + s * 4 + 0.07, z, z + 2.2, LINE, 0.075);
  for (const [a, b] of [[z0 + link + 1, zebra.z - zebra.half - 0.6], [zebra.z + zebra.half + 0.6, z1 - turn - 1]]) {
    // The strip between: kerbed, clipped hedges and flowers, tall lamps.
    k.solid.box([mid, Y + 0.09, (a + b) / 2], [median, 0.18, b - a], KERB);
    k.solid.box([mid, Y + 0.12, (a + b) / 2], [median - 0.3, 0.18, b - a - 0.3], GRASS);
    for (let z = a + 1.6, i = 0; z < b - 1; z += 2.6, i++) k.solid.ball([mid, Y + 0.45, z], 0.55, i % 3 ? '#3f7a35' : '#c93a86', [1, 0.8, 1.5], 8);
    for (let z = a + 9; z < b - 4; z += 22) {
      k.solid.rod([mid, Y, z], [mid, Y + 6.4, z], 0.1, 0.07, '#2f3a3a', 8);
      for (const s of [-1, 1]) {
        k.solid.bar([mid, Y + 6.3, z], [mid + s * 1.7, Y + 6.6, z], 0.07, 0.07, '#2f3a3a');
        k.lamp.box([mid + s * 1.7, Y + 6.55, z], [0.7, 0.1, 0.26], '#fff3d6');
      }
    }
  }
  // The crossing: bars along the traffic, stop lines, and a sign each side.
  for (let x = x0 - 0.7; x > x1; x -= 1.05) if (Math.abs(x - mid) > median / 2 + 0.2) flat(x - 0.27, x + 0.27, zebra.z - zebra.half, zebra.z + zebra.half, LINE, 0.075);
  flat(mid - median / 2, mid + median / 2, zebra.z - zebra.half - 0.6, zebra.z + zebra.half + 0.6, PAVE, 0.075);
  for (const s of [-1, 1]) flat(mid + s * (median / 2 + 0.2), mid + s * 6.8, zebra.z + s * (zebra.half + 1), zebra.z + s * (zebra.half + 1.3), LINE, 0.075);
  for (const [x, s] of [[x0 + 0.5, 1], [x1 - 0.5, -1]]) {
    const z = zebra.z + s * (zebra.half + 0.6);
    k.solid.rod([x, Y, z], [x, Y + 2.7, z], 0.045, 0.045, '#e9e6dc', 6);
    k.solid.box([x, Y + 2.7, z], [0.72, 0.72, 0.05], '#1f5fb8');
    for (const f of [-1, 1]) k.solid.quad([x - 0.27, Y + 2.45, z + f * 0.03], [x + 0.27, Y + 2.45, z + f * 0.03], [x, Y + 2.98, z + f * 0.03], [x, Y + 2.98, z + f * 0.03], '#f4f6f8', true);
  }
  // Its name, to be read from the steps and from the court.
  const [nx, nz] = [x1 - 1, zebra.z - 9];
  for (const e of [-2.4, 2.4]) k.solid.rod([nx, Y, nz + e], [nx, Y + 2.6, nz + e], 0.05, 0.05, '#cfd3d4', 6);
  k.solid.box([nx, Y + 2.45, nz], [0.08, 0.62, 5.4], '#176b3c');
  for (const s of [-1, 1]) sign(k.root, 'JALAN MASJID OMAR ALI SAIFUDDIEN', [nx + s * 0.06, Y + 2.45, nz], 5, 0.42, (s * Math.PI) / 2, '#ffffff');
  for (const n of k.root.children.slice(-2)) if (n instanceof THREE.Mesh) Object.assign(n.material, { emissive: new THREE.Color('#8a8a8a'), emissiveMap: n.material.map }); // road signs shine back
}

/** A little blue hatchback of our own design, nose towards +z. */
function car(k: Kit): void {
  const [BLUE, DEEP, DARK, GLASS, CHROME] = ['#1f63d6', '#174da8', '#17191d', '#20303c', '#cfd5da'];
  const [s, lamp] = [new Solid(), new Solid()];
  const { w, d } = CAR;
  const half = w / 2;
  s.pad([0, 0.5, 0], [w, 0.44, d], 0.13, BLUE);
  s.pad([0, 0.71, -0.1], [w - 0.1, 0.24, d - 0.5], 0.1, BLUE);
  s.pad([0, 0.78, 1.28], [w - 0.18, 0.12, 1.1], 0.06, BLUE); // the bonnet
  s.box([0, 0.3, 0], [w - 0.08, 0.14, d - 0.24], DARK);
  // The cabin: four leaning sides of glass under a white roof.
  const low: V[] = [[-half + 0.1, 0.8, 0.95], [half - 0.1, 0.8, 0.95], [half - 0.1, 0.8, -1.72], [-half + 0.1, 0.8, -1.72]];
  const top: V[] = [[-half + 0.24, 1.36, 0.22], [half - 0.24, 1.36, 0.22], [half - 0.24, 1.36, -1.42], [-half + 0.24, 1.36, -1.42]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    s.quad(low[i], low[j], top[j], top[i], GLASS, true);
    s.bar(low[i], top[i], 0.07, 0.07, BLUE);
  }
  s.pad([0, 1.39, -0.6], [w - 0.4, 0.09, 1.74], 0.04, '#f2f4f5');
  for (const e of [-1, 1]) {
    s.bar([e * (half - 0.1), 0.8, -0.42], [e * (half - 0.24), 1.36, -0.45], 0.05, 0.09, BLUE); // the pillar behind the door
    s.box([e * (half + 0.002), 0.62, 0], [0.012, 0.05, d - 0.7], '#f2f4f5'); // a stripe
    s.box([e * (half + 0.004), 0.72, -0.2], [0.02, 0.03, 0.16], CHROME);
    s.pad([e * (half + 0.07), 0.9, 0.72], [0.16, 0.11, 0.08], 0.03, DEEP);
    for (const z of [-1.2, 1.2]) {
      s.rod([e * (half - 0.2), 0.31, z], [e * (half + 0.015), 0.31, z], 0.31, 0.31, DARK, 18);
      s.rod([e * (half + 0.01), 0.31, z], [e * (half + 0.03), 0.31, z], 0.19, 0.17, CHROME, 10);
    }
    s.rod([e * 0.6, 0.62, d / 2 - 0.05], [e * 0.6, 0.62, d / 2 + 0.01], 0.15, 0.15, CHROME, 14);
    lamp.rod([e * 0.6, 0.62, d / 2], [e * 0.6, 0.62, d / 2 + 0.025], 0.12, 0.12, '#fff6dc', 14);
    lamp.box([e * 0.66, 0.66, -d / 2 - 0.005], [0.24, 0.13, 0.03], '#d8231c');
  }
  s.box([0, 0.5, d / 2 + 0.005], [0.7, 0.13, 0.03], DARK);
  for (const e of [-1, 1]) s.box([0, 0.42, e * (d / 2 + 0.012)], [0.46, 0.12, 0.02], '#111317');
  const m = new THREE.Matrix4().setPosition(CAR.x, Y + 0.08, CAR.z);
  k.solid.take(s.geometry().applyMatrix4(m));
  k.lamp.take(lamp.geometry().applyMatrix4(m));
}

/** The broad flight running straight into the river, after photographs: fine concrete treads with
 * dark rubber nosings, weed below the tide, between two white walls that slope down with it. */
function riverSteps(k: Kit): void {
  const { z } = YAYASAN;
  const { half, run } = RIVER_STEPS;
  const n = 14; // down to the waterline; the flight goes on under it
  const [go, rise] = [run / n, STAIR.hiY / n];
  for (let j = 0; j < n + 9; j++) {
    const [x, y] = [QUAY.x + go * j, STAIR.hiY - rise * j];
    k.solid.box([x + go / 2, y - 0.9, z], [go, 1.8, half * 2], y > 0.75 ? (j % 2 ? '#b9b4a8' : '#b1ac9f') : y > 0.3 ? '#8d897a' : '#55543f');
    k.solid.box([x + go - 0.05, y + 0.012, z], [0.1, 0.03, half * 2 - 0.3], '#26282b');
  }
  const slope = STAIR.hiY / run;
  for (const s of [-1, 1]) {
    const e = z + s * (half + 0.3);
    const at = (x: number, y: number): V => [QUAY.x + x, y, e];
    const end = run + 2.6;
    // The wall, its top parallel to the treads, and a rounded coping.
    for (const d of [-0.3, 0.3]) k.solid.quad([QUAY.x - 1, -3, e + d], [QUAY.x + end, -3, e + d], [QUAY.x + end, STAIR.hiY + 0.62 - end * slope, e + d], [QUAY.x - 1, Y + 0.62, e + d], '#efeade', true);
    k.solid.tube([at(-1.4, Y + 0.66), at(0, Y + 0.66), at(end, STAIR.hiY + 0.66 - end * slope)], [[0.12, 0.4], [0.12, 0.4], [0.12, 0.4]], '#f8f5ec', 12, 0.3);
    // A handrail, and a lamp at the head of each wall.
    const rail = (x: number): V => at(x, STAIR.hiY + 1.45 - Math.max(0, x) * slope);
    k.solid.tube([rail(-1), rail(0), rail(run - 0.2)], [0.045, 0.045, 0.045], '#dfe3e2', 8);
    for (const x of [-1, 0, run / 2, run - 0.2]) { const [a, b, c] = rail(x); k.solid.rod([a, b - 0.85, c], [a, b, c], 0.035, 0.035, '#dfe3e2', 7); }
    lampPost(k, QUAY.x - 2, z + s * (half + 0.3));
    // Shade to wait in, either side of the way through.
    const c = z + s * 10.5;
    for (const [px, pz] of [[-3.2, -3.4], [-3.2, 3.4], [-7.4, -3.4], [-7.4, 3.4]]) k.solid.rod([QUAY.x + px, Y, c + pz], [QUAY.x + px, Y + 2.9, c + pz], 0.12, 0.12, '#f0ede4', 10);
    k.solid.box([QUAY.x - 5.3, Y + 2.95, c], [5.2, 0.18, 7.8], '#f0ede4');
    hip(k.solid, QUAY.x - 5.3, Y + 3.04, c, 6.4, 9, 1.7, '#3f6f8e');
    for (const px of [-4.4, -6.2]) {
      k.solid.pad([QUAY.x + px, Y + 0.45, c], [0.5, 0.09, 5.4], 0.03, '#8a6a45');
      for (const pz of [-2.2, 0, 2.2]) k.solid.box([QUAY.x + px, Y + 0.2, c + pz], [0.4, 0.4, 0.12], '#cfc8b8');
    }
    k.lamp.box([QUAY.x - 5.3, Y + 2.82, c], [0.5, 0.1, 3], '#fff3d6');
    sign(k.root, 'YAYASAN', [QUAY.x - 2.62, Y + 2.7, c], 3.6, 0.5, Math.PI / 2, '#21405c');
  }
  // Tall striped posts at either side, that a boatman can see to come in by.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.solid.rod([QUAY.x - 1.3, Y + i * 0.27, z + s * (half - 1.1)], [QUAY.x - 1.3, Y + (i + 1) * 0.27, z + s * (half - 1.1)], 0.2, 0.2, i % 2 ? '#17191d' : '#f2c21d', 14);
  // Mooring posts along the top step.
  for (let e = -14; e <= 14; e += 4) if (e % 8) k.solid.lathe([QUAY.x - 0.45, Y, z + e], [[0.13, 0], [0.1, 0.3], [0.17, 0.36], [0.15, 0.44], [0.01, 0.47]], '#2f3338', 12);
}

// --- the Waterfront ----------------------------------------------------------------------------

function waterfront(k: Kit): void {
  const TONES = ['#e9dfc9', '#dfe5e4', '#e8cfae', '#d5dfd2', '#efe6d8'];
  const ROOFS = ['#8c3b34', '#4a6a5a', '#8c3b34', '#39617f', '#8a5a3a'];
  SHOPS.forEach((z, i) => {
    const [x, w, h] = [SHOP_X - 6, 19, i % 2 ? 10.5 : 7.4];
    k.solid.box([x, Y + h / 2, z], [12, h, w], TONES[i % 5]);
    k.solid.box([x, Y + h + 0.2, z], [12.8, 0.4, w + 0.8], '#b9b2a2');
    hip(k.solid, x, Y + h + 0.4, z, 13.4, w + 1.4, 2.8, ROOFS[i % 5]);
    // Five-foot way: a verandah on posts.
    k.solid.box([SHOP_X + 1.3, Y + 3.5, z], [2.8, 0.25, w], ROOFS[i % 5]);
    for (let e = -8; e <= 8; e += 4) k.solid.rod([SHOP_X + 2.5, Y, z + e], [SHOP_X + 2.5, Y + 3.4, z + e], 0.12, 0.12, '#f0ede4', 6);
    for (let e = -7; e <= 7; e += 3.5) {
      k.glass.box([SHOP_X + 0.05, Y + 1.5, z + e], [0.14, 2.6, 2.7], '#40525a');
      for (let y = 5; y < h - 0.8; y += 3.1) k.glass.box([SHOP_X + 0.05, Y + y, z + e], [0.14, 1.6, 1.7], '#5a7380');
    }
  });
  sign(k.root, 'BANDAR SERI BEGAWAN', [-306.5, Y + 1.5, -14], 17, 1.9, Math.PI / 2, '#b5281f');
  k.solid.box([-306.9, Y + 0.25, -14], [0.9, 0.5, 18], '#d9d3c4');

  // Downtown behind: offices of six to fourteen floors, set back from the river.
  for (const [x, z, w, d, h, tone] of OFFICES) {
    k.solid.box([x, Y + h / 2, z], [w, h, d], tone);
    k.solid.box([x, Y + h + 0.5, z], [w * 0.5, 2.4, d * 0.5], '#a9a49a');
    k.solid.box([x, Y + h, z], [w + 0.8, 0.7, d + 0.8], '#b5afa2');
    for (let y = 3.2; y < h - 1; y += 3.5) {
      k.glass.box([x, Y + y, z], [w + 0.16, 1.5, d - 2], '#5b6c76');
      k.glass.box([x, Y + y, z], [w - 2, 1.5, d + 0.16], '#5b6c76');
    }
  }
}

/** Mercu Dirgahayu 60: a golden horn and globe, ٦٠, over a five-sided pool with a pillar at each corner. */
function mercu(k: Kit): void {
  const { x, z, r } = MERCU;
  const [GOLD, BLACK] = ['#c79a34', '#2b2c31'];
  const corner = (i: number, d: number): [number, number] => [x + Math.cos((i / 5) * 2 * Math.PI) * d, z + Math.sin((i / 5) * 2 * Math.PI) * d];
  const five = (d: number, y: number, h: number, color: string) => k.solid.add(new THREE.CylinderGeometry(d, d, h, 5), color, place([x, Y + y + h / 2, z], [0, Math.PI / 2, 0]));
  for (const [i, d] of [r, r - 0.7, r - 1.4].entries()) {
    five(d, i * 0.18, 0.2, '#55575c');
    five(d - 0.05, i * 0.18 + 0.2, 0.012, '#8b8d90');
  }
  five(r - 2, 0.5, 0.75, BLACK);
  five(r - 2.3, 1.22, 0.05, '#4aa0bf'); // the pool
  five(r - 3.9, 1.2, 0.45, '#3a3b41');
  for (let i = 0; i < 5; i++) {
    const [px, pz] = corner(i, r - 2);
    k.solid.box([px, Y + 1.5, pz], [0.75, 2.4, 0.75], BLACK, [0, (-i / 5) * 2 * Math.PI, 0]);
    k.lamp.box([px, Y + 1.7, pz], [0.8, 1.1, 0.3], '#ffe2a8', [0, (-i / 5) * 2 * Math.PI, 0]);
    k.gold.lathe([px, Y + 2.7, pz], [[0.34, 0], [0.42, 0.2], [0.3, 0.5], [0.05, 0.75], [0.01, 0.95]], GOLD, 12);
  }
  const B = Y + 1.6;
  const at = ([e, y]: [number, number], out = 0): V => [x + out, B + y, z + e];
  const horn: [number, number][] = [[-1.1, -0.1], [-1.75, 2.6], [-1.95, 4.8], [-1.6, 7.2], [-0.8, 9.4], [0.4, 11.2], [1.45, 12.4]];
  k.gold.tube(horn.map((p) => at(p)), [0.62, 0.6, 0.54, 0.45, 0.36, 0.26, 0.14], GOLD, 14);
  k.gold.tube(([[1.75, 12.75], [0.9, 12.35], [-0.2, 12.5], [-1, 13.2], [-1.5, 14.3]] as [number, number][]).map((p) => at(p)), [0.05, 0.27, 0.27, 0.17, 0.02], GOLD, 10); // the new moon on it
  // Two ribbons winding up it, and its strings.
  const wind = (pts: [number, number, number][]) => k.gold.tube(new THREE.CatmullRomCurve3(pts.map(([e, y, o]) => new THREE.Vector3(...at([e, y], o)))).getPoints(26).map((p): V => [p.x, p.y, p.z]), Array(27).fill(0.07), GOLD, 6);
  wind([[-1, 0.2, 0.5], [-2.4, 2.4, 0.8], [-1.2, 4.9, 0.9], [1.3, 7.4, 0.3], [2, 9.6, -0.4], [1, 11.7, -0.2]]);
  wind([[-0.8, 0.4, -0.5], [0.7, 2.6, -0.8], [-0.6, 4.9, -0.9], [-3.2, 7.2, -0.3], [-2.6, 9, 0.4], [0.2, 11, 0.3]]);
  for (let i = 0; i < 8; i++) k.gold.rod(at([1.35 - i * 0.12, 12.1 - i * 0.25]), at([-1.2 + i * 0.05, 1.2 + i * 1.05]), 0.018, 0.018, '#e8d59a', 4);
  k.solid.lathe([x, B - 0.05, z + 2.75], [[1.75, 0], [0.45, 0.85]], '#8f7f78', 5, false);
  k.gold.ball([x, B + 1.95, z + 2.75], 1.25, GOLD, [1, 1, 1], 24);
}

/** The old Royal Customs House, two long cream storeys under a flat roof with a glass hall across the middle
 * and a round end: the Brunei Energy Hub, open as a museum. */
function hub(k: Kit): void {
  const { x, z, w, l, hall, round } = HUB;
  const [WALL, EAVE, BRONZE] = ['#e6d9c6', '#f3efe6', '#8a6f55'];
  const H = 7.6;
  k.solid.box([x, Y + 0.2, z], [w * 2 + 0.5, 0.4, l * 2 + 0.5], '#3a3b3d');
  k.solid.box([x, Y + H / 2, z], [w * 2, H, l * 2], WALL);
  k.solid.box([x, Y + H + 0.15, z], [w * 2 + 2.4, 0.35, l * 2 + 1.2], EAVE);
  k.solid.box([x, Y + H + 0.5, z], [w * 2 - 1.5, 0.5, l * 2 - 1.5], '#c9c4b8');
  for (const s of [-1, 1]) {
    const f = x + s * w;
    k.solid.box([f, Y + 4, z], [0.3, 0.35, l * 2], EAVE);
    for (let e = -l + 2; e < l - 1; e += 4) {
      const c = z + e + 2;
      k.solid.box([f, Y + H / 2, z + e], [0.5, H, 0.45], EAVE); // a pier each bay
      if (Math.abs(e + 2) < hall.l) continue;
      k.glass.box([f, Y + 5.8, c], [0.2, 2.3, 3.1], '#3d4a50');
      for (const m of [-1.55, -0.52, 0.52, 1.55]) k.solid.box([f + s * 0.12, Y + 5.8, c + m], [0.08, 2.3, 0.1], '#f7f4ec');
      for (const y of [4.65, 5.9, 6.95]) k.solid.box([f + s * 0.12, Y + y, c], [0.08, 0.1, 3.1], '#f7f4ec');
      if (Math.round((e + l) / 4) % 3 === 1) k.glass.box([f, Y + 2.1, c], [0.2, 1.8, 2.6], '#51626a');
      else for (let v = -1.2; v <= 1.2; v += 0.6) k.glass.box([f, Y + 3.2, c + v], [0.14, 0.5, 0.2], '#51626a');
      k.lamp.box([f + s * 0.45, Y + 0.2, c], [0.2, 0.12, 0.6], '#ffd9a0'); // washing the wall from below
    }
  }
  // The glass hall: a bronze frame with a door in it, taller than the rest.
  const hw = w * 2 + hall.out + hall.back;
  const hx = x + (hall.out - hall.back) / 2;
  const T = 9.4;
  k.glass.box([hx, Y + T / 2, z], [hw - 0.4, T - 0.4, hall.l * 2 - 0.4], '#4f7f80');
  k.solid.box([hx, Y + T, z], [hw + 1.6, 0.4, hall.l * 2 + 1.6], EAVE);
  k.solid.box([hx, Y + 4.4, z], [hw + 0.3, 0.4, hall.l * 2 + 0.3], BRONZE);
  for (const s of [-1, 1]) {
    const f = hx + (s * hw) / 2;
    for (let e = -hall.l; e <= hall.l; e += 2) k.solid.box([f, Y + T / 2, z + e], [0.16, T, 0.14], BRONZE);
    for (const y of [2.2, 6.9]) k.solid.box([f, Y + y, z], [0.16, 0.12, hall.l * 2], BRONZE);
    for (let e = -hw / 2; e <= hw / 2; e += hw / 6) k.solid.box([hx + e, Y + T / 2, z + s * hall.l], [0.14, T, 0.16], BRONZE);
    // The portal.
    for (const e of [-3.6, 3.6]) k.solid.box([f + s * 0.4, Y + 4.7, z + e], [1.2, 9.4, 1], '#b59a7c');
    k.solid.box([f + s * 0.4, Y + 4.7, z], [1.2, 1, 8.2], '#b59a7c');
    k.solid.box([f + s * 0.4, Y + 9.3, z], [1.4, 0.9, 8.4], '#b59a7c');
    k.glass.box([f + s * 0.25, Y + 1.7, z], [0.3, 3.2, 2.6], '#20303a');
    k.lamp.box([f + s * 0.42, Y + 3.45, z], [0.1, 0.12, 2.9], '#fff3d6');
    for (const e of [-1.45, 1.45]) k.lamp.box([f + s * 0.42, Y + 1.75, z + e], [0.1, 3.5, 0.12], '#fff3d6');
    k.lamp.box([hx + s * (hw / 2 + 0.8), Y + T - 0.1, z], [0.08, 0.14, hall.l * 2 + 1.4], '#ffffff');
    sign(k.root, s > 0 ? 'ROYAL CUSTOMS HOUSE' : 'BRUNEI ENERGY HUB', [f + s * 1.02, Y + 4.7, z], 7.4, 0.62, (s * Math.PI) / 2, '#3d2c1c');
    sign(k.root, s > 0 ? 'BRUNEI ENERGY HUB' : 'DERMAGA DIRAJA', [x + s * (w + 0.35), Y + 4.05, z - s * 17], 9, 0.8, (s * Math.PI) / 2, '#7a5a2c');
  }
  // The round end, with its white banded parapet.
  const c: V = [x, Y, z + l];
  k.solid.lathe(c, [[round + 0.4, 0], [round + 0.4, 0.5]], '#2f3032', 28);
  k.solid.lathe(c, [[round, 0.3], [round, 5]], WALL, 28);
  for (let i = 0; i < 6; i++) k.solid.lathe(c, [[round + 0.95, 4.7 + i * 0.32], [round + 1.05, 4.98 + i * 0.32]], i % 2 ? '#f4f1ea' : '#dcd8ce', 28);
  k.solid.lathe(c, [[round + 1, 4.7], [0.01, 4.7]], '#cfcabf', 28, false);
  k.solid.lathe(c, [[round + 1, 6.4], [0.01, 6.6]], '#cfcabf', 28, false);
  for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) k.glass.box([x + Math.sin(a) * round, Y + 2.7, z + l + Math.cos(a) * round], [0.6, 3.4, 0.2], '#2f5055', [0, a, 0]);
}

/** The cafe on the square, under a white tent drawn up to two peaks. */
function tents(k: Kit): void {
  const { x, z, w, d } = TENTS;
  k.solid.box([x, Y + 0.1, z], [w + 3, 0.2, d + 3], '#8f9496');
  k.solid.box([x, Y + 1.75, z], [w, 3.3, d], '#ece5d6');
  for (const s of [-1, 1]) for (let e = -d / 2 + 1.6; e < d / 2 - 1; e += 3.2) k.glass.box([x + (s * w) / 2, Y + 1.6, z + e], [0.16, 2.3, 2.2], '#3f8c86');
  for (const [e, h] of [[-d / 4 - 0.6, 10.5], [d / 4 + 0.6, 8.8]]) {
    k.solid.lathe([x, Y, z + e], [[7.2, 3.5], [5.2, 3.9], [3.2, 4.8], [1.7, 6.2], [0.75, h - 1.4], [0.35, h]], '#f6f5f1', 12, false);
    k.solid.lathe([x, Y - 0.05, z + e], [[0.35, h], [0.75, h - 1.4], [1.7, 6.2], [3.2, 4.8], [5.2, 3.9], [7.2, 3.5]], '#dedcd4', 12, false);
    k.solid.rod([x, Y + 3, z + e], [x, Y + h + 1.1, z + e], 0.2, 0.14, '#cfd5d7', 8);
    for (const s of [-1, 1]) k.solid.bar([x + s * 6.8, Y, z + e], [x + s * 6.2, Y + 3.75, z + e], 0.16, 0.16, '#e9e6dc');
  }
}

/** A tree for a park: a trunk and a few balls of leaves. */
function tree(k: Kit, x: number, z: number, i: number): void {
  const h = 2.6 + ((i * 7) % 5) * 0.22;
  const green = ['#4d8a3a', '#3f7a35', '#5c9440', '#7a3f3a'][i % 4];
  k.solid.rod([x, Y, z], [x, Y + h, z], 0.16, 0.1, '#6b5238', 6);
  k.solid.ball([x, Y + h + 0.7, z], 1.5, green, [1, 0.85, 1], 8);
  k.solid.ball([x + 0.8, Y + h + 0.1, z + 0.4], 1, green, [1, 0.8, 1], 7);
  k.solid.ball([x - 0.7, Y + h + 0.2, z - 0.6], 1.05, green, [1, 0.8, 1], 7);
}

/** A white sail on slanting struts, high at two corners and low at the other two. */
function sail(k: Kit, x: number, z: number, yaw: number, y = Y): void {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (u: number, h: number, v: number): V => [x + u * c + v * s, y + h, z - u * s + v * c];
  const N = 6;
  const skin = (i: number, j: number): V => {
    const [p, q] = [(i / N) * 2 - 1, (j / N) * 2 - 1];
    const pinch = 1 - 0.28 * (1 - Math.max(Math.abs(p), Math.abs(q)) ** 2); // edges drawn in between the corners
    const edge = 1 - 0.2 * ((1 - p * p) * q * q + (1 - q * q) * p * p);
    return at(p * 4.6 * edge * (0.72 + 0.28 * pinch), 5 + 2.3 * p * q, q * 4.6 * edge * (0.72 + 0.28 * pinch));
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) k.solid.quad(skin(i, j), skin(i + 1, j), skin(i + 1, j + 1), skin(i, j + 1), '#f3f2ee', true);
  for (const [p, q] of [[0, 0], [0, N], [N, 0], [N, N]]) {
    const top = skin(p, q);
    const foot = at((p / N - 0.5) * 2.6, 0, (q / N - 0.5) * 2.6);
    k.solid.rod(foot, top, 0.13, 0.09, '#fbfaf6', 7);
    k.solid.box([foot[0], y + 0.3, foot[2]], [0.6, 0.6, 0.6], '#e4e1d8');
  }
}

/** The eco corridor, Taman Mahkota Jubli Emas: the oval garden, the walk along the Kedayan, and over its mouth the
 * white bridge with its sails and golden crescent. */
function park(k: Kit): void {
  const { x, z, rx, rz } = PARK;
  const [STONE_PATH, BRICK, SOIL, CREAM_WALL] = ['#cfd2d0', '#c08a5a', '#5a4232', '#efe8d8'];
  const oval = (cx: number, cz: number, a: number, b: number, color: string, y: number, h = 0.05) => k.solid.add(new THREE.CylinderGeometry(1, 1, h, 48), color, place([cx, Y + y, cz], [0, 0, 0], [a, 1, b]));
  /** A path along points, `w` wide. */
  const path = (pts: [number, number][], w: number, color: string, y: number) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([px, pz]) => new THREE.Vector3(px, Y + y, pz)));
    const n = pts.length * 7;
    const side = (i: number, s: number): V => {
      const [p, t] = [c.getPoint(i / n), c.getTangent(i / n)];
      return [p.x - t.z * s * (w / 2), p.y, p.z + t.x * s * (w / 2)];
    };
    for (let i = 0; i < n; i++) k.solid.quad(side(i, -1), side(i + 1, -1), side(i + 1, 1), side(i, 1), color, true);
  };
  const flat = (a: number, b: number, c: number, d: number, color: string, y: number) => k.solid.box([(a + b) / 2, Y + y, (c + d) / 2], [Math.abs(a - b), 0.05, Math.abs(c - d)], color);
  // The walk along the river, with a lane for bicycles.
  flat(-313, KEDAYAN.x1, KEDAYAN.z0 - 8, KEDAYAN.z0, STONE_PATH, 0.03);
  flat(-313, KEDAYAN.x1, KEDAYAN.z0 - 7.4, KEDAYAN.z0 - 5.2, '#a5573f', 0.05);
  // The oval: a ring to walk round, lawns inside it.
  oval(x, z, rx, rz, STONE_PATH, 0.04);
  oval(x, z, rx - 3.6, rz - 3.6, '#6b9a45', 0.07);
  // The walk beside the river, from Yayasan's steps: a strip of lawn, two long pools, and the garden opening off it.
  path([[-306.5, ROAD.z1 + 1], [-307.5, 172], [-308, z], [-310, 216], [-322, KEDAYAN.z0 - 5]], 5, STONE_PATH, 0.045);
  path([[-312, ROAD.z1 + 2], [-321, 165], [-330, 172]], 4, STONE_PATH, 0.05);
  for (const [px, pz] of [[-317.4, 167.5], [-313.8, 176]]) {
    k.solid.box([px, Y + 0.25, pz], [1.9, 0.5, 8], CREAM_WALL);
    k.solid.box([px, Y + 0.5, pz], [1.4, 0.06, 7.5], '#4aa0bf');
    for (let i = 0; i < 4; i++) k.lamp.lathe([px, Y + 0.5, pz - 2.7 + i * 1.8], [[0.06, 0], [0.05, 0.9], [0.2, 0.5]], '#e4f6ff', 6);
  }
  // The other way round, on the mosque's side: a long curve from the street to the Kedayan.
  path([[-330, ROAD.z1 + 1], [-352, 157.5], [-375, 169], [-386, 192], [-384, 216], [-390, KEDAYAN.z0 - 6]], 3.6, STONE_PATH, 0.045);
  // Winding paths over the lawn, meeting at a round brick floor.
  const P = 0.11;
  path([[x + rx - 2, z], [x + 21, z + 6], [x + 10, z + 1], [x, z + 5], [x - 12, z - 2], [x - 21, z + 5], [x - rx + 2, z]], 3, STONE_PATH, P);
  path([[x + 12, z - rz + 3], [x + 8, z - 17], [x + 13, z - 6], [x + 2, z + 3], [x - 5, z + 13], [x, z + rz - 2]], 2.6, STONE_PATH, P + 0.015);
  path([[x - 10, z - rz + 3], [x - 6, z - 14], [x + 1, z + 1]], 2.6, STONE_PATH, P + 0.03);
  oval(x + 1, z + 3, 5.2, 5.2, BRICK, P + 0.03);
  oval(x + 1, z + 3, 3.4, 3.4, '#e2d8c4', P + 0.06);
  // Beds of clipped shrubs and flowers behind low curving walls.
  const FLOWERS = ['#7a2f3f', '#3f7a35', '#c93a86', '#6d9a3a', '#e0a92e'];
  for (const [i, [bx, bz, a, b]] of ([[22, -10, 5.4, 4.2], [18, 14, 5, 3.6], [-22, 13, 5, 3.2], [-13, 21.5, 5.4, 3.4], [2, -23, 4.4, 3.2], [-27, -3, 2.8, 2.4], [7, 15, 4, 3.4]] as const).entries()) {
    oval(x + bx, z + bz, a + 0.35, b + 0.35, CREAM_WALL, 0.24, 0.4);
    oval(x + bx, z + bz, a, b, SOIL, 0.3, 0.42);
    for (let j = 0, n = Math.round(a * b * 1.6); j < n; j++) {
      const [q, t] = [Math.sqrt((j + 0.5) / n) * 0.9, j * 2.39996];
      k.solid.ball([x + bx + Math.cos(t) * q * a, Y + 0.68, z + bz + Math.sin(t) * q * b], 0.42, FLOWERS[(i + (q > 0.6 ? 1 : 0)) % 5], [1, 0.75, 1], 5);
    }
  }
  for (const g of GLOBES) {
    k.solid.box([g.x, Y + 0.45, g.z], [0.85, 0.7, 0.85], '#f2efe6');
    k.lamp.ball([g.x, Y + 1.2, g.z], 0.42, '#f3dfae', [1, 1, 1], 12); // lit from inside after dark
  }
  // The playground: a soft floor, a tower with a slide, and swings.
  oval(PLAY.x, PLAY.z, PLAY.r, PLAY.r * 0.8, '#39434a', P + 0.05);
  for (const [i, e] of [-4.6, 4.4].entries()) k.solid.ball([PLAY.x + e, Y + 0.3, PLAY.z + 2 - i * 4], 0.6, i ? '#2f7fd0' : '#e8b13a', [1, 0.8, 1], 10);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.solid.rod([PLAY.x + a, Y, PLAY.z + b], [PLAY.x + a, Y + 3, PLAY.z + b], 0.08, 0.08, '#2f7fd0', 6);
  k.solid.box([PLAY.x, Y + 1.4, PLAY.z], [2.1, 0.12, 2.1], '#e8b13a');
  hip(k.solid, PLAY.x, Y + 3, PLAY.z, 2.8, 2.8, 1.1, '#d9493b');
  k.solid.bar([PLAY.x + 1, Y + 1.4, PLAY.z], [PLAY.x + 3.8, Y + 0.3, PLAY.z], 0.8, 0.1, '#3aa655');
  for (const t of PARK_TREES) tree(k, t.x, t.z, t.i);
  for (const cx of [-420, -368, -342]) k.solid.pad([cx, Y + 0.45, KEDAYAN.z0 - 3], [2.4, 0.12, 0.6], 0.04, '#8a6a45'), k.solid.box([cx, Y + 0.2, KEDAYAN.z0 - 3], [1.8, 0.4, 0.4], '#cfc8b8');
  k.solid.box([-311.4, Y + 0.9, 164], [0.5, 1.8, 9], CREAM_WALL);
  for (const s of [-1, 1]) sign(k.root, 'TAMAN MAHKOTA JUBLI EMAS', [-311.4 + s * 0.27, Y + 1.1, 164], 8.2, 0.8, (s * Math.PI) / 2, '#8a6a1c');

  // The far bank: trees down to the water, and the landing of the bridge.
  for (let i = 0; i < 26; i++) tree(k, -326 - ((i * 37) % 110), KEDAYAN.z1 + 6 + ((i * 11) % 22), i);
  flat(QUAY.x, -324, KEDAYAN.z1, QUAY.z1 - 3, STONE_PATH, 0.03);
  const bridge = SPANS[2];
  const [z0, z1] = spanEnds(bridge);
  sail(k, bridge.x - 9, z0 + 4, 0.5);
  sail(k, bridge.x + 8, z1 + 1, -0.4);
  // The crescent, on the round platform over the middle of the river: two golden arcs a stride apart, laced together.
  const { x: cx, z: cz } = CRESCENT;
  const Yc = spanY(bridge, cz);
  const M = 16;
  const arc = (i: number, inner: boolean, side: number): V => {
    const t = i / M;
    const a = -1.15 + 2.3 * t;
    const thick = 2.6 * Math.sin(Math.PI * t) ** 0.8;
    const R = 8 - (inner ? thick : 0);
    return [cx + side * 0.7, Yc + 0.8 + 7.4 + Math.sin(a) * R * 1.02, cz + 4 - Math.cos(a) * R];
  };
  k.solid.lathe([cx, Yc, cz], [[1.5, 0], [1.5, 0.4], [1.1, 0.75], [0.02, 0.8]], '#f2efe6', 24);
  for (let i = 0; i < M; i++) for (const s of [-1, 1]) {
    for (const inner of [false, true]) k.gold.rod(arc(i, inner, s), arc(i + 1, inner, s), 0.09, 0.09, '#d0a03a', 5);
    k.gold.rod(arc(i, i % 2 > 0, s), arc(i + 1, i % 2 === 0, s), 0.055, 0.055, '#d0a03a', 4);
    if (s > 0) for (const inner of [false, true]) k.gold.rod(arc(i, inner, -1), arc(i, inner, 1), 0.055, 0.055, '#d0a03a', 4);
  }
}

// --- Tamu Kianggeh ---------------------------------------------------------------------------------

function tamu(k: Kit): void {
  const { z, depth } = TAMU;
  const COLORS = ['#d9493b', '#e8b13a', '#3c8f5a', '#2f7fa8', '#e07b39', '#b9559a'];
  const PRODUCE = ['#5f9c3a', '#d9402f', '#f0b429', '#8d3f74', '#f07f2e', '#cfd06a', '#7a5230'];
  // Two open halls end to end, a gap at the landing: rows of stalls under long gabled roofs.
  for (const [a, b] of HALLS) {
    const [xm, L] = [(a + b) / 2, a - b];
    const zm = z - depth / 2;
    for (let x = a - 0.4; x >= b; x -= (L - 0.8) / Math.round(L / 6)) for (const e of [0, -depth]) k.solid.rod([x, Y, z + e], [x, Y + 4, z + e], 0.16, 0.16, '#efe9da', 8);
    k.solid.box([xm, Y + 4.05, zm], [L + 0.6, 0.24, depth + 0.6], '#efe9da');
    const slope = (s: number, y: number, from: number, to: number, rise: number, color: string) =>
      k.solid.quad([a + 1.2, y, zm + s * from], [b - 1.2, y, zm + s * from], [b - 1.2, y + rise, zm + s * to], [a + 1.2, y + rise, zm + s * to], color, true);
    for (const s of [-1, 1]) {
      slope(s, Y + 4.1, depth / 2 + 1.4, 3, 2.5, '#2f7d6b');
      slope(s, Y + 7.3, 3.6, 0, 1.5, '#2f7d6b'); // the raised vent roof
    }
    for (const x of [a - 1, xm, b + 1]) k.solid.box([x, Y + 7, zm], [0.2, 0.9, 6], '#efe9da');
  }
  for (const { i, e, x, z } of STALLS) {
    k.solid.box([x, Y + 0.45, z], [3, 0.9, 1.5], i % 2 ? '#8a6a45' : '#a98a5e');
    for (let j = 0; j < 5; j++) k.solid.box([x - 1.2 + j * 0.6, Y + 1.02, z], [0.52, 0.26, 1.2], PRODUCE[(i * 3 + j + e * 2) % PRODUCE.length | 0]);
    if (e === 7.5) k.lamp.box([x, Y + 3.5, z], [0.9, 0.1, 0.2], '#fff3d6');
  }
  sign(k.root, 'TAMU KIANGGEH', [-365, Y + 5.2, z + 0.4], 11, 1.5, 0, '#a3271f');
  k.solid.box([-365, Y + 5.2, z + 0.2], [12, 1.9, 0.25], '#f4eedd');
  for (const e of [-5.6, 5.6]) k.solid.rod([-365 + e, Y, z + 0.2], [-365 + e, Y + 5.4, z + 0.2], 0.16, 0.16, '#efe9da', 8);
  // The older market: umbrellas and mats along both banks.
  for (const { i, x, z: zz } of UMBRELLAS) {
    k.solid.rod([x, Y, zz], [x, Y + 2.5, zz], 0.05, 0.05, '#ddd', 5);
    k.solid.lathe([x, Y + 2.1, zz], [[1.8, 0], [1.1, 0.5], [0.04, 0.8]], COLORS[i % COLORS.length], 8, false);
    k.solid.box([x, Y + 0.3, zz], [2.4, 0.6, 1.2], '#a98a5e');
    for (let j = 0; j < 4; j++) k.solid.box([x - 0.9 + j * 0.6, Y + 0.7, zz], [0.5, 0.24, 1], PRODUCE[(i + j) % PRODUCE.length]);
  }
  bridges(k);
}

/** The road bridge at the canal's mouth, the footbridge by the market and the two curving decks over the
 * Kedayan with the crescent's platform between them: all high enough to sail under, none with a leg in the water. */
function bridges(k: Kit): void {
  const span = (i: number, color: string, rail: string) => {
    const b = SPANS[i];
    const { w, over } = b;
    const [z0, z1] = [over.z0 - 1, over.z1 + 1];
    const top = b.clear + 0.9;
    const [x, y] = [(z: number) => spanX(b, z), (z: number) => spanY(b, z)];
    const n = b.bow ? 40 : 20;
    const [from, to] = spanEnds(b);
    for (let i = 0; i < n; i++) {
      const [p, q] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
      k.solid.bar([x(p), y(p) - 0.35, p], [x(q), y(q) - 0.35, q], w, 0.7, color);
      for (const e of [-1, 1]) {
        const side = e * (w / 2 - 0.12);
        // Open where the two decks run together, and at the ways across to the crescent.
        const m = (p + q) / 2;
        if (b.bow && e * b.bow < 0 && (Math.abs(x(m) - b.x) < w * 0.55 || Math.abs(m - CRESCENT.z) < CRESCENT.way)) continue;
        for (const h of b.bow ? [0.3, 0.55, 0.8, 1.05] : [1]) k.solid.bar([x(p) + side, y(p) + h, p], [x(q) + side, y(q) + h, q], h > 0.9 ? 0.1 : 0.04, h > 0.9 ? 0.1 : 0.04, rail);
        k.solid.rod([x(p) + side, y(p), p], [x(p) + side, y(p) + 1, p], 0.06, 0.06, rail, 5);
        if (b.bow) k.lamp.bar([x(p) + e * (w / 2 + 0.02), y(p) - 0.5, p], [x(q) + e * (w / 2 + 0.02), y(q) - 0.5, q], 0.05, 0.08, '#cfe6ff');
      }
    }
    for (const z of [z0 - 0.6, z1 + 0.6]) k.solid.box([x(z), (Y + top) / 2 - 0.3, z], [w * 0.9, top - Y, 1.4], STONE);
  };
  span(0, '#8f8c84', '#e9e6dc');
  span(1, '#c9583e', '#f2efe6');
  for (const i of [2, 3]) span(i, '#f1efe8', '#c3cacc');
  // The platform the crescent stands on: a white dish hung between them, railed but for its two ways in.
  const { x, z, r, way, reach } = CRESCENT;
  const y = spanY(SPANS[2], z);
  k.solid.lathe([x, y - 1.9, z], [[0.4, 0], [2.6, 0.5], [r - 0.3, 1.35], [r, 1.6], [r, 1.88], [0.02, 1.9]], '#f1efe8', 40);
  k.solid.add(new THREE.CylinderGeometry(r - 0.7, r - 0.7, 0.03, 40), '#d9c9a4', place([x, y + 0.01, z]));
  k.lamp.add(new THREE.TorusGeometry(r + 0.02, 0.05, 5, 48), '#cfe6ff', place([x, y - 0.2, z], [Math.PI / 2, 0, 0]));
  for (const e of [-1, 1]) {
    k.solid.box([x + e * (r + reach) / 2, y - 0.25, z], [reach - r + 1.4, 0.5, way * 2], '#f1efe8');
    for (const s of [-1, 1]) for (const h of [0.3, 0.55, 0.8, 1.05]) k.solid.bar([x + e * (r - 0.1), y + h, z + s * way], [x + e * (reach - 0.4), y + h, z + s * way], h > 1 ? 0.1 : 0.04, h > 1 ? 0.1 : 0.04, '#c3cacc');
  }
  const n = 40;
  for (let i = 0; i < n; i++) {
    const at = (j: number, h: number): V => { const a = (j / n) * 2 * Math.PI; return [x + Math.cos(a) * (r - 0.15), y + h, z + Math.sin(a) * (r - 0.15)]; };
    if (Math.abs(at(i + 0.5, 0)[2] - z) < way) continue;
    for (const h of [0.3, 0.55, 0.8, 1.05]) k.solid.bar(at(i, h), at(i + 1, h), h > 1 ? 0.1 : 0.04, h > 1 ? 0.1 : 0.04, '#c3cacc');
    k.solid.rod(at(i, 0), at(i, 1), 0.05, 0.05, '#c3cacc', 5);
  }
}

export function addCity(scene: THREE.Scene): void {
  const k: Kit = { solid: new Solid(), glass: new Solid(), lamp: new Solid(), gold: new Solid(), root: new THREE.Group() };
  ground(k);
  railings(k);
  const ROOFS = ['#8c3b34', '#2f7d6b', '#a8842c', '#3c7a44', '#3c7a44', '#39617f'];
  CITY_DOCKS.forEach((d, i) => { if (!d.half) jetty(k, i, ROOFS[i - 1]); });
  for (const p of jettyPiles()) k.solid.rod([p.x, -4, p.z], [p.x, Y - 0.3, p.z], p.r, p.r, '#a8a294', 8);
  yayasan(k);
  waterfront(k);
  mercu(k);
  hub(k);
  tents(k);
  park(k);
  tamu(k);
  k.root.add(k.solid.mesh(floodlit(0.07)));
  const [glass, lamp] = [k.glass.mesh(windows()), k.lamp.mesh(lamps())];
  glass.castShadow = lamp.castShadow = false;
  k.root.add(glass, lamp, k.gold.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, emissive: 0x8a5c0c, emissiveIntensity: 0.35 })));
  scene.add(k.root);
}
