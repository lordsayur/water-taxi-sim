// Lays out the villages the way Kampong Ayer is built: long straight walkways with
// houses packed along both sides, each reached by its own gangway, boat lanes cutting
// across, a timber footbridge humped over every lane and a concrete flyover over the wide
// ones. Then the things that make it a place: railings wherever nothing joins, power poles
// with their wires, a drop line to every roof, residents' boats tied up behind.
// Deterministic (seeded). Each village is laid out square to itself, about its own (0, 0), and then turned and put
// where it is in life (`at`, `turn`): the positions are those of OpenStreetMap, in the axes of tools/trace_river.py.
//
//   node --import tsx tools/design_villages.ts
//
// Writes tools/village_layout.json (read by tools/build_villages.py, which builds the
// organism .blend files) and prints a feasibility report. Geometry comes from shared/
// (footprint, doorOf, villageLayouts), so the layout and the game cannot drift apart.
import { writeFileSync } from 'node:fs';
import { BERTH_Z } from '../shared/docks';
import { BILLBOARDS, ISLANDS, RIPAS } from '../shared/islands';
import { SERVICES } from '../shared/harbour';
import { shoreAt } from '../shared/shore';
import { RAISED, VILLAGE_MANIFEST, doorOf, footprint, inFootprint, villageLayouts, type Footprint, type VillageManifest } from '../shared/villageManifest';

type Pt = [number, number];
interface Rect { x0: number; x1: number; z0: number; z1: number }
interface Run { from: Pt; to: Pt; sides: (1 | -1)[]; cap?: string }
interface Lane extends Rect { wide?: boolean }
interface Spec {
  v: number; seed: number;
  /** Where its (0, 0) is in the world, and how far it is turned there, degrees: x runs along (cos, -sin), z along (sin, cos). */
  at: Pt; turn: number;
  special: string[]; runs: Run[]; lanes: Lane[];
  /** The Tambings: the end of a walkway, and which way they look from it. */
  docks: { at: Pt; yaw: number; name: string }[];
  /** What it builds, when not a bit of everything. */
  homes?: [string, number][];
}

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

// The receiver is the centre of the trunk's first piece, so the trunk starts half a piece
// back toward the Tambing (flush with its footprint).
const LANDING = REACH; // Tambing centre to the trunk's start
const S = 56; // trunk spacing where a lane runs between two trunks (deep houses fit each side)
const wideAt = (x: number): Lane => ({ x0: x - WIDE / 2, x1: x + WIDE / 2, z0: -45, z1: 45, wide: true });
const laneAt = (x: number): Lane => ({ x0: x - LANE / 2, x1: x + LANE / 2, z0: -45, z1: 45 });
/** A strand along the bank: one trunk, x from 0 to `len`, with channels and lanes cut through it. */
const strand = (len: number, wide: number[], narrow: number[], cap?: string): Pick<Spec, 'runs' | 'lanes'> =>
  ({ runs: [{ from: [0, 0], to: [len, 0], sides: [1, -1], cap }], lanes: [...wide.map(wideAt), ...narrow.map(laneAt)] });
/** Two trunks with a canal between, the second `S` metres to -z and running back from x = `b` to `a`; flyovers join them at each of `over`. */
const canal = (len: number, a: number, b: number, over: number[], narrow: number, caps: string[]): Pick<Spec, 'runs' | 'lanes'> => ({
  runs: [
    { from: [0, 0], to: [len, 0], sides: [1, -1], cap: caps[0] },
    { from: [b, -S], to: [a, -S], sides: [1, -1], cap: caps[1] },
    ...over.map((x): Run => ({ from: [x, 0], to: [x, -S], sides: [] })),
  ],
  lanes: [{ x0: -40, x1: len + 40, z0: -S / 2 - WIDE / 2, z1: -S / 2 + WIDE / 2, wide: true }, { x0: narrow - LANE / 2, x1: narrow + LANE / 2, z0: -S - 45, z1: 45 }],
});
/** The government's resettlement villages: row upon row of the same few houses. */
const ROWS: [string, number][] = [['house_b', 5], ['house_f', 4], ['house_h', 1]];

// One entry per village: the archetype is the whole design. Tweak here, re-run.
const SPECS: Spec[] = [
  { v: 0, seed: 11, at: [-165, -10], turn: 90, special: ['kedai', 'restaurant', 'masjid'], ...strand(150, [62], [115], 'tower'), docks: [{ at: [0, 0], yaw: -90, name: 'Kg Lurong Sikuna' }] },
  { v: 1, seed: 5, at: [-49, -35], turn: 90, special: ['school', 'kedai', 'restaurant'], ...canal(128, -2, 130, [18, 64, 110], 42, ['pondok', 'billboard']),
    docks: [{ at: [0, 0], yaw: -90, name: 'Kg Peramu' }, { at: [130, -S], yaw: 90, name: 'Kg Pekilong Muara' }] },
  { v: 2, seed: 3, at: [-150, -208], turn: 22, special: ['restaurant', 'kedai'], ...strand(165, [60], [115]), docks: [{ at: [0, 0], yaw: -90, name: 'Kg Saba' }, { at: [165, 0], yaw: 90, name: 'Kg Saba Darat' }] },
  { v: 3, seed: 9, at: [15, 110], turn: 90, special: ['kedai', 'bomba'], ...strand(85, [], [58]), docks: [{ at: [0, 0], yaw: -90, name: 'Kg Sungai Kebun' }] },
  { v: 4, seed: 21, at: [50, -212], turn: 18, special: ['kedai'], ...strand(90, [], [38]), docks: [{ at: [0, 0], yaw: -90, name: 'Kg Ujong Kelinik' }, { at: [66, -24], yaw: 180, name: 'Kg Sungai Siamas' }] },
  { v: 5, seed: 34, at: [190, -224], turn: 0, special: ['school', 'kedai', 'restaurant'], ...strand(160, [40], [132]), docks: [{ at: [95, -26], yaw: 180, name: "Kg Setia 'A'" }] },
  { v: 6, seed: 40, at: [412, -226], turn: 0, special: ['kedai'], ...strand(108, [], [72], 'pondok'), docks: [{ at: [36, -26], yaw: 180, name: 'Kg Tarap Bau' }] },
  { v: 7, seed: 47, at: [550, -252], turn: 48, special: ['masjid', 'kedai', 'bomba'], ...strand(195, [50], [150], 'pondok'), docks: [{ at: [122, -26], yaw: 180, name: "Kg Setia 'B'" }] },
  { v: 8, seed: 53, at: [795, -510], turn: 33, special: ['masjid', 'school', 'kedai'], ...canal(230, 0, 170, [30, 100, 150], 65, ['tower', 'pondok']), homes: ROWS,
    docks: [{ at: [0, 0], yaw: -90, name: "Kg Bolkiah 'A'" }, { at: [170, -S], yaw: 90, name: "Kg Bolkiah 'A' Ulu" }] },
  { v: 9, seed: 59, at: [790, -672], turn: 20, special: ['kedai', 'restaurant'], ...strand(195, [60], [125], 'pondok'), homes: ROWS, docks: [{ at: [0, 0], yaw: -90, name: "Kg Bolkiah 'B'" }] },
  { v: 10, seed: 61, at: [592, -712], turn: 0, special: ['kedai'], ...strand(62, [], []), homes: ROWS, docks: [{ at: [30, 26], yaw: 0, name: "Kg Bolkiah 'B' Hilir" }] },
  { v: 11, seed: 67, at: [115, 371], turn: -47, special: ['masjid', 'school', 'kedai', 'restaurant'], ...canal(130, 0, 132, [18, 66, 112], 42, ['pondok', 'billboard']),
    docks: [{ at: [0, 0], yaw: -90, name: 'Kg Burong Pingai' }, { at: [132, -S], yaw: 90, name: 'Kg Burong Pingai Ulu' }] },
  { v: 12, seed: 71, at: [62, 312], turn: 127, special: ['kedai', 'restaurant'], ...strand(145, [50], [100]), docks: [{ at: [0, 0], yaw: -90, name: 'Kg Lurong Dalam' }, { at: [145, 0], yaw: 90, name: 'Kg Sungai Pandan' }] },
  { v: 13, seed: 73, at: [-90, 222], turn: 111, special: ['bomba', 'kedai'], ...strand(146, [], [52]), docks: [{ at: [146, 0], yaw: 90, name: 'Kg Pandai Besi' }] },
  { v: 14, seed: 79, at: [95, 530], turn: 138, special: ['masjid', 'kedai', 'restaurant'], ...strand(185, [50], [140], 'pondok'), docks: [{ at: [0, 0], yaw: -90, name: 'Kg Tamoi Ujong' }, { at: [98, 26], yaw: 0, name: 'Kg Tamoi Tengah' }] },
  { v: 15, seed: 83, at: [-85, 378], turn: 144, special: ['kedai', 'school'], ...canal(150, 8, 128, [26, 100], 64, []), docks: [{ at: [44, 26], yaw: 0, name: 'Kg Pg Tajuddin Hitam' }, { at: [122, 26], yaw: 0, name: 'Kg Pg Bendahara Lama' }] },
  { v: 16, seed: 89, at: [-58, 38], turn: 180, special: ['kedai'], ...strand(72, [], []), docks: [{ at: [34, -26], yaw: 180, name: 'Kg Pekan Lama' }] },
];
// A Tambing beside a trunk, not at its end, has a short pier of its own.
for (const { docks, runs } of SPECS) for (const { at: [x, z] } of docks) if (Math.abs(z) < 30 && z) runs.push({ from: [x, 0], to: [x, z], sides: [] });
// The workshop of Kg Sungai Kebun has a walkway out to it.
SPECS[3].runs.push({ from: [35, 0], to: [35, -28], sides: [] });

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
let newDocks = 0;
/** Everything built so far, where it is in the world: no village builds into another. */
const built: Footprint[] = [];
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

  const [sin, cos] = [Math.sin((spec.turn * Math.PI) / 180), Math.cos((spec.turn * Math.PI) / 180)];
  const world = ([x, z]: Pt): Pt => [r4(spec.at[0] + x * cos + z * sin), r4(spec.at[1] - x * sin + z * cos)];
  const turned = <T extends Piece>(p: T): T => { const [x, z] = world([p.x, p.z]); return { ...p, x, z, yaw: ((((p.yaw + spec.turn + 180) % 360) + 360) % 360) - 180 }; };
  /** Whether what stands there would be in the world's way: the bank, the bridge, an islet, a pontoon, the next village. */
  const amiss = (f: Footprint): string | null => {
    const [x0, z0] = world([f.x, f.z]);
    const w: Footprint = { ...f, x: x0, z: z0, cos: f.cos * cos - f.sin * sin, sin: f.sin * cos + f.cos * sin };
    for (const [x, z] of samples(w)) {
      if (shoreAt(x, z) < 1.5) return 'the bank';
      if (Math.abs(x - RIPAS.x) < 13 && Math.abs(z - RIPAS.pylonZ) < RIPAS.half) return 'the bridge';
      if (ISLANDS.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + 14)) return 'an islet';
      if (BILLBOARDS.some((i) => Math.hypot(i.x - x, i.z - z) < 24)) return 'a billboard';
      if (SERVICES.some((s) => (s.house ? Math.abs(x - s.x) < 9 || (x - s.x) * s.house.face > 0 && (x - s.x) * s.house.face < 34 : Math.abs(x - s.x) < 16) && Math.abs(z - s.z) < 13)) return 'a service';
    }
    return built.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < 60 && overlap(w, o, 7)) ? 'another village' : null;
  };

  const docks = spec.docks.map(({ at, yaw, name }) => {
    const a = (yaw * Math.PI) / 180;
    return { index: newDocks++, name, berth: [0, BERTH_Z], yaw, x: r4(at[0] - Math.sin(a) * LANDING), z: r4(at[1] - Math.cos(a) * LANDING) };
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
    if (amiss(f)) return null;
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
  const homes = spec.homes ?? HOMES;
  const total = homes.reduce((n, h) => n + h[1], 0);
  const draw = (not: string) => {
    for (;;) {
      let r = rnd() * total;
      const m = homes.find((h) => (r -= h[1]) < 0)![0];
      if (m !== not || spec.homes) return m;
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
    if (amiss(f)) continue;
    if (moored.some((m) => Math.hypot(m.x - c[0], m.z - c[1]) < 10)) continue;
    moored.push({ x: r4(c[0]), z: r4(c[1]), yaw: ((yaw + 180) % 360) - 180 });
  }

  note(`${placed.length} buildings, ${flats.length} walkway pieces, ${gangways.length} gangways, ${arches.map((a) => a.model).join(' ')}, ${rails.length} rails, ${poles.length} poles, ${lines.length}+${drops.length} wires, ${moored.length} moored boats`);
  for (const f of [...solid, ...dockFeet]) {
    const why = amiss(f);
    if (!why || why === 'a service') continue; // the workshops stand at the end of a walkway
    note(`a walkway at ${world([f.x, f.z]).map(Math.round)} runs into ${why}`);
    failed = true;
  }
  // Room to come in to every Tambing.
  for (const d of docks) for (let t = 8; t < 32; t += 4) {
    const a = (d.yaw * Math.PI) / 180;
    const [x, z] = world([d.x + Math.sin(a) * t, d.z + Math.cos(a) * t]);
    if (shoreAt(x, z) > 5 && !built.some((o) => inFootprint(o, x, z, 4)) && !placed.some((o) => inFootprint(o.f, d.x + Math.sin(a) * t, d.z + Math.cos(a) * t, 3))) continue;
    note(`no room to land at ${d.name}, ${t} m out`);
    failed = true;
    break;
  }
  const inWorld = (f: Footprint): Footprint => { const [x, z] = world([f.x, f.z]); return { ...f, x, z, cos: f.cos * cos - f.sin * sin, sin: f.sin * cos + f.cos * sin }; };
  built.push(...[...solid, ...dockFeet, ...placed.map((h) => h.f)].map(inWorld));
  const wire = <T extends { a: number[]; b: number[] }>(w: T) => { const [a, b] = [w.a, w.b].map(([x, y, z]) => { const [u, v] = world([x, z]); return [u, y, v]; }); return { a, b }; };
  out.push({
    v: spec.v, docks: docks.map(turned), houses: placed.map(({ model, k, x, z, yaw }) => turned({ model, k, x, z, yaw })),
    flats: flats.map(turned), gangways: gangways.map(turned), arches: arches.map(turned), rails: rails.map(turned), poles: poles.map(turned),
    lines: lines.map(wire), drops: drops.map(wire), moored: moored.map(turned),
  });
}

// ---------------------------------------------------------------------------
// Prototype manifest: the new world, run through the game's own walk derivation.
const proto: VillageManifest = JSON.parse(JSON.stringify(VILLAGE_MANIFEST));
proto.buildings = [];
proto.instances = [];
proto.docks = [];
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
