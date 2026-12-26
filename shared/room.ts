import { FULL_EVERY, SNAPSHOT_HZ, packBoat, snapshotFor, type ServerMessages } from './net';
import type { BoatInput } from './boat';
import { readLook } from './rig';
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
  private acc = 0;
  private last = performance.now();
  private ticks = 0;

  constructor(private readonly max: number) {}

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
          world.setPose(id, { x: raw.x as number, z: raw.z as number, yaw: raw.yaw as number });
          ack?.(world.t);
        } else if (type === 'sync') ack?.();
      },
      leave: () => {
        if (!this.sends.delete(id)) return;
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

  private tell: Send = (type, data) => {
    for (const send of this.sends.values()) send(type, data);
  };
}

function clamp(v: unknown, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(lo, Math.min(hi, v));
}
