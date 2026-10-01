import { DOCKS, berthPoint, dockedAt, type Dock } from './docks';
import { createGame, stepGame, transferProgress, type DockLayout, type GameEvent, type GameState } from './game';
import { collideBoat, collidePillars, collideWalls, createBoat, horizontalSpeed, stepBoat, type Body, type BoatInput } from './boat';
import { DECK_Y, pillarColliders, stairWall, type Collider, type Wall } from './prefabs';
import { buildVillages, type Village } from './village';
import { BRIDGE_SPAN, dockLayouts, modelFootprint, modelReceiver } from './villageLayout';
import { worldDocks, worldVillages } from './worldDocks';
import { createWake, emitWake, waterAt, type Wake } from './waves';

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
export const BOAT_CONTACT = 10;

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
  boat: Body;
  wake: Wake;
  game: GameState;
  events: GameEvent[];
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
}

/**
 * Build the world's static geometry: the villages and their collider lists, all
 * pure because shared/village.ts and shared/prefabs.ts are renderer-free.
 */
export function buildWorldGeometry(seed = 1): WorldGeometry {
  const villages = worldVillages(seed);
  const docks = worldDocks(villages);
  const pillars: Collider[] = [];
  const walls: Wall[] = [];
  for (const v of villages) {
    for (const d of v.docks) {
      const yaw = (d.yaw * 180) / Math.PI;
      pillars.push(...pillarColliders('tambing', d.pos[0], d.pos[2], yaw));
      const wall = stairWall('tambing', d.pos[0], d.pos[2], yaw);
      if (wall) walls.push(wall);
    }
    for (const b of v.buildings) pillars.push(...pillarColliders(b.name, b.x, b.z, b.yaw));
    for (const s of v.segments) {
      const dx = s.to[0] - s.from[0];
      const dz = s.to[1] - s.from[1];
      const dist = Math.hypot(dx, dz);
      if (dist < 1e-3) continue;
      const byaw = (Math.atan2(dx, dz) * 180) / Math.PI;
      const count = Math.max(1, Math.round(dist / BRIDGE_SPAN));
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        pillars.push(...pillarColliders('bridge', s.from[0] + dx * f, s.from[1] + dz * f, byaw));
      }
    }
    // Flyovers span their whole run as one composite, so place one per segment.
    for (const s of v.flyovers) {
      const dx = s.to[0] - s.from[0];
      const dz = s.to[1] - s.from[1];
      if (Math.hypot(dx, dz) < 1e-3) continue;
      const byaw = (Math.atan2(dx, dz) * 180) / Math.PI;
      const mx = (s.from[0] + s.to[0]) / 2;
      const mz = (s.from[1] + s.to[1]) / 2;
      pillars.push(...pillarColliders('flyover_bridge', mx, mz, byaw));
    }
  }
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

  constructor(options: WorldOptions = {}) {
    this.geometry = buildWorldGeometry(options.seed ?? 1);
    this.layouts = dockLayouts(this.geometry.villages);
    this.spawnRadius = options.spawnRadius ?? 6;
  }

  addPlayer(name = ''): Player {
    const id = this.nextId++;
    // Spawn players on a spread-out ring so they do not start on top of each
    // other; the first sits at the origin, the rest fan out around the docks.
    const angle = (id - 1) * 2.399963; // golden angle, even spread
    const r = id === 1 ? 0 : this.spawnRadius + (id % 3) * 4;
    const pos: [number, number, number] = [Math.cos(angle) * r, 0, Math.sin(angle) * r];
    const player: Player = {
      id,
      name: name || `Captain ${id}`,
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

  /**
   * Place a player's boat at a pose, zeroing its velocity and spin. Used on join
   * to restore a saved position, and by a client's reset. Returns true if the
   * pose was sane and applied.
   */
  setPose(id: number, pose: SpawnPose): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (![pose.x, pose.z, pose.yaw].every((n) => Number.isFinite(n))) return false;
    p.boat.pos = [pose.x, p.boat.pos[1], pose.z];
    p.boat.vel = [0, 0, 0];
    p.boat.omega = [0, 0, 0];
    p.boat.q = [0, Math.sin(pose.yaw / 2), 0, Math.cos(pose.yaw / 2)];
    return true;
  }

  removePlayer(id: number): void {
    this.players.delete(id);
  }

  /** Advance the whole world by one fixed step and return everyone's events. */
  step(dt: number, inputs: Map<number, BoatInput>): Map<number, GameEvent[]> {
    const events = new Map<number, GameEvent[]>();
    for (const p of this.players.values()) {
      const input = inputs.get(p.id) ?? { throttle: 0, steer: 0 };
      const water = (x: number, z: number, time: number) => waterAt(x, z, time, p.wake, 1);
      stepBoat(p.boat, dt, this.t, input, water);
      collidePillars(p.boat, this.geometry.pillars);
      collideWalls(p.boat, this.geometry.walls);
      emitWake(p.wake, p.boat.pos[0], p.boat.pos[2], horizontalSpeed(p.boat), this.t);
      p.events = stepGame(p.game, dockedAt(p.boat, this.geometry.docks), this.geometry.docks, this.layouts, this.t, dt);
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
export { transferProgress, berthPoint, dockedAt, DECK_Y, DOCKS, dockLayouts };
export type { Dock, DockLayout, GameEvent, GameState, Body, BoatInput };