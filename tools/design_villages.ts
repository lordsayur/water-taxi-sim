// Lays out the villages the way Kampong Ayer is built: long straight walkways with
// houses packed along both sides, each reached by its own gangway, boat lanes cutting
// across, a timber footbridge humped over every lane and a concrete flyover over the wide
// ones. Then the things that make it a place: railings wherever nothing joins, power poles
// with their wires, a drop line to every roof, residents' boats tied up behind.
// Deterministic (seeded) and axis-aligned only.
//
//   node --import tsx tools/design_villages.ts
//
// Writes tools/village_layout.json (read by tools/build_villages.py, which builds the
// organism .blend files) and prints a feasibility report. Geometry comes from shared/
// (footprint, doorOf, villageLayouts), so the layout and the game cannot drift apart.
import { writeFileSync } from 'node:fs';
import { BERTH_Z } from '../shared/docks';
import { RAISED, VILLAGE_MANIFEST, doorOf, footprint, inFootprint, villageLayouts, type Footprint, type VillageManifest } from '../shared/villageManifest';

type Pt = [number, number];
interface Rect { x0: number; x1: number; z0: number; z1: number }
interface Run { from: Pt; to: Pt; sides: (1 | -1)[]; cap?: string }
interface Lane extends Rect { wide?: boolean }
interface Spec { v: number; seed: number; special: string[]; runs: Run[]; lanes: Lane[]; docks?: { at: Pt; yaw: number; name?: string }[] }

const SPAN = 5.1; // one flat bridge piece, metres
const HALF_W = 1.275; // half the deck width
const LANE = 8; // a boat lane, crossed by an arch_bridge
const WIDE = 17; // a main channel, crossed by a flyover_bridge
const GANG = 1.7; // one gangway
const DIRECT = HALF_W + GANG; // trunk centreline to a directly fronting house's receiver
const STUBBED = HALF_W + SPAN; // ... and to one set back behind a walkway piece
const KEEP = 0.7; // clearance between roofs
const POLE_STEP = 24; // metres between power poles, about
const REACH = doorOf({ name: 'tambing', x: 0, z: 0, yaw: 0 })[1]; // Tambing centre to its landward edge
/** What a plot may hold, by weight. */
const HOMES: [string, number][] = [['house_a', 5], ['house_b', 4], ['house_c', 3], ['house_d', 4], ['house_e', 2], ['house_f', 3], ['house_g', 3], ['house_h', 3], ['pondok', 0.6]];
const raisedHalf = (model: string) => RAISED[model][RAISED[model].length - 1][0];

// Receiver of a Tambing: where its trunk begins.
const recv = (i: number): Pt => doorOf({ ...VILLAGE_MANIFEST.docks[i], name: 'tambing' });
// The receiver is the centre of the trunk's first piece, so the trunk starts half a piece
// back toward the Tambing (flush with its footprint).
const LANDING = REACH; // Tambing centre to the trunk's start
const T0 = recv(0);
const T1 = recv(1);
const T2 = recv(2);
const S = 56; // trunk spacing where a lane runs between two trunks (deep houses fit each side)

// One entry per village: the archetype is the whole design. Tweak here, re-run.
const SPECS: Spec[] = [
  { // straight trunk to the lookout tower, a main channel and a lane across it
    v: 0, seed: 11, special: ['kedai', 'restaurant', 'masjid'],
    runs: [{ from: T0, to: [T0[0], T0[1] - 178], sides: [1, -1], cap: 'tower' }],
    lanes: [
      { x0: -70, x1: 70, z0: T0[1] - 66 - WIDE / 2, z1: T0[1] - 66 + WIDE / 2, wide: true },
      { x0: -70, x1: 70, z0: T0[1] - 134, z1: T0[1] - 126 },
    ],
  },
  { // L-shaped: east, then north to the school
    v: 1, seed: 5, special: ['bomba', 'kedai'],
    runs: [
      { from: T1, to: [T1[0] + 116.4, T1[1]], sides: [1, -1] },
      { from: [T1[0] + 115.1, T1[1]], to: [T1[0] + 115.1, T1[1] - 92], sides: [1, -1], cap: 'school' },
    ],
    lanes: [
      { x0: T1[0] + 58 - WIDE / 2, x1: T1[0] + 58 + WIDE / 2, z0: T1[1] - 70, z1: T1[1] + 70, wide: true },
      { x0: T1[0] + 76, x1: T1[0] + 170, z0: T1[1] - 50, z1: T1[1] - 42 },
    ],
  },
  { // ladder: two trunks linked at the Tambing end over the channel between them
    v: 2, seed: 3, special: ['restaurant', 'kedai'],
    runs: [
      { from: T2, to: [T2[0] - 140, T2[1]], sides: [1, -1], cap: 'billboard' },
      { from: [T2[0], T2[1] + S], to: [T2[0] - 140, T2[1] + S], sides: [1, -1], cap: 'pondok' },
      { from: [T2[0] - 1.3, T2[1]], to: [T2[0] - 1.3, T2[1] + S], sides: [] },
    ],
    lanes: [
      { x0: T2[0] - 170, x1: T2[0] + 14, z0: T2[1] + S / 2 - WIDE / 2, z1: T2[1] + S / 2 + WIDE / 2, wide: true },
      { x0: T2[0] - 84, x1: T2[0] - 76, z0: T2[1] - 70, z1: T2[1] + S + 70 },
    ],
  },
  { // compact grid: three trunks, two spines, four Tambings at the trunk ends
    v: 3, seed: 9, special: ['masjid', 'kedai', 'restaurant', 'bomba'],
    docks: [
      { at: [-45, 170], yaw: -90 },
      { at: [115, 170], yaw: 90 },
      { at: [-45, 170 + 2 * S], yaw: -90 },
      { at: [115, 170 + 2 * S], yaw: 90 },
    ],
    runs: [
      { from: [-45, 170], to: [115, 170], sides: [1, -1] },
      { from: [-45, 170 + S], to: [115, 170 + S], sides: [1, -1], cap: 'school' },
      { from: [-45, 170 + 2 * S], to: [115, 170 + 2 * S], sides: [1, -1] },
      { from: [10, 170], to: [10, 170 + 2 * S], sides: [] },
      { from: [66, 170], to: [66, 170 + 2 * S], sides: [] },
    ],
    lanes: [
      { x0: -70, x1: 140, z0: 170 + S / 2 - WIDE / 2, z1: 170 + S / 2 + WIDE / 2, wide: true },
      { x0: -70, x1: 140, z0: 170 + S * 1.5 - 4, z1: 170 + S * 1.5 + 4 },
    ],
  },
  { // the long canal, east of the RIPAS bridge: two trunks either side, three flyovers across
    v: 4, seed: 21, special: ['masjid', 'kedai', 'restaurant', 'school'],
    docks: [
      { at: [400, -130], yaw: 180, name: 'Kg Saba' },
      { at: [400 + S, 130], yaw: 0, name: 'Kg Peramu' },
    ],
    runs: [
      { from: [400, -130], to: [400, 128], sides: [1, -1], cap: 'pondok' },
      { from: [400 + S, 130], to: [400 + S, -128], sides: [1, -1], cap: 'tower' },
      ...[-84, 0, 84].map((z): Run => ({ from: [400, z], to: [400 + S, z], sides: [] })),
    ],
    lanes: [
      { x0: 400 + S / 2 - WIDE / 2, x1: 400 + S / 2 + WIDE / 2, z0: -170, z1: 170, wide: true },
      { x0: 340, x1: 520, z0: 38, z1: 46 },
    ],
  },
  { // the south canal: the longest, four flyovers
    v: 5, seed: 34, special: ['kedai', 'bomba', 'restaurant', 'masjid'],
    docks: [
      { at: [-30, 372], yaw: -90, name: 'Kg Pandai Besi' },
      { at: [240, 372 + S], yaw: 90, name: 'Kg Burong Pingai' },
    ],
    runs: [
      { from: [-30, 372], to: [238, 372], sides: [1, -1], cap: 'pondok' },
      { from: [240, 372 + S], to: [-28, 372 + S], sides: [1, -1], cap: 'billboard' },
      ...[14, 74, 142, 202].map((x): Run => ({ from: [x, 372], to: [x, 372 + S], sides: [] })),
    ],
    lanes: [
      { x0: -80, x1: 290, z0: 372 + S / 2 - WIDE / 2, z1: 372 + S / 2 + WIDE / 2, wide: true },
      { x0: 104, x1: 112, z0: 320, z1: 470 },
    ],
  },
];

// ---------------------------------------------------------------------------
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const unit = (a: Pt, b: Pt): Pt => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
const lenOf = (r: Run) => Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]);
const yawOf = (d: Pt) => Math.round((Math.atan2(d[0], d[1]) * 180) / Math.PI);
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const extent = (f: Footprint, u: Pt) => Math.abs(u[0] * f.cos - u[1] * f.sin) * f.hx + Math.abs(u[0] * f.sin + u[1] * f.cos) * f.hz;
const inRect = (r: Rect, x: number, z: number, g = 0) => x >= r.x0 - g && x <= r.x1 + g && z >= r.z0 - g && z <= r.z1 + g;

/** Sample a footprint's area on a 0.8 m grid. */
function* samples(f: Footprint): Generator<Pt> {
  for (let i = -f.hx; i <= f.hx + 1e-6; i += 0.8) for (let j = -f.hz; j <= f.hz + 1e-6; j += 0.8) yield [f.x + i * f.cos + j * f.sin, f.z - i * f.sin + j * f.cos];
}
const overlap = (a: Footprint, b: Footprint, grow: number) => {
  for (const p of samples(a)) if (inFootprint(b, p[0], p[1], grow)) return true;
  for (const p of samples(b)) if (inFootprint(a, p[0], p[1], grow)) return true;
  return false;
};
const hitsRect = (f: Footprint, r: Rect, g: number) => {
  for (const p of samples(f)) if (inRect(r, p[0], p[1], g)) return true;
  return false;
};
/** A footprint hugging a run's centreline, `grow` wider than the deck each side. */
const runBox = (run: Run, grow: number): Footprint => {
  const d = unit(run.from, run.to);
  const yaw = Math.atan2(d[0], d[1]);
  return { x: (run.from[0] + run.to[0]) / 2, z: (run.from[1] + run.to[1]) / 2, cos: Math.cos(yaw), sin: Math.sin(yaw), hx: HALF_W + grow, hz: lenOf(run) / 2 };
};
/** The facing (0/90/180/-90) that turns a model's receiver most toward -toward. */
const facing = (model: string, toward: Pt) => {
  let best = 0;
  let low = Infinity;
  for (const y of [0, 90, 180, -90]) {
    const s = dot(doorOf({ name: model, x: 0, z: 0, yaw: y }), toward);
    if (s < low) [best, low] = [y, s];
  }
  return best;
};

interface Placed { model: string; k: number; x: number; z: number; yaw: number; f: Footprint }
interface Piece { x: number; z: number; yaw: number }
interface Out {
  v: number;
  docks: ({ index: number; name: string; berth: number[] } & Piece)[];
  houses: Omit<Placed, 'f'>[];
  /** Walkway pieces; `s` stretches one slightly so a row of them fills its run exactly. */
  flats: ({ s: number } & Piece)[];
  gangways: Piece[];
  arches: ({ model: string } & Piece)[];
  rails: Piece[];
  poles: Piece[];
  /** Pole-to-pole lines and pole-to-roof drops: ends as [x, height above the deck, z]. */
  lines: { a: number[]; b: number[] }[];
  drops: { a: number[]; b: number[] }[];
  moored: Piece[];
}
const out: Out[] = [];
let newDocks = VILLAGE_MANIFEST.docks.length;
let failed = false;

for (const spec of SPECS) {
  let seed = spec.seed;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const note = (s: string) => console.error(`village ${spec.v}: ${s}`);

  // Tambings: village 3's move to the trunk ends; the rest stay.
  const docks = VILLAGE_MANIFEST.docks.flatMap((d, index) => (d.village === spec.v ? [{ index, name: d.name, berth: [0, BERTH_Z], x: d.x, z: d.z, yaw: d.yaw }] : []));
  spec.docks?.forEach(({ at, yaw, name }, k) => {
    // A Tambing the last export did not know yet takes the next index.
    docks[k] ??= { index: newDocks++, name: name!, berth: [0, BERTH_Z], x: 0, z: 0, yaw };
    const a = (yaw * Math.PI) / 180;
    Object.assign(docks[k], { yaw, x: r4(at[0] - Math.sin(a) * LANDING), z: r4(at[1] - Math.cos(a) * LANDING) });
  });
  const dockFeet = docks.map((d) => footprint('tambing', d.x, d.z, d.yaw));

  let next = 0;
  const special = [...spec.special];
  const placed: (Placed & { outward: Pt; door: Pt; along: number; run: Run })[] = [];
  const flats: Out['flats'] = [];
  const gangways: Piece[] = [];
  const arches: Out['arches'] = [];
  const archAt: { run: Run; c: number; half: number }[] = [];
  const trunkPieces: { run: Run; t: number; piece: Out['flats'][number] }[] = [];

  const tile = (a: Pt, b: Pt, run?: Run) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.4) return;
    const n = Math.max(1, Math.round(len / SPAN));
    const d = unit(a, b);
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * len;
      const piece = { x: r4(a[0] + d[0] * t), z: r4(a[1] + d[1] * t), yaw: yawOf(d), s: r4(len / n / SPAN) };
      flats.push(piece);
      if (run) trunkPieces.push({ run, t: dot([piece.x - run.from[0], piece.z - run.from[1]], d), piece });
    }
  };

  // 1. Trunks: flat pieces, broken by a raised bridge over each lane and by any earlier
  // trunk they cross (whose deck is already there).
  spec.runs.forEach((run, ri) => {
    const d = unit(run.from, run.to);
    const at = (t: number): Pt => [run.from[0] + d[0] * t, run.from[1] + d[1] * t];
    const L = lenOf(run);
    const cuts: { t0: number; t1: number }[] = [];
    for (const lane of spec.lanes) {
      const inside: number[] = [];
      for (let t = 0; t <= L; t += 0.05) if (inRect(lane, ...at(t))) inside.push(t);
      if (!inside.length || Math.abs(inside[inside.length - 1] - inside[0] - (lane.wide ? WIDE : LANE)) > 0.6) continue;
      const c = (inside[0] + inside[inside.length - 1]) / 2;
      const model = lane.wide ? 'flyover_bridge' : 'arch_bridge';
      const half = raisedHalf(model);
      if (c - half < 0 || c + half > L) throw new Error(`village ${spec.v}: a ${model} overhangs its walkway`);
      arches.push({ model, x: r4(at(c)[0]), z: r4(at(c)[1]), yaw: yawOf(d) });
      archAt.push({ run, c, half });
      cuts.push({ t0: c - half, t1: c + half });
    }
    for (const other of spec.runs.slice(0, ri)) {
      const box = runBox(other, 0);
      const inside: number[] = [];
      for (let t = 0; t <= L; t += 0.005) if (inFootprint(box, ...at(t))) inside.push(t);
      if (inside.length) cuts.push({ t0: inside[0], t1: inside[inside.length - 1] });
    }
    cuts.sort((a, b) => a.t0 - b.t0);
    let cursor = 0;
    for (const c of cuts) {
      if (c.t0 > cursor) tile(at(cursor), at(c.t0), run);
      cursor = Math.max(cursor, c.t1);
    }
    if (cursor < L) tile(at(cursor), run.to, run);
  });

  // 2. Houses.
  const fits = (model: string, x: number, z: number, yaw: number, own: Run, cap = false): Footprint | null => {
    const f = footprint(model, x, z, yaw);
    for (const o of placed) if (overlap(f, o.f, KEEP)) return null;
    for (const ln of spec.lanes) if (hitsRect(f, ln, 0.4)) return null;
    for (const r of spec.runs) if (!(cap && r === own) && overlap(f, runBox(r, r === own ? 0.4 : 1.2), 0)) return null;
    for (const df of dockFeet) if (overlap(f, df, 3)) return null;
    // Raised bridges are wider than the deck and people look out from them: keep walls back.
    for (const a of arches) {
      const b = footprint(a.model, a.x, a.z, a.yaw);
      if (overlap(f, b, 1.1) || inFootprint(b, x, z, 3) || inFootprint(f, a.x, a.z, 3)) return null;
      // The sampling above can step over the ramp's own corners.
      for (const i of [-1, 1]) for (const j of [-1, 1]) if (inFootprint(f, b.x + i * b.hx * b.cos + j * b.hz * b.sin, b.z - i * b.hx * b.sin + j * b.hz * b.cos, 1.05)) return null;
    }
    return f;
  };
  /** Seat a house so its receiver is `g` metres from the run, `outward` pointing from run to house. */
  const seat = (model: string, run: Run, along: number, outward: Pt, g: number): boolean => {
    const d = unit(run.from, run.to);
    const yaw = facing(model, outward);
    const off = doorOf({ name: model, x: 0, z: 0, yaw });
    const base: Pt = [run.from[0] + d[0] * along, run.from[1] + d[1] * along];
    const door: Pt = [base[0] + outward[0] * g, base[1] + outward[1] * g];
    const f = fits(model, door[0] - off[0], door[1] - off[1], yaw, run, g === 0);
    if (!f) return false;
    // The connector must land on flat deck, clear of any raised ramp.
    if (g && archAt.some((a) => a.run === run && Math.abs(along - a.c) < a.half + 1.4)) return false;
    placed.push({ model, k: next++, x: r4(door[0] - off[0]), z: r4(door[1] - off[1]), yaw, f, outward, door, along, run });
    if (g === DIRECT) {
      const m = HALF_W + GANG / 2;
      gangways.push({ x: r4(base[0] + outward[0] * m), z: r4(base[1] + outward[1] * m), yaw: yawOf(outward) });
    } else if (g) tile([base[0] + outward[0] * HALF_W, base[1] + outward[1] * HALF_W], door);
    return true;
  };

  for (const run of spec.runs) {
    if (!run.cap) continue;
    const d = unit(run.from, run.to);
    // The landmark's receiver meets the trunk end head-on.
    if (!seat(run.cap, run, lenOf(run), d, 0)) {
      note(`cap ${run.cap} does not fit`);
      failed = true;
    }
  }

  // Fill both sides of every trunk in turn, one plot at a time: a waiting landmark first,
  // else a weighted draw that avoids repeating the neighbour.
  const total = HOMES.reduce((n, h) => n + h[1], 0);
  const draw = (not: string) => {
    for (;;) {
      let r = rnd() * total;
      const m = HOMES.find((h) => (r -= h[1]) < 0)![0];
      if (m !== not) return m;
    }
  };
  const sides = spec.runs.flatMap((run) => run.sides.map((s) => ({ run, s, cursor: 1.5 + rnd() * 2, last: '', n: 0 })));
  for (let live = true; live; ) {
    live = false;
    for (const sd of sides) {
      const d = unit(sd.run.from, sd.run.to);
      const p: Pt = [-d[1] * sd.s, d[0] * sd.s];
      const L = lenOf(sd.run);
      for (let hit = false; sd.cursor < L - 3 && !hit; sd.cursor += hit ? 0 : 0.8) {
        const tries = [...new Set([...(sd.n > 0 ? special : []), draw(sd.last), draw(sd.last), draw(sd.last), 'house_b', 'house_f', 'house_h'])];
        for (const model of tries) {
          const yaw = facing(model, p);
          const e = extent(footprint(model, 0, 0, yaw), d);
          const along = sd.cursor + e + dot(doorOf({ name: model, x: 0, z: 0, yaw }), d);
          if (along > L - 1.4 || sd.cursor + 2 * e > L + 6) continue;
          const back = rnd() < 0.18 ? STUBBED : DIRECT;
          if (!seat(model, sd.run, along, p, back) && !(back !== DIRECT && seat(model, sd.run, along, p, DIRECT))) continue;
          if (special.includes(model)) special.splice(special.indexOf(model), 1);
          sd.cursor += 2 * e + KEEP + 0.1 + rnd() * 1.3;
          sd.last = model;
          sd.n++;
          hit = live = true;
          break;
        }
      }
    }
  }
  if (special.length) {
    note(`no room for ${special.join(' ')}`);
    failed = true;
  }

  // 3. Railings: half a piece at a time, wherever neither edge meets another deck.
  const decks = [
    ...flats.map((f) => footprint('bridge', f.x, f.z, f.yaw)),
    ...gangways.map((g) => footprint('gangway', g.x, g.z, g.yaw)),
    ...dockFeet,
  ];
  const solid = [...decks, ...arches.map((a) => footprint(a.model, a.x, a.z, a.yaw))];
  const rails: Piece[] = [];
  const railed = new Set<string>();
  flats.forEach((f, i) => {
    const y = (f.yaw * Math.PI) / 180;
    const [sin, cos] = [Math.sin(y), Math.cos(y)];
    const at = (u: number, w: number): Pt => [f.x + u * cos + w * sin, f.z - u * sin + w * cos];
    for (const side of [-1, 1]) for (const half of [-1, 1]) {
      const c = (half * SPAN * f.s) / 4;
      const open = [-1.1, 0, 1.1].some((w) => solid.some((o, j) => j !== i && inFootprint(o, ...at(side * (HALF_W + 0.35), c + w))));
      if (open) continue;
      const [x, z] = at(side * (HALF_W - 0.07), c);
      rails.push({ x: r4(x), z: r4(z), yaw: f.yaw });
      railed.add(`${i}|${side}|${half}`);
    }
  });

  // 4. Power: poles stand outside the railing on one side of each trunk, wires run pole to
  // pole, and every roof takes a drop from the nearest one.
  const poles: Piece[] = [];
  const lines: Out['lines'] = [];
  const drops: Out['drops'] = [];
  for (const run of spec.runs.filter((r) => r.sides.length)) {
    let last: { t: number; x: number; z: number } | null = null;
    const pieces = trunkPieces.filter((q) => q.run === run).sort((a, b) => a.t - b.t);
    pieces.forEach((q, k) => {
      const isLast = k === pieces.length - 1;
      // Reach across a flyover rather than leave the far bank dark.
      const gap = pieces[k + 1] ? pieces[k + 1].t - q.t : 0;
      if (last && q.t - last.t < POLE_STEP - SPAN / 2 && !isLast && gap < 2 * SPAN) return;
      const i = flats.indexOf(q.piece);
      const half = [-1, 1].find((h) => railed.has(`${i}|1|${h}`));
      if (half === undefined && !isLast && gap < 2 * SPAN) return;
      const y = (q.piece.yaw * Math.PI) / 180;
      const u = HALF_W + 0.25;
      const w = (half ?? 1) * 1.6;
      const x = r4(q.piece.x + u * Math.cos(y) + w * Math.sin(y));
      const z = r4(q.piece.z - u * Math.sin(y) + w * Math.cos(y));
      if (gangways.some((g) => inFootprint(footprint('gangway', g.x, g.z, g.yaw), x, z, 0.2))) return;
      poles.push({ x, z, yaw: q.piece.yaw + 180 });
      if (last) lines.push({ a: [last.x, 6.55, last.z], b: [x, 6.55, z] });
      last = { t: q.t, x, z };
    });
  }
  for (const h of placed) {
    const near = poles.map((p) => ({ p, d: Math.hypot(p.x - h.door[0], p.z - h.door[1]) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 26) drops.push({ a: [near.p.x, 6.0, near.p.z], b: [r4(h.door[0] + h.outward[0] * 2), 2.75, r4(h.door[1] + h.outward[1] * 2)] });
  }

  // 5. Residents' boats, tied up along the water side of some of the houses.
  const moored: Piece[] = [];
  for (const h of placed) {
    if (rnd() > 0.42 || h.model === 'pondok') continue;
    const e = extent(h.f, h.outward);
    const c: Pt = [h.x + h.outward[0] * (e + 0.9), h.z + h.outward[1] * (e + 0.9)];
    const d: Pt = [h.outward[1], -h.outward[0]];
    const yaw = yawOf(d) + (rnd() < 0.5 ? 180 : 0);
    const f: Footprint = { x: c[0], z: c[1], cos: Math.cos((yaw * Math.PI) / 180), sin: Math.sin((yaw * Math.PI) / 180), hx: 0.9, hz: 4.2 };
    if (placed.some((o) => o !== h && overlap(f, o.f, 0.6)) || spec.lanes.some((l) => hitsRect(f, l, 0.8))) continue;
    if (solid.some((o) => overlap(f, o, 2)) || docks.some((k) => Math.hypot(k.x - c[0], k.z - c[1]) < 22)) continue;
    if (moored.some((m) => Math.hypot(m.x - c[0], m.z - c[1]) < 10)) continue;
    moored.push({ x: r4(c[0]), z: r4(c[1]), yaw: ((yaw + 180) % 360) - 180 });
  }

  note(`${placed.length} buildings, ${flats.length} walkway pieces, ${gangways.length} gangways, ${arches.map((a) => a.model).join(' ')}, ${rails.length} rails, ${poles.length} poles, ${lines.length}+${drops.length} wires, ${moored.length} moored boats`);
  out.push({ v: spec.v, docks, houses: placed.map(({ model, k, x, z, yaw }) => ({ model, k, x, z, yaw })), flats, gangways, arches, rails, poles, lines, drops, moored });
}

// ---------------------------------------------------------------------------
// Prototype manifest: the new world, run through the game's own walk derivation.
const proto: VillageManifest = JSON.parse(JSON.stringify(VILLAGE_MANIFEST));
proto.buildings = [];
proto.instances = [];
proto.moored = [];
for (const o of out) for (const dk of o.docks) proto.docks[dk.index] = { name: dk.name, berth: [0, BERTH_Z], village: o.v, x: dk.x, z: dk.z, yaw: dk.yaw };
for (const d of proto.docks) proto.instances.push({ model: 'tambing', x: d.x, z: d.z, yaw: d.yaw });
for (const o of out) {
  for (const h of o.houses) {
    proto.buildings.push({ name: h.model, x: h.x, z: h.z, yaw: h.yaw, path: [[h.x, h.z]], village: o.v });
    proto.instances.push({ model: h.model, x: h.x, z: h.z, yaw: h.yaw });
  }
  for (const f of o.flats) proto.instances.push({ model: 'bridge', x: f.x, z: f.z, yaw: f.yaw });
  for (const g of o.gangways) proto.instances.push({ model: 'gangway', ...g });
  for (const a of o.arches) proto.instances.push(a);
  proto.moored.push(...o.moored);
}
const lay = villageLayouts(proto);
const unreached = proto.buildings.filter((b) => !proto.docks.some((d, i) => d.village === b.village && lay[i].buildings.some((q) => q.centre[0] === b.x && q.centre[1] === b.z)));
console.error(`buildings reached by no Tambing: ${unreached.length}`, unreached.map((b) => `${b.name}@v${b.village}`).join(' '));
if (unreached.length) failed = true;

const here = (f: string) => new URL(f, import.meta.url);
writeFileSync(here('village_layout.json'), JSON.stringify({ villages: out }, null, 1));
if (process.env.PROTO) writeFileSync(process.env.PROTO, JSON.stringify(proto));
console.error(failed ? 'FAILED (layout still written for inspection)' : 'ok');
