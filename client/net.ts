import { io, type Socket } from 'socket.io-client';
import type { ClientMessages, RaceState, ServerMessages, WireSnapshot } from '../shared/net';
import type { SpawnPose } from '../shared/world';
import type { BoatInput } from '../shared/boat';
import type { Look } from '../shared/rig';

// The client end of the multiplayer wire. It sends this player's input and
// hands every snapshot, and join/leave, to a listener so the renderer can keep
// its remote boats in sync. No game state is owned here.

/**
 * The multiplayer server: `/` is whoever served this page, a full URL is a backend
 * elsewhere, and empty (a static host such as GitHub Pages) means there is none, which
 * hides every online control. Set at build time.
 */
export const SERVER: string = import.meta.env.VITE_SERVER ?? '/';

export interface NetHandlers {
  onWelcome: (id: number) => void;
  onSnapshot: (snap: WireSnapshot) => void;
  onNames: (names: [id: number, name: string][]) => void;
  onLooks: (looks: [id: number, look: Look][]) => void;
  onLeft: (id: number) => void;
  /** The room's race has changed, or is over (null). */
  onRace: (race: RaceState | null) => void;
  onStatus: (connected: boolean) => void;
  /** The server is full. */
  onBusy: () => void;
}

export interface Net {
  sendInput: (input: BoatInput) => void;
  /** Set the player's display name; shown above their boat for everyone. */
  sendName: (name: string) => void;
  /** Tell everyone what this player's boat is and looks like. */
  sendLook: (look: Look) => void;
  /** Place this player's boat at a pose (restore a save, or reset); `done` gets the world
   * time the server did it. */
  sendSpawn: (pose: SpawnPose, done: (t: number) => void) => void;
  /** Host: call the room to a race on this course, or call it off with null. */
  sendRace: (course: number | null) => void;
  /** In or out of the room's race. */
  sendEnter: (on: boolean) => void;
  /** The network round trip, seconds, smoothed. */
  rtt: () => number;
  dispose: () => void;
}

/** Hand one message from the world's owner to its handler. */
export function deliver<K extends keyof ServerMessages>(h: NetHandlers, type: K, data: ServerMessages[K]): void {
  const to: { [T in keyof ServerMessages]: (data: ServerMessages[T]) => void } = {
    welcome: (m) => h.onWelcome(m.id),
    snapshot: h.onSnapshot,
    names: h.onNames,
    looks: h.onLooks,
    left: (m) => h.onLeft(m.id),
    race: h.onRace,
    busy: h.onBusy,
  };
  to[type](data);
}

/** Sends one message to the world's owner; `ack` gets the answer. */
export type Emit = <K extends keyof ClientMessages>(type: K, data: ClientMessages[K], ack?: (value: number) => void) => void;

/** A Net over any line, timing its round trip once a second while `live`. */
export function netOver(emit: Emit, live: () => boolean, close: () => void): Net {
  let rtt = -1;
  const timer = setInterval(() => {
    if (!live()) return;
    const sent = performance.now();
    emit('sync', undefined, () => {
      const now = (performance.now() - sent) / 1000;
      rtt = rtt < 0 ? now : rtt + (now - rtt) * 0.2;
    });
  }, 1000);
  return {
    sendInput: (input) => emit('input', input),
    sendName: (name) => emit('name', name),
    sendLook: (look) => emit('look', look),
    sendSpawn: (pose, done) => emit('spawn', pose, done),
    sendRace: (course) => emit('race', course === null ? null : { course }),
    sendEnter: (on) => emit('enter', on),
    rtt: () => Math.max(0, rtt),
    dispose: () => {
      clearInterval(timer);
      close();
    },
  };
}

export function connect(handlers: NetHandlers): Net {
  const socket: Socket = io(SERVER);
  socket.on('connect', () => handlers.onStatus(true));
  socket.on('disconnect', () => handlers.onStatus(false));
  for (const type of ['welcome', 'snapshot', 'names', 'looks', 'left', 'race', 'busy'] as const) socket.on(type, (data) => deliver(handlers, type, data));
  const emit: Emit = (type, data, ack) => {
    const args = data === undefined ? [] : [data];
    socket.emit(type, ...args, ...(ack ? [ack] : []));
  };
  return netOver(emit, () => socket.connected, () => socket.disconnect());
}
