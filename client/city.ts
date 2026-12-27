import * as THREE from 'three';
import { CAR, CITY_DOCKS, HALLS, OFFICES, RIVER_STEPS, ROAD, SHOPS, SHOP_X, SPANS, STAIR, STALLS, TAMU, UMBRELLAS, URNS, YAYASAN, jettyPiles, spanY } from '../shared/city';
import { CANAL, QUAY } from '../shared/islands';
import { DECK_Y } from '../shared/prefabs';
import { lettering } from './boatModel';
import { Solid, place, type V } from './solid';
import { lightAtNight } from './weather';

// Bandar Seri Begawan's river front, drawn from the plan in shared/city.ts: the river wall and
// promenade, Yayasan's two wings framing the mosque, the Waterfront's shops and royal wharf,
// and Tamu Kianggeh along its canal.
// ponytail: an impression from descriptions, not surveyed; upgrade path is measured photos.

const Y = DECK_Y;
const [STONE, CREAM, TRIM, PAVE, GRASS, ASPHALT] = ['#b9b2a2', '#ece2cc', '#cdbf9f', '#c2b6a0', '#5c8240', '#55575a'];
/** Walls that are floodlit after dark, and windows and lamps that light up. */
export const floodlit = (strength = 0.16): THREE.MeshStandardMaterial =>
  lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 0xffd9a0, strength);
const windows = (): THREE.MeshStandardMaterial => lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.2 }), 0xffbf6b, 0.6);
const lamps = (): THREE.MeshStandardMaterial => lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 0xffd28a, 2.4);

interface Kit { solid: Solid; glass: Solid; lamp: Solid; root: THREE.Group }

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
  slab(QUAY.x, QUAY.back, CANAL.z1, QUAY.z1);
  slab(QUAY.x, QUAY.back, QUAY.z0, CANAL.z0);
  slab(CANAL.x1, QUAY.back, CANAL.z0, CANAL.z1);
  const pave = (x0: number, x1: number, z0: number, z1: number, color = PAVE, y = 0.02) => k.box([(x0 + x1) / 2, Y + y, (z0 + z1) / 2], [Math.abs(x0 - x1), 0.05, z1 - z0], color);
  pave(QUAY.x, -313, CANAL.z1, QUAY.z1); // the promenade
  pave(QUAY.x, -313, QUAY.z0, CANAL.z0);
  pave(ROAD.x1, YAYASAN.x1 - 8, YAYASAN.z - YAYASAN.gap - 2, YAYASAN.z + YAYASAN.gap + 2, '#d3c6ab'); // the court
  pave(-313, -441, TAMU.z - TAMU.depth - 5, CANAL.z0); // market side
  pave(-313, -441, CANAL.z1, CANAL.z1 + 6);
  pave(-341, -350, CANAL.z1 + 6, ROAD.z0 + 1, ASPHALT, 0.03); // Jalan McArthur
  for (let z = CANAL.z1 + 10; z < 66; z += 8) pave(-345.3, -345.7, z, z + 3, '#e8e4d8', 0.05);
  // Coping along every edge a boat can reach.
  const cope = (a: V, b: V) => k.bar(a, b, 0.7, 0.35, '#d9d3c4');
  const [x, e] = [QUAY.x - 0.3, CANAL.x1];
  const c = Y + 0.1;
  cope([x, c, QUAY.z0], [x, c, CANAL.z0]);
  cope([x, c, CANAL.z1], [x, c, QUAY.z1]);
  for (const [z, s] of [[CANAL.z0, -1], [CANAL.z1, 1]]) cope([x, c, z + s * 0.3], [e, c, z + s * 0.3]);
  cope([e - 0.3, c, CANAL.z0], [e - 0.3, c, CANAL.z1]);
  // Weed and tide marks on the wall.
  k.box([QUAY.x + 0.03, 0.2, (CANAL.z1 + QUAY.z1) / 2], [0.1, 1.2, QUAY.z1 - CANAL.z1], '#4c4a38');
  k.box([QUAY.x + 0.03, 0.2, (CANAL.z0 + QUAY.z0) / 2], [0.1, 1.2, CANAL.z0 - QUAY.z0], '#4c4a38');
  for (const [z, s] of [[CANAL.z0, 1], [CANAL.z1, -1]]) k.box([(QUAY.x + e) / 2, 0.2, z + s * 0.03], [QUAY.x - e, 1.2, 0.1], '#4c4a38');
}

/** Railings along the promenade, open where a jetty joins. */
function railings(k: Kit): void {
  const line = (z0: number, z1: number) => {
    for (const y of [0.55, 1.05]) k.solid.bar([QUAY.x - 0.6, Y + y, z0], [QUAY.x - 0.6, Y + y, z1], 0.06, 0.06, '#e9e6dc');
    for (let z = z0; z <= z1 + 0.01; z += 2.4) k.solid.box([QUAY.x - 0.6, Y + 0.55, z], [0.09, 1.1, 0.09], '#e9e6dc');
    for (let z = z0 + 6; z < z1; z += 18) lampPost(k, QUAY.x - 2.2, z);
  };
  const [y, w] = [CITY_DOCKS[0].pos[2], CITY_DOCKS[1].pos[2]];
  line(CANAL.z1 + 2, w - 3.4);
  line(w + 3.4, y - RIVER_STEPS.half - 2);
  line(y + RIVER_STEPS.half + 2, QUAY.z1 - 2);
  line(QUAY.z0 + 2, CANAL.z0 - 2);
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
  const back = i === 2 ? -4 : -(d.pos[0] - QUAY.x);
  const deep = STAIR.hi - back;
  s.box([0, Y - 0.2, STAIR.hi - deep / 2], [i === 2 ? 4 : 6.4, 0.4, deep], '#c9c3b4');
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
  if (i !== 2) {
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
  if (i !== 2) k.lamp.take(lamp.geometry().applyMatrix4(m));
  if (i !== 2) for (const side of [0, 1]) sign(k.root, d.name.toUpperCase(), [d.pos[0] + (side ? 1.75 : -6.2), Y + 3.05, d.pos[2]], 4.6, 0.55, side ? Math.PI / 2 : -Math.PI / 2, '#21405c');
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
  const { x0, x1, median, z0, z1, link, zebra } = ROAD;
  const [LINE, KERB] = ['#eceade', '#d9d3c4'];
  const flat = (a: number, b: number, c: number, d: number, color: string, y: number) => k.solid.box([(a + b) / 2, Y + y, (c + d) / 2], [Math.abs(a - b), 0.05, Math.abs(c - d)], color);
  const mid = (x0 + x1) / 2;
  flat(x0, x1, z0, z1, ASPHALT, 0.06);
  flat(x1, -350, z0, z0 + link, ASPHALT, 0.06); // to Jalan McArthur
  for (let x = x1 - 3; x > -341; x -= 5) flat(x, x - 2.4, z0 + link / 2 - 0.07, z0 + link / 2 + 0.07, LINE, 0.075);
  flat(x1, x1 - 3.4, z0 + link, z1, PAVE, 0.05); // the pavement before Yayasan
  const clear = (z: number, m: number) => Math.abs(z - zebra.z) > zebra.half + m;
  for (let z = z0 + link + 2; z < z1 - 2; z += 5) if (clear(z + 1, 2.5)) for (const s of [-1, 1]) flat(mid + s * 4 - 0.07, mid + s * 4 + 0.07, z, z + 2.2, LINE, 0.075);
  for (const [a, b] of [[z0 + link + 1, zebra.z - zebra.half - 0.6], [zebra.z + zebra.half + 0.6, z1 - 2]]) {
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
  // Mooring posts along the top step.
  for (let e = -14; e <= 14; e += 4) if (e % 8) k.solid.lathe([QUAY.x - 0.45, Y, z + e], [[0.13, 0], [0.1, 0.3], [0.17, 0.36], [0.15, 0.44], [0.01, 0.47]], '#2f3338', 12);
}

// --- the Waterfront ----------------------------------------------------------------------------

function waterfront(k: Kit): void {
  const TONES = ['#e9dfc9', '#dfe5e4', '#e8cfae', '#d5dfd2', '#efe6d8'];
  const ROOFS = ['#8c3b34', '#4a6a5a', '#8c3b34', '#39617f', '#8a5a3a'];
  SHOPS.forEach((z, i) => {
    const [x, w, h] = [SHOP_X - 6, 19, i % 2 ? 10.5 : 7.4];
    k.solid.box([x, Y + h / 2, z], [12, h, w], TONES[i]);
    k.solid.box([x, Y + h + 0.2, z], [12.8, 0.4, w + 0.8], '#b9b2a2');
    hip(k.solid, x, Y + h + 0.4, z, 13.4, w + 1.4, 2.8, ROOFS[i]);
    // Five-foot way: a verandah on posts, with awnings and tables on the promenade.
    k.solid.box([SHOP_X + 1.6, Y + 3.5, z], [3.4, 0.25, w], ROOFS[i]);
    for (let e = -8; e <= 8; e += 4) k.solid.rod([SHOP_X + 3, Y, z + e], [SHOP_X + 3, Y + 3.4, z + e], 0.12, 0.12, '#f0ede4', 6);
    for (let e = -7; e <= 7; e += 3.5) {
      k.glass.box([SHOP_X + 0.05, Y + 1.5, z + e], [0.14, 2.6, 2.7], '#40525a');
      for (let y = 5; y < h - 0.8; y += 3.1) k.glass.box([SHOP_X + 0.05, Y + y, z + e], [0.14, 1.6, 1.7], '#5a7380');
    }
    for (const e of [-6, 0, 6]) {
      k.solid.rod([-310, Y, z + e], [-310, Y + 2.5, z + e], 0.05, 0.05, '#eee', 5);
      k.solid.lathe([-310, Y + 2.3, z + e], [[1.7, 0], [0.05, 0.8]], ['#d9493b', '#f2efe6', '#2f7f8c'][(i + (e + 6) / 6) % 3], 8, false);
      k.solid.rod([-310, Y, z + e], [-310, Y + 0.75, z + e], 0.5, 0.55, '#8a6a45', 8);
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

/** The road bridge at the canal's mouth and the footbridge by the market: both high enough to
 * sail under, neither with a leg in the water. */
function bridges(k: Kit): void {
  const span = (i: number, color: string, rail: string) => {
    const b = SPANS[i];
    const { x, w, ramp } = b;
    const [z0, z1] = [CANAL.z0 - 1, CANAL.z1 + 1];
    const top = b.clear + 0.9;
    const y = (z: number) => spanY(b, z);
    const n = 20;
    const [from, to] = [z0 - ramp, z1 + ramp];
    for (let i = 0; i < n; i++) {
      const [p, q] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
      k.solid.bar([x, y(p) - 0.35, p], [x, y(q) - 0.35, q], w, 0.7, color);
      for (const e of [-1, 1]) {
        k.solid.bar([x + e * (w / 2 - 0.12), y(p) + 1, p], [x + e * (w / 2 - 0.12), y(q) + 1, q], 0.1, 0.1, rail);
        k.solid.rod([x + e * (w / 2 - 0.12), y(p), p], [x + e * (w / 2 - 0.12), y(p) + 1, p], 0.06, 0.06, rail, 5);
      }
    }
    for (const z of [z0 - 0.6, z1 + 0.6]) k.solid.box([x, (Y + top) / 2 - 0.3, z], [w * 0.9, top - Y, 1.4], STONE);
  };
  span(0, '#8f8c84', '#e9e6dc');
  span(1, '#c9583e', '#f2efe6');
}

export function addCity(scene: THREE.Scene): void {
  const k: Kit = { solid: new Solid(), glass: new Solid(), lamp: new Solid(), root: new THREE.Group() };
  ground(k);
  railings(k);
  jetty(k, 1, '#8c3b34');
  jetty(k, 2, '#2f7d6b');
  for (const p of jettyPiles()) k.solid.rod([p.x, -4, p.z], [p.x, Y - 0.3, p.z], p.r, p.r, '#a8a294', 8);
  yayasan(k);
  waterfront(k);
  tamu(k);
  k.root.add(k.solid.mesh(floodlit(0.07)));
  const [glass, lamp] = [k.glass.mesh(windows()), k.lamp.mesh(lamps())];
  glass.castShadow = lamp.castShadow = false;
  k.root.add(glass, lamp);
  scene.add(k.root);
}
