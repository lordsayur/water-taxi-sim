import * as THREE from 'three';
import manifestJson from './models.manifest.json';

// Prefabs: the placement contract for every custom GLB, in the Unity sense of a
// prefab. One measured manifest (client/models.manifest.json) is the source of
// truth, and every consumer — the game and the Storybook stories — reads size,
// waterline and relative height from here, so they can never drift. Each entry
// is "what the model is"; its clone is "where you put it".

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
}

export const MANIFEST = manifestJson as unknown as Record<string, ModelMeasure>;

/** A static collision circle in world space: a pillar the boat bounces off. */
export interface Collider {
  x: number;
  z: number;
  r: number;
}

/**
 * A composite prefab part: a source GLB and where it sits in the unit, in the
 * unit's own model space.
 */
export interface CompositePart {
  name: string;
  offset: [number, number, number];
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
};

export function isComposite(name: string): boolean {
  return name in COMPOSITES;
}

// Measured bounds of a composite: the union of its parts' measured bounds moved
// by each part's offset. Its deck is the highest part top (the ramp slab), which
// is what the whole unit is levelled by.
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
    foot = Math.min(foot, oy + m.foot);
    top = Math.max(top, oy + m.top);
    minX = Math.min(minX, ox + m.min[0]);
    maxX = Math.max(maxX, ox + m.max[0]);
    minZ = Math.min(minZ, oz + m.min[2]);
    maxZ = Math.max(maxZ, oz + m.max[2]);
    for (const p of m.pillars ?? []) pillars.push({ x: ox + p.x, z: oz + p.z, r: p.r });
  }
  const measure: ModelMeasure = {
    foot: Number.isFinite(foot) ? foot : 0,
    top: Number.isFinite(top) ? top : 0,
    deck: Number.isFinite(top) ? top : null,
    min: [Number.isFinite(minX) ? minX : 0, Number.isFinite(foot) ? foot : 0, Number.isFinite(minZ) ? minZ : 0],
    max: [Number.isFinite(maxX) ? maxX : 0, Number.isFinite(top) ? top : 0, Number.isFinite(maxZ) ? maxZ : 0],
    pillars,
  };
  compositeCache.set(name, measure);
  return measure;
}

/** Every glb prefab name, though this only lists the measured models. */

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
  return MANIFEST[name] ?? { foot: 0, top: 0, deck: null, min: [0, 0, 0], max: [0, 0, 0], pillars: [] };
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
    const lx = (p.x - cx) * scale;
    const lz = (p.z - cz) * scale;
    return { x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos, r: p.r * scale };
  });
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
function floorHeight(m: ModelMeasure, name: string): number {
  return isPerson(name) ? m.foot : (m.deck ?? m.foot);
}

export interface PrefabOptions {
  /** Metres above the water to sit the floor at (game DECK_Y, story 0). */
  deckHeight?: number;
  /** Uniform scale. Defaults to `scaleFor(name)`. */
  scale?: number;
  /**
   * Instance size in world units, scaling the prefab so its largest measured
   * dimension equals this. Overrides `scale`.
   */
  targetSize?: number;
}

export interface PrefabPlacement {
  /** The clone, scaled/rotated/recentred and raised to its anchor. */
  object: THREE.Object3D;
  /** Metres above the water its floor sits at. */
  y: number;
}

/**
 * A prefab template: a single model, or a composite assembled from its parts at
 * their fixed offsets. Returns null if any required source is missing, so a
 * caller can skip the instance rather than place a half-built unit.
 */
export function assemble(name: string, sources: Map<string, THREE.Object3D>): THREE.Object3D | null {
  const parts = COMPOSITES[name];
  if (!parts) return sources.get(name)?.clone(true) ?? null;
  const group = new THREE.Group();
  group.name = name;
  for (const part of parts) {
    const src = sources.get(part.name);
    if (!src) return null; // a composite is all-or-nothing
    const clone = src.clone(true);
    clone.position.set(part.offset[0], part.offset[1], part.offset[2]);
    group.add(clone);
  }
  return group;
}

/**
 * Clone a prefab `source` and place it. It is scaled, yawed, recentred on x/z by
 * its measured bounds, and raised so its floor sits at the requested height.
 * Leaving the internal origin intact keeps a ramp's tiling and a building's
 * stilts consistent.
 */
export function placePrefab(
  source: THREE.Object3D,
  name: string,
  x: number,
  z: number,
  yawDeg: number,
  opts: PrefabOptions = {},
): PrefabPlacement {
  const m = measure(name);
  const obj = source.clone(true);

  // Uniform scale, either derived from a target size or given directly.
  let scale = opts.scale ?? scaleFor(name);
  if (opts.targetSize) {
    const largest = Math.max(m.max[0] - m.min[0], m.top - m.foot, m.max[2] - m.min[2]);
    if (largest > 0) scale = opts.targetSize / largest;
  }
  obj.scale.setScalar(scale);
  const yaw = THREE.MathUtils.degToRad(yawDeg);
  obj.rotation.set(0, yaw, 0);

  // Recentre on x/z by the measured bounds so the model's middle, not its
  // exporter origin, lands on (x, z). Y is the floor sitting on its anchor. The
  // offset is rotated by the yaw, since the bounds are in unrotated model space.
  const cx = (m.min[0] + m.max[0]) / 2;
  const cz = (m.min[2] + m.max[2]) / 2;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const floor = floorHeight(m, name);
  const y = (opts.deckHeight ?? DECK_Y) - floor * scale;
  obj.position.set(x - (cx * cos + cz * sin) * scale, y, z - (-cx * sin + cz * cos) * scale);

  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 0;
  });
  return { object: obj, y };
}
