import { DOCKS, berthPoint, dockedAt, holdStair, type Dock } from './docks';
import { createGame, stepGame, transferProgress, type DockLayout, type GameEvent, type GameState } from './game';
import { collideBoat, collidePillars, collideWalls, createBoat, horizontalSpeed, stepBoat, type Body, type BoatInput } from './boat';
import { DECK_Y, type Collider, type Wall } from './prefabs';
import type { Village } from './village';
import { containBoat } from './islands';
import { worldCollision, worldDocks, worldLayouts } from './city';
import { villageRegions } from './villageManifest';
import { createWake, emitWake, waterAt, type Wake } from './waves';
import { HULLS, powerOf, type HullKey, type Look } from './rig';
import { overRamps } from './ramps';

/** A boat pose a client asks the server to place its boat at. */
export interface SpawnPose {
  x: number;
  z: number;
  /** Yaw about +Y, radians. */
  yaw: number;
}

// The shared water world: the boat simulation, the village collision geometry
// and the passenger game loop, all pure and deterministic. The server runs the
// authoritative copy; a client may run the same code locally for prediction. A
// snapshot is a small serialisable view that a client renders other players
// from, so nothing here imports a renderer.

/** Two boats cannot touch beyond this centre distance (hull length + margin),
 * the broad-phase cutoff for boat-vs-boat collision. */
export const BOAT_CONTACT = 15;

/** Radians between successive spots on a sunflower spiral: an even spread. */
const GOLDEN_ANGLE = 2.399963;
/** Spiral spots a placement tries before settling for the last one. */
const PLACE_TRIES = 32;

/** A boat snapshot: enough to draw another player's boat. */
export interface BoatState {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  /** Linear velocity, so a client can emit wake and gate docking. */
  vx: number;
  vy: number;
  vz: number;
  /** Bow direction, radians in x/z, for a cheap hull heading. */
  yaw: number;
  /** Horizontal speed, for wake/engine cues. */
  speed: number;
}

/** One player in a world snapshot. */
export interface PlayerSnapshot {
  id: number;
  /** The player's chosen display name, shown above their boat. */
  name: string;
  boat: BoatState;
}

/** A serialisable view of the world at an instant. */
export interface WorldSnapshot {
  t: number;
  players: PlayerSnapshot[];
}

/** Everything a player owns: their boat, their boat wake, their passenger state. */
export interface Player {
  id: number;
  name: string;
  /** What they sail; null until they say, and then the standard boat. */
  look: Look | null;
  boat: Body;
  wake: Wake;
  game: GameState;
  events: GameEvent[];
  /** While racing (shared/room.ts): the boat lent for it and her push, and held until the signal. */
  craft?: HullKey;
  power?: number;
  held?: boolean;
}

/** The static collision of the village, built once and shared by every player. */
export interface WorldGeometry {
  villages: Village[];
  /** Every dock (Tambing) in the world, in the same order as the layouts. */
  docks: Dock[];
  pillars: Collider[];
  walls: Wall[];
}

export interface WorldOptions {
  seed?: number;
  spawnRadius?: number;
  /** Run each player's passenger game (default). The server does not: clients play their own. */
  passengers?: boolean;
}

/**
 * Build the world's static geometry from the baked manifest: the villages and
 * their collider lists, all pure because shared/prefabs.ts is renderer-free.
 * The generated world is retired; assets/blender/organisms/village_<i>.blend is now the
 * source, exported to client/village.manifest.json.
 */
export function buildWorldGeometry(): WorldGeometry {
  const villages = villageRegions();
  const docks = worldDocks();
  const { colliders: pillars, walls } = worldCollision();
  return { villages, docks, pillars, walls };
}

/** The world: every player's boat and game, stepped on the fixed timestep. */
export class World {
  readonly geometry: WorldGeometry;
  readonly layouts: DockLayout[];
  readonly players = new Map<number, Player>();
  t = 0;
  private nextId = 1;
  private readonly spawnRadius: number;
  private readonly passengers: boolean;

  constructor(options: WorldOptions = {}) {
    this.geometry = buildWorldGeometry();
    this.layouts = worldLayouts();
    this.spawnRadius = options.spawnRadius ?? 6;
    this.passengers = options.passengers ?? true;
  }

  addPlayer(name = ''): Player {
    const id = this.nextId++;
    // Spawn players on a spread-out ring so they do not start on top of each
    // other; the first sits at the origin, the rest fan out around the docks.
    const angle = (id - 1) * GOLDEN_ANGLE;
    const r = id === 1 ? 0 : this.spawnRadius + (id % 3) * 4;
    const pos: [number, number, number] = [Math.cos(angle) * r, 0, Math.sin(angle) * r];
    const player: Player = {
      id,
      name: name || `Captain ${id}`,
      look: null,
      boat: createBoat(pos),
      wake: createWake(),
      game: createGame(this.geometry.docks, this.layouts, 0),
      events: [],
    };
    this.players.set(id, player);
    return player;
  }

  /** Set a player's display name; trimmed and capped so a snapshot stays small. */
  setName(id: number, name: string): void {
    const p = this.players.get(id);
    if (!p) return;
    const clean = name.trim().slice(0, 16);
    if (clean) p.name = clean;
  }

  /** Give a player the boat they sail: her hull and engine count here, the rest is for show. */
  setLook(id: number, look: Look): void {
    const p = this.players.get(id);
    if (!p) return;
    p.look = look;
    p.boat.hull = HULLS[p.craft ?? look.boat].shape;
  }

  /**
   * Place a player's boat at a pose, zeroing its velocity and spin. Used on join
   * to restore a saved position, and by a client's reset. Returns true if the
   * pose was sane and applied.
   *
   * The pose comes from a client, so it is not trusted to be clear: a boat
   * dropped onto another would shove (and can flip) it. A crowded spot steps out
   * along a sunflower spiral until no other boat is within BOAT_CONTACT, and the
   * result is held inside the world. Other boats never move.
   */
  setPose(id: number, pose: SpawnPose): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (![pose.x, pose.z, pose.yaw].every((n) => Number.isFinite(n))) return false;
    let [x, z] = [pose.x, pose.z];
    for (let k = 1; k <= PLACE_TRIES && this.crowded(id, x, z); k++) {
      const r = BOAT_CONTACT * Math.sqrt(k);
      x = pose.x + Math.cos(k * GOLDEN_ANGLE) * r;
      z = pose.z + Math.sin(k * GOLDEN_ANGLE) * r;
    }
    this.putAt(p, { x, z, yaw: pose.yaw });
    return true;
  }

  /** Put a boat exactly there, still and level. The caller answers for it being clear. */
  putAt(p: Player, { x, z, yaw }: SpawnPose): void {
    p.boat.pos = [x, 0, z];
    p.boat.vel = [0, 0, 0];
    p.boat.omega = [0, 0, 0];
    p.boat.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    containBoat(p.boat);
  }

  /** Whether another player's boat is within BOAT_CONTACT of (x, z). */
  private crowded(id: number, x: number, z: number): boolean {
    for (const q of this.players.values()) {
      if (q.id !== id && Math.hypot(q.boat.pos[0] - x, q.boat.pos[2] - z) < BOAT_CONTACT) return true;
    }
    return false;
  }

  removePlayer(id: number): void {
    this.players.delete(id);
  }

  /** Advance the whole world by one fixed step and return everyone's events. */
  step(dt: number, inputs: Map<number, BoatInput>): Map<number, GameEvent[]> {
    const events = new Map<number, GameEvent[]>();
    for (const p of this.players.values()) {
      const input = inputs.get(p.id) ?? { throttle: 0, steer: 0 };
      const water = overRamps((x, z, time) => waterAt(x, z, time, p.wake, 1));
      stepBoat(p.boat, dt, this.t, { throttle: p.held ? 0 : input.throttle, steer: input.steer, power: p.power ?? (p.look ? powerOf(p.look) : input.power) }, water);
      collidePillars(p.boat, this.geometry.pillars);
      collideWalls(p.boat, this.geometry.walls);
      holdStair(p.boat, this.geometry.docks, input.throttle, dt);
      containBoat(p.boat);
      emitWake(p.wake, p.boat.pos[0], p.boat.pos[2], horizontalSpeed(p.boat), this.t);
      if (!this.passengers) continue;
      p.events = stepGame(p.game, dockedAt(p.boat, this.geometry.docks, p.game.docked), this.geometry.docks, this.layouts, this.t, dt);
      events.set(p.id, p.events);
    }

    // Boat-vs-boat collisions, once per unique pair. The collision moves both
// hulls (momentum exchange), so pairs are resolved after everyone has moved.
// Broad-phase: only boats within BOAT_CONTACT of each other can touch, so cost
// stays near-linear as the crowd grows.
    const boats = [...this.players.values()];
    for (let i = 0; i < boats.length; i++) {
      for (let j = i + 1; j < boats.length; j++) {
        const a = boats[i].boat;
        const b = boats[j].boat;
        if (Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) > BOAT_CONTACT) continue;
        collideBoat(a, b);
      }
    }

    this.t += dt;
    return events;
  }

  snapshot(): WorldSnapshot {
    return {
      t: this.t,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, boat: boatState(p.boat) })),
    };
  }
}

/** A boat's snapshot view. */
export function boatState(body: Body): BoatState {
  const [qx, qy, qz, qw] = body.q;
  // Yaw about +y from the quaternion, so a client can orient a hull cheaply.
  const yaw = Math.atan2(2 * (qw * qy + qx * qz), 1 - 2 * (qy * qy + qx * qx));
  return {
    x: body.pos[0],
    y: body.pos[1],
    z: body.pos[2],
    qx,
    qy,
    qz,
    qw,
    vx: body.vel[0],
    vy: body.vel[1],
    vz: body.vel[2],
    yaw,
    speed: horizontalSpeed(body),
  };
}

/** A player's transfer animation progress for a customer, for the client. */
export { transferProgress, berthPoint, dockedAt, DECK_Y, DOCKS };
export type { Dock, DockLayout, GameEvent, GameState, Body, BoatInput };