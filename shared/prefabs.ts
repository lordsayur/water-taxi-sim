import manifestJson from '../client/models.manifest.json';

// Prefabs: the placement contract for every custom GLB, in the Unity sense of a
// prefab. One measured manifest (client/models.manifest.json) is the source of
// truth, and every consumer — the game, the Storybook stories and the
// multiplayer server — reads size, waterline and relative height from here, so
// they can never drift. Each entry is "what the model is"; its clone is "where
// you put it".
//
// This module is pure: no three.js. The renderer-side placement (cloning and
// parenting meshes) lives in client/prefabs.ts, which re-exports everything
// here so existing callers keep one import.

export interface ModelMeasure {
  /** Lowest point, in model units on +Y. */
  foot: number;
  /** Highest point, in model units on +Y. */
  top: number;
  /** Height of the walkable floor, or null when the model has none. */
  deck: number | null;
  min: [number, number, number];
  max: [number, number, number];
  /** Ground footprints of the stilts, in model units (see tools/measure_models.py). */
  pillars: { x: number; z: number; r: number }[];
  /** The external stair's simple inclined rectangle, or null (see the tool). */
  stair: StairMeasure | null;
}

/** A model's stair as one inclined rectangle, in model units. */
export interface StairMeasure {
  /** Heading the run climbs, degrees. */
  yaw: number;
  /** Low (waterline) end, [x, z]. */
  lo: [number, number];
  /** High (deck) end, [x, z]. */
  hi: [number, number];
  /** Model height at each end. */
  loY: number;
  hiY: number;
  width: number;
}

export const MANIFEST = manifestJson as unknown as Record<string, ModelMeasure>;

/** A static collision circle in world space: a pillar the boat bounces off. */
export interface Collider {
  x: number;
  z: number;
  r: number;
}

/** A static collision segment in world space: the boat must stay one hull
 * radius off it. A stair's plan footprint is one such segment. */
export interface Wall {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  r: number;
}

/**
 * A composite prefab part: a source GLB and how it sits in the unit, in the
 * unit's own model space. Every part's GLB origin is its bottom-centre, so
 * `offset` places that point and `rot`/`scale` are applied about it.
 */
export interface CompositePart {
  name: string;
  offset: [number, number, number];
  /** Euler rotation [x, y, z] in degrees, about the part's own origin. */
  rot?: [number, number, number];
  /** Non-uniform scale, applied before rotation. */
  scale?: [number, number, number];
  /**
   * Whether the part contributes colliders (default true). A deck slab or rail
   * is overhead/on top, so its own legs must not block the boat: set false.
   */
  collide?: boolean;
}

const DEG = Math.PI / 180;
const SLAB = 0.3; // pier_ramp thickness, model units
const PILLAR_H = 9.75; // pier_pillar height, model units
const BASE = 9.75; // base slab bottom: the pillar top / normal bridge deck

/** Rotation about +x by `deg`, as a 3x3 row-major matrix. */
function rotX(deg: number): number[][] {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [
    [1, 0, 0],
    [0, c, -s],
    [0, s, c],
  ];
}
const matApply = (m: number[][], v: [number, number, number]): [number, number, number] => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];
const vecAdd = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];

/** A railed slab span: the ramp plus rails and shields down both edges. `zc` is
 * the span centre, `slabBottom` its underside, `r` the incline (0 = level). */
function railedSpan(parts: CompositePart[], zc: number, slabBottom: number, r: number): void {
  const R = rotX(r);
  const origin: [number, number, number] = [0, slabBottom, zc];
  const put = (name: string, local: [number, number, number]) =>
    parts.push({ name, offset: vecAdd(origin, matApply(R, local)), rot: [r, 0, 0], collide: false });
  put('pier_ramp', [0, 0, 0]);
  for (const sx of [-1, 1]) {
    put('pier_rail', [sx * 1.3, SLAB, 0]);
    put('pier_shield', [sx * 1.4, SLAB, -1.5]);
    put('pier_shield', [sx * 1.4, SLAB, 1.5]);
  }
}

/** A pair of support pillars under a span, scaled so they reach its underside.
 * On a slope, each pillar's height follows the slab at its own z, so neither
 * pokes through the inclined deck. */
function spanPillars(parts: CompositePart[], zc: number, slabBottom: number, slope = 0): void {
  const R = rotX(slope);
  for (const dz of [-1.5, 1.5]) {
    const off = matApply(R, [0, 0, dz]);
    const h = slabBottom + off[1];
    parts.push({
      name: dz < 0 ? 'pier_pillar_a' : 'pier_pillar_b',
      offset: [0, 0, zc + off[2]],
      scale: [1, h / PILLAR_H, 1],
    });
  }
}

/**
 * The flyover bridge: a road that rises over its own span. Left to right it is
 * one level span, two 30-degree ramps up, two level spans at the top, two ramps
 * down, and one level span — every span railed, with shields. The base spans and
 * the ramps stand on pillar pairs; the raised top spans are supported only at
 * both ends, so the boat passes under the middle of the overpass.
 */
function flyoverParts(): CompositePart[] {
  const SPAN = 6;
  const ANGLE = 30;
  const RUN = SPAN * Math.cos(ANGLE * DEG); // horizontal run of a ramp
  const RISE = SPAN * Math.sin(ANGLE * DEG); // height a ramp climbs
  const parts: CompositePart[] = [];
  let z = 0;

  // A level span. `support` puts a pillar pair under it (base spans only); the
  // raised spans are left clear and supported at their ends instead.
  const level = (slabBottom: number, support: boolean) => {
    railedSpan(parts, z + SPAN / 2, slabBottom, 0);
    if (support) spanPillars(parts, z + SPAN / 2, slabBottom);
    z += SPAN;
  };
  // A ramp, climbing (dir -1) or descending (dir +1). Its pillar pair follows
  // the incline, so the ramp is still supported.
  const ramp = (from: number, dir: -1 | 1) => {
    const slabBottom = from + (dir === -1 ? RISE / 2 : -RISE / 2);
    railedSpan(parts, z + RUN / 2, slabBottom, dir * ANGLE);
    spanPillars(parts, z + RUN / 2, slabBottom, dir * ANGLE);
    z += RUN;
  };
  // A single pillar reaching a level span's underside, for an elevated end.
  const endPillar = (zc: number, slabBottom: number) =>
    parts.push({ name: 'pier_pillar_a', offset: [0, 0, zc], scale: [1, slabBottom / PILLAR_H, 1] });

  level(BASE, true); // 1. one level span (pillars)
  ramp(BASE, -1); // 2. two ramps up (pillars follow the incline)
  ramp(BASE + RISE, -1);
  const topStart = z;
  level(BASE + 2 * RISE, false); // 3. two level spans at the top
  level(BASE + 2 * RISE, false);
  const topEnd = z;
  // The raised road is held up only at both ends, so the boat passes under it.
  endPillar(topStart + 0.4, BASE + 2 * RISE);
  endPillar(topEnd - 0.4, BASE + 2 * RISE);
  ramp(BASE + 2 * RISE, 1); // 4. two ramps down (pillars follow the incline)
  ramp(BASE + RISE, 1);
  level(BASE, true); // 5. one level span (pillars)

  // Centre the whole run on z = 0.
  const cz = z / 2;
  for (const p of parts) p.offset[2] -= cz;
  return parts;
}

/**
 * Composite prefabs, in the Unity sense: one placement assembled from several
 * GLBs at fixed offsets. The `bridge` is the pier kit's Ramp on two Pillars
 * (Pier_1 in the source pack) — a single 6 m walkway span on its stilts.
 */
export const COMPOSITES: Record<string, CompositePart[]> = {
  bridge: [
    { name: 'pier_pillar_a', offset: [0, 0, -1.5] },
    { name: 'pier_pillar_b', offset: [0, 0, 1.5] },
    { name: 'pier_ramp', offset: [0, 9.75, 0] },
  ],
  flyover_bridge: flyoverParts(),
};

/**
 * A composite's walkable base level in model units, when it is not the highest
 * point. The flyover rises, so levelling its top to DECK_Y would sink its base:
 * its base level is the level slab's underside plus the slab.
 */
const COMPOSITE_DECK: Record<string, number> = {
  flyover_bridge: BASE + SLAB,
};

export function isComposite(name: string): boolean {
  return name in COMPOSITES;
}

/** The 8 corners of a model-space AABB, for transforming by a part's transform. */
function boxCorners(min: [number, number, number], max: [number, number, number]): [number, number, number][] {
  const xs = [min[0], max[0]];
  const ys = [min[1], max[1]];
  const zs = [min[2], max[2]];
  const out: [number, number, number][] = [];
  for (const x of xs) for (const y of ys) for (const z of zs) out.push([x, y, z]);
  return out;
}

// Measured bounds of a composite: the union of its parts' measured bounds under
// each part's scale/rotation/offset. Its deck is the level given by
// COMPOSITE_DECK (the flyover's base), else the highest part top.
const compositeCache = new Map<string, ModelMeasure>();
function compositeMeasure(name: string): ModelMeasure {
  const cached = compositeCache.get(name);
  if (cached) return cached;
  let foot = Infinity;
  let top = -Infinity;
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  const pillars: ModelMeasure['pillars'] = [];
  for (const part of COMPOSITES[name]) {
    const m = MANIFEST[part.name];
    if (!m) continue;
    const [ox, oy, oz] = part.offset;
    const sc = part.scale ?? [1, 1, 1];
    const R = rotX(part.rot?.[0] ?? 0);
    for (const c of boxCorners(m.min, m.max)) {
      const s: [number, number, number] = [c[0] * sc[0], c[1] * sc[1], c[2] * sc[2]];
      const p = matApply(R, s);
      const x = ox + p[0];
      const y = oy + p[1];
      const z = oz + p[2];
      foot = Math.min(foot, y);
      top = Math.max(top, y);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    if (part.collide === false) continue;
    for (const pl of m.pillars ?? []) {
      const s: [number, number, number] = [pl.x * sc[0], 0, pl.z * sc[2]];
      const p = matApply(R, s);
      pillars.push({ x: ox + p[0], z: oz + p[2], r: pl.r * sc[0] });
    }
  }
  const measure: ModelMeasure = {
    foot: Number.isFinite(foot) ? foot : 0,
    top: Number.isFinite(top) ? top : 0,
    deck: COMPOSITE_DECK[name] ?? (Number.isFinite(top) ? top : null),
    min: [Number.isFinite(minX) ? minX : 0, Number.isFinite(foot) ? foot : 0, Number.isFinite(minZ) ? minZ : 0],
    max: [Number.isFinite(maxX) ? maxX : 0, Number.isFinite(top) ? top : 0, Number.isFinite(maxZ) ? maxZ : 0],
    pillars,
    stair: null,
  };
  compositeCache.set(name, measure);
  return measure;
}

/**
 * The scale buildings, docks and props are authored at. Sized so the boat (8 m,
 * 1.5 m beam) reads small beside a house and can steer through the stilt gaps:
 * the narrowest house gap is ~2.4 m and a bridge span ~1.7 m, both clear of the
 * hull, so the boat slips between stilts but still bumps a pillar.
 */
export const PREFAB_SCALE = 0.85;

/** Height above the water that every walkable floor is levelled to. High enough
 * that the boat and its standing driver pass under a bridge deck. */
export const DECK_Y = 2.5;

/** Characters are authored taller than life, so they are scaled to this. */
const PERSON_HEIGHT = 1.75;
const PEOPLE = new Set(['awang_bro', 'awang_mamat']);

/** Whether `name` is a character: scaled to life size and stood on its foot. */
function isPerson(name: string): boolean {
  return PEOPLE.has(name);
}

/** Measured bounds of a prefab, including composites; a zero fallback if unknown. */
export function measure(name: string): ModelMeasure {
  if (isComposite(name)) return compositeMeasure(name);
  return MANIFEST[name] ?? { foot: 0, top: 0, deck: null, min: [0, 0, 0], max: [0, 0, 0], pillars: [], stair: null };
}

/** Map a point from a model's own space to world, matching placePrefab. */
function modelToWorld(
  x: number,
  z: number,
  cx: number,
  cz: number,
  scale: number,
  cos: number,
  sin: number,
  wx: number,
  wz: number,
): [number, number] {
  const lx = (x - cx) * scale;
  const lz = (z - cz) * scale;
  return [wx + lx * cos + lz * sin, wz - lx * sin + lz * cos];
}

/**
 * World-space pillar colliders for a placed prefab: each measured pillar, scaled
 * and turned by the instance's yaw, offset from the instance's centre. The boat
 * collides with these only, so it slips between stilts but bumps a pillar.
 */
export function pillarColliders(
  name: string,
  x: number,
  z: number,
  yawDeg: number,
  scale = scaleFor(name),
): Collider[] {
  const m = measure(name);
  const yaw = (yawDeg * Math.PI) / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // placePrefab recentres the model on its bounds, so pillars shift by the same
  // centre before the yaw and scale.
  const cx = (m.min[0] + m.max[0]) / 2;
  const cz = (m.min[2] + m.max[2]) / 2;
  return (m.pillars ?? []).map((p) => {
    const [wx, wz] = modelToWorld(p.x, p.z, cx, cz, scale, cos, sin, x, z);
    return { x: wx, z: wz, r: p.r * scale };
  });
}

/**
 * World-space stair collider for a placed prefab: the stair's above-water plan
 * footprint as one inclined-rectangle wall the boat noses up to. The measured
 * run starts below the waterline, so its low end is clipped back to where the
 * run crosses y = 0. Null when the model has no measured stair.
 */
export function stairWall(
  name: string,
  x: number,
  z: number,
  yawDeg: number,
  deckHeight = DECK_Y,
  scale = scaleFor(name),
): Wall | null {
  const m = measure(name);
  if (!m.stair) return null;
  const yaw = (yawDeg * Math.PI) / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const cx = (m.min[0] + m.max[0]) / 2;
  const cz = (m.min[2] + m.max[2]) / 2;
  const [x1, z1] = modelToWorld(m.stair.lo[0], m.stair.lo[1], cx, cz, scale, cos, sin, x, z);
  const [x2, z2] = modelToWorld(m.stair.hi[0], m.stair.hi[1], cx, cz, scale, cos, sin, x, z);
  // Clip the low end to the waterline so the wall is only what stands proud of
  // the water: shift the run's measured heights the same way placePrefab does.
  const floor = floorHeight(m, name);
  const yShift = deckHeight - floor * scale;
  const loY = yShift + m.stair.loY * scale;
  const hiY = yShift + m.stair.hiY * scale;
  const t = hiY === loY ? 0 : Math.max(0, Math.min(1, -loY / (hiY - loY)));
  const wx1 = x1 + (x2 - x1) * t;
  const wz1 = z1 + (z2 - z1) * t;
  return { x1: wx1, z1: wz1, x2, z2, r: (m.stair.width / 2) * scale };
}

/**
 * A placed prefab's stair in world space: the run's low (waterline) end, which
 * is where the boat ties up and passengers step on and off. Returns the low and
 * high world points and the model's base/deck height in world y, or null.
 */
export interface WorldStair {
  /** Low end, [x, z] at the waterline: the boat's tie-up point. */
  lo: [number, number];
  /** High end, [x, z] at the deck: where a passenger enters the building. */
  hi: [number, number];
  /** World y of the low end (the waterline, ≈0). */
  loY: number;
  /** World y of the high end (the deck). */
  hiY: number;
}

export function stairFor(
  name: string,
  x: number,
  z: number,
  yawDeg: number,
  deckHeight: number,
  scale = scaleFor(name),
): WorldStair | null {
  const m = measure(name);
  if (!m.stair) return null;
  // stairWall already clips the low end to the waterline, so its first point is
  // the tie-up and its second is the top of the run.
  const wall = stairWall(name, x, z, yawDeg, deckHeight, scale);
  if (!wall) return null;
  const floor = floorHeight(m, name);
  const yShift = deckHeight - floor * scale;
  const hiY = yShift + m.stair.hiY * scale;
  return { lo: [wall.x1, wall.z1], hi: [wall.x2, wall.z2], loY: 0, hiY };
}

/** The placement scale for a prefab: a person to life size, else PREFAB_SCALE. */
export function scaleFor(name: string): number {
  if (PEOPLE.has(name)) {
    const m = measure(name);
    if (m.top > 0) return PERSON_HEIGHT / m.top;
  }
  return PREFAB_SCALE;
}

/**
 * The height a prefab stands on: its walkable floor for a structure, its foot
 * for a character (the measured "deck" is meaningless on a humanoid).
 */
export function floorHeight(m: ModelMeasure, name: string): number {
  return isPerson(name) ? m.foot : (m.deck ?? m.foot);
}