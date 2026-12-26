import type { PlayerSnapshot, SpawnPose, WorldSnapshot } from './world';
import type { BoatInput, Q, V3 } from './boat';
import type { Pose } from './predict';
import { COURSES } from './race';
import { readLook, type Look } from './rig';

// The wire contract between client and server. Kept tiny and JSON-only so both
// sides import the same names and can never disagree about a message shape.
//
// Server-authoritative: the client sends only its input and renders the boat
// snapshots the server returns. Nothing about the world's truth travels the
// other way.

/** Snapshots per second the server sends. The client predicts its own boat and
 * interpolates the rest (shared/predict.ts), so motion is smooth well below this. */
export const SNAPSHOT_HZ = 20;
/** Boats further than this many metres from a player are only sent in full snapshots. */
export const NEAR = 150;
/** Every this many snapshots carries every boat, for the map (2 Hz). */
export const FULL_EVERY = 10;
/** Most inputs a client sends per second; a dragged slider changes every frame. */
export const INPUT_HZ = 30;

/** One boat on the wire: id, position (cm), quaternion (1/10000), velocity (cm/s). */
export type WireBoat = number[];
export interface WireSnapshot {
  t: number;
  /** True when every boat in the world is listed, so a missing one has left. */
  full: boolean;
  boats: WireBoat[];
}

export function packBoat({ id, boat: b }: PlayerSnapshot): WireBoat {
  return [id, ...[b.x, b.y, b.z].map((v) => Math.round(v * 100)), ...[b.qx, b.qy, b.qz, b.qw].map((v) => Math.round(v * 1e4)), ...[b.vx, b.vy, b.vz].map((v) => Math.round(v * 100))];
}

export function unpackBoat(w: WireBoat, t: number): { id: number; pose: Pose } {
  const l = Math.hypot(w[4], w[5], w[6], w[7]) || 1;
  return {
    id: w[0],
    pose: { t, pos: [w[1] / 100, w[2] / 100, w[3] / 100] as V3, q: [w[4] / l, w[5] / l, w[6] / l, w[7] / l] as Q, vel: [w[8] / 100, w[9] / 100, w[10] / 100] as V3 },
  };
}

/** What one player is sent: every boat when `full`, else the ones near them. */
export function snapshotFor(id: number, snap: WorldSnapshot, wire: WireBoat[], full: boolean): WireSnapshot {
  const me = snap.players.find((p) => p.id === id)?.boat;
  const boats = full || !me ? wire : wire.filter((_, i) => Math.hypot(snap.players[i].boat.x - me.x, snap.players[i].boat.z - me.z) < NEAR);
  return { t: Math.round(snap.t * 1e4) / 1e4, full: boats === wire, boats };
}

/** A race among the players of a room (shared/room.ts), all times on the world's clock. */
export interface RaceState {
  /** Which of COURSES. */
  course: number;
  /** When the gathering ends and everyone who is in is put on the grid. */
  closes: number;
  /** The starting signal; null while gathering. */
  go: number | null;
  /** Who is in, in grid order: gates passed, and seconds from the signal to the finish. */
  racers: [id: number, gate: number, finished: number | null][];
}

/** Client -> server message names and payloads. */
export interface ClientMessages {
  /** The client's latest control input, applied on every server tick until replaced. */
  input: BoatInput;
  /** The player's chosen display name, shown above their boat. */
  name: string;
  /** What the player's boat is and how she is done up; the server checks it with readLook. */
  look: Look;
  /**
   * Place the player's boat at this pose (a spawn, a teleport, or a reset after
   * a flip). The server zeroes velocity so the boat does not carry old momentum,
   * and acknowledges with the world time it did so.
   */
  spawn: SpawnPose;
  /** Host only, in a friends' room: call everyone to a race on COURSES[course], or call it off. */
  race: { course: number } | null;
  /** In or out of the race being gathered, or out of the one being run. */
  enter: boolean;
  /** Answered at once, empty: the client times the round trip. */
  sync: undefined;
}

/** Server -> client message names and payloads. */
export interface ServerMessages {
  /** The player's assigned id on join. */
  welcome: { id: number };
  /** The boats near this player, or all of them, including their own. */
  snapshot: WireSnapshot;
  /** Display names by id: everyone's on join, then each change. */
  names: [id: number, name: string][];
  /** Boats by id: everyone's on join, then each change, at most twice a second. */
  looks: [id: number, look: Look][];
  /** A player left; drop their boat. */
  left: { id: number };
  /** The race in this room, sent on every change of it; null when there is none. */
  race: RaceState | null;
  /** No room; the server closes the connection after this. */
  busy: undefined;
}

/** Boats in a friends' room (client/peer.ts), the host's included: all simulated on the host's device. */
export const MAX_FRIENDS = 8;

type Message = { [K in keyof ServerMessages]: [K, ServerMessages[K]] }[keyof ServerMessages];

/** A message from a host, who is another player and not our server: only what is well formed. */
export function readMessage(type: unknown, data: unknown): Message | null {
  const d = (data ?? {}) as Record<string, unknown>;
  const pairs = Array.isArray(data) ? data.filter((p): p is [number, unknown] => Array.isArray(p) && Number.isFinite(p[0])).slice(0, MAX_FRIENDS) : [];
  switch (type) {
    case 'busy': return ['busy', undefined];
    case 'welcome':
    case 'left': return Number.isFinite(d.id) ? [type, { id: d.id as number }] : null;
    case 'names': return ['names', pairs.map(([id, name]) => [id, String(name).slice(0, 16)])];
    case 'looks': return ['looks', pairs.map(([id, look]) => [id, readLook(look)])];
    case 'race': {
      if (data === null) return ['race', null];
      const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
      const ok = num(d.course) && !!COURSES[d.course] && num(d.closes) && (d.go === null || num(d.go)) && Array.isArray(d.racers) && d.racers.length <= MAX_FRIENDS
        && d.racers.every((r) => Array.isArray(r) && r.length === 3 && num(r[0]) && num(r[1]) && r[1] >= 0 && (r[2] === null || num(r[2])));
      return ok ? ['race', { course: d.course, closes: d.closes, go: d.go, racers: d.racers } as RaceState] : null;
    }
    case 'snapshot': {
      const ok = Number.isFinite(d.t) && Array.isArray(d.boats) && d.boats.length <= MAX_FRIENDS && d.boats.every((b) => Array.isArray(b) && b.length === 11 && b.every(Number.isFinite));
      return ok ? ['snapshot', { t: d.t, full: d.full === true, boats: d.boats } as WireSnapshot] : null;
    }
  }
  return null;
}

export type { WorldSnapshot, BoatInput, SpawnPose };
