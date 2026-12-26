import { COUNTDOWN, COURSES, gridSlot, passed, racePower } from './race';
import { FULL_EVERY, SNAPSHOT_HZ, packBoat, snapshotFor, type RaceState, type ServerMessages } from './net';
import type { BoatInput } from './boat';
import { HULLS, readLook } from './rig';
import { World } from './world';

// The authoritative multiplayer world, whatever carries its messages: server/multiplayer.ts
// runs one over socket.io, and client/peer.ts one in a player's own browser over WebRTC. It
// runs on a fixed 1/120 s physics step; players send input, the room steps every boat and
// sends each player the boats around them at SNAPSHOT_HZ. Passengers and score are played on
// each client, so players just share the water.

const STEP = 1 / 120;
/** The sim catches up this often, so an input waits at most one tick to count. */
const TICKS_PER_SNAPSHOT = 3;
/** How often to call `Room.tick`. */
export const TICK_MS = 1000 / SNAPSHOT_HZ / TICKS_PER_SNAPSHOT;
/** Messages per second one client may send, and the burst on top; the rest are dropped. */
const [MSG_RATE, MSG_BURST] = [60, 120];

/** Seconds the others get to say whether they are in; once all have, it is only a moment more. */
export const GATHER = 20;
const ALL_IN = 2;
/** Seconds the rest get to finish after the first has. */
export const STRAGGLE = 90;
/** Metres a racer may put themselves right by, after a capsize. */
const RIGHTED = 20;

/** Delivers one message to a player. Snapshots may be skipped when their line is slow. */
export type Send = <K extends keyof ServerMessages>(type: K, data: ServerMessages[K]) => void;

/** One player's place in the room. */
export interface Seat {
  id: number;
  /** A message from this player, not trusted to be anything in particular; `ack` answers it. */
  receive: (type: unknown, data: unknown, ack?: (value?: number) => void) => void;
  leave: () => void;
}

export class Room {
  readonly world = new World({ passengers: false });
  private readonly inputs = new Map<number, BoatInput>();
  private readonly sends = new Map<number, Send>();
  /** Players whose boat has changed since everyone was last told. */
  private readonly changed = new Set<number>();
  private race: RaceState | null = null;
  private acc = 0;
  private last = performance.now();
  private ticks = 0;

  /** `races`: whether whoever opened the room, the first in, may call the others to race. */
  constructor(private readonly max: number, private readonly races = false) {}

  /** Take a player in, or tell them there is no room and return null. */
  join(send: Send): Seat | null {
    const { world } = this;
    if (world.players.size >= this.max) {
      send('busy', undefined);
      return null;
    }
    const player = world.addPlayer();
    const { id } = player;
    send('welcome', { id });
    send('names', [...world.players.values()].map((p) => [p.id, p.name]));
    // One at a time: with a drawing each, together they are more than PeerJS sends in one message.
    for (const p of world.players.values()) if (p.look) send('looks', [[p.id, p.look]]);
    if (this.race) send('race', this.race);
    this.tell('names', [[id, player.name]]);
    this.sends.set(id, send);

    let [allowance, seen] = [MSG_BURST, performance.now()];
    return {
      id,
      receive: (type, data, ack) => {
        const now = performance.now();
        allowance = Math.min(MSG_BURST, allowance + ((now - seen) / 1000) * MSG_RATE);
        seen = now;
        if (allowance < 1 || !world.players.has(id)) return;
        allowance--;
        const raw = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
        if (type === 'input') this.inputs.set(id, { throttle: clamp(raw.throttle, -1, 1), steer: clamp(raw.steer, -1, 1) });
        else if (type === 'name' && typeof data === 'string') {
          const before = player.name;
          world.setName(id, data);
          if (player.name !== before) this.tell('names', [[id, player.name]]);
        } else if (type === 'look') {
          world.setLook(id, readLook(data));
          this.changed.add(id);
        } else if (type === 'spawn') {
          // A client may place its own boat (restore a saved position on join, or reset after
          // a flip); setPose turns down anything that is not three finite numbers.
          if (player.held !== undefined) {
            // Racing: only turned upright where she is.
            const { pos } = player.boat;
            if (typeof raw.x === 'number' && typeof raw.z === 'number' && Number.isFinite(raw.yaw) && Math.hypot(raw.x - pos[0], raw.z - pos[2]) < RIGHTED) world.putAt(player, { x: pos[0], z: pos[2], yaw: raw.yaw as number });
          } else world.setPose(id, { x: raw.x as number, z: raw.z as number, yaw: raw.yaw as number });
          ack?.(world.t);
        } else if (type === 'race' && this.races && id === Math.min(...this.sends.keys())) {
          if (data === null) this.endRace();
          else if (!this.race && Number.isInteger(raw.course) && COURSES[raw.course as number]) {
            this.race = { course: raw.course as number, closes: world.t + (this.sends.size > 1 ? GATHER : ALL_IN), go: null, racers: [[id, 0, null]] };
            this.tell('race', this.race);
          }
        } else if (type === 'enter' && this.race) this.enter(id, data === true);
        else if (type === 'sync') ack?.();
      },
      leave: () => {
        if (!this.sends.delete(id)) return;
        this.enter(id, false);
        world.removePlayer(id);
        this.inputs.delete(id);
        this.changed.delete(id);
        this.tell('left', { id });
      },
    };
  }

  /** Catch the world up with the clock, and send snapshots when they are due. */
  tick(): void {
    const { world } = this;
    const now = performance.now();
    // Clamp a long stall (tab throttling, GC) so the sim never runs away.
    this.acc = Math.min(this.acc + (now - this.last) / 1000, 0.5);
    this.last = now;
    while (this.acc >= STEP) {
      world.step(STEP, this.inputs);
      this.stepRace();
      this.acc -= STEP;
    }
    if (++this.ticks % TICKS_PER_SNAPSHOT || !this.sends.size) return;
    const full = (this.ticks / TICKS_PER_SNAPSHOT) % FULL_EVERY === 0;
    if (full && this.changed.size) {
      for (const id of this.changed) this.tell('looks', [[id, world.players.get(id)!.look!]]);
      this.changed.clear();
    }
    const snap = world.snapshot();
    const wire = snap.players.map(packBoat);
    for (const [id, send] of this.sends) send('snapshot', snapshotFor(id, snap, wire, full));
  }

  /** Into the race while it gathers, or out of it at any time. */
  private enter(id: number, on: boolean): void {
    const { race } = this;
    if (!race) return;
    const at = race.racers.findIndex((r) => r[0] === id);
    if (on ? at >= 0 || race.go !== null : at < 0) return;
    if (on) race.racers.push([id, 0, null]);
    else {
      race.racers.splice(at, 1);
      this.release(id);
    }
    if (!race.racers.length) return this.endRace();
    if (on && race.racers.length === this.sends.size) race.closes = Math.min(race.closes, this.world.t + ALL_IN);
    this.tell('race', race);
  }

  /** Their own boat again, free to go. */
  private release(id: number): void {
    const p = this.world.players.get(id);
    if (!p) return;
    delete p.craft;
    delete p.power;
    delete p.held;
    p.boat.hull = p.look ? HULLS[p.look.boat].shape : undefined;
  }

  private endRace(): void {
    if (!this.race) return;
    for (const [id] of this.race.racers) this.release(id);
    this.race = null;
    this.tell('race', null);
  }

  /** Line them up when the gathering is over, let them go, and see who is through which gate. */
  private stepRace(): void {
    const { race, world } = this;
    if (!race) return;
    const course = COURSES[race.course];
    if (race.go === null) {
      if (world.t < race.closes) return;
      race.go = world.t + COUNTDOWN;
      race.racers.forEach(([id], i) => {
        const p = world.players.get(id)!;
        p.craft = course.craft;
        p.power = racePower(course);
        p.held = true;
        if (course.craft) p.boat.hull = HULLS[course.craft].shape;
        world.putAt(p, gridSlot(course, i));
      });
      return this.tell('race', race);
    }
    if (world.t < race.go) return;
    let news = false;
    for (const r of race.racers) {
      const p = world.players.get(r[0])!;
      p.held = false;
      if (r[2] !== null || !passed(course, r[1], p.boat.pos[0], p.boat.pos[2])) continue;
      if (++r[1] === course.gates.length) r[2] = world.t - race.go;
      news = true;
    }
    if (news) this.tell('race', race);
    const times = race.racers.flatMap((r) => r[2] ?? []);
    // `closes` has done its work: now it is when the race is over.
    if (times.length === race.racers.length) race.closes = Math.min(race.closes, world.t + ALL_IN);
    else if (news && times.length) race.closes = race.go + Math.min(...times) + STRAGGLE;
    if (times.length && world.t >= race.closes) this.endRace();
  }

  private tell: Send = (type, data) => {
    for (const send of this.sends.values()) send(type, data);
  };
}

function clamp(v: unknown, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(lo, Math.min(hi, v));
}
