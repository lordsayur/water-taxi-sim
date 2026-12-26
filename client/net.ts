import { io, type Socket } from 'socket.io-client';
import type { ClientMessages, ServerMessages, WireSnapshot } from '../shared/net';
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
  /** The network round trip, seconds, smoothed. */
  rtt: () => number;
  dispose: () => void;
}

export function connect(handlers: NetHandlers): Net {
  const socket: Socket = io(SERVER);
  socket.on('connect', () => handlers.onStatus(true));
  socket.on('disconnect', () => handlers.onStatus(false));
  socket.on('welcome' satisfies keyof ServerMessages, (msg) => handlers.onWelcome(msg.id));
  socket.on('snapshot' satisfies keyof ServerMessages, (snap) => handlers.onSnapshot(snap));
  socket.on('names' satisfies keyof ServerMessages, (names) => handlers.onNames(names));
  socket.on('looks' satisfies keyof ServerMessages, (looks) => handlers.onLooks(looks));
  socket.on('left' satisfies keyof ServerMessages, (msg) => handlers.onLeft(msg.id));
  socket.on('busy' satisfies keyof ServerMessages, () => handlers.onBusy());

  let rtt = -1;
  const measure = () => {
    if (!socket.connected) return;
    const sent = performance.now();
    socket.emit('sync' satisfies keyof ClientMessages, () => {
      const now = (performance.now() - sent) / 1000;
      rtt = rtt < 0 ? now : rtt + (now - rtt) * 0.2;
    });
  };
  socket.on('connect', measure);
  const timer = setInterval(measure, 1000);

  return {
    sendInput: (input) => socket.emit('input' satisfies keyof ClientMessages, input),
    sendName: (name) => socket.emit('name' satisfies keyof ClientMessages, name),
    sendLook: (look) => socket.emit('look' satisfies keyof ClientMessages, look),
    sendSpawn: (pose, done) => socket.emit('spawn' satisfies keyof ClientMessages, pose, done),
    rtt: () => Math.max(0, rtt),
    dispose: () => {
      clearInterval(timer);
      socket.disconnect();
    },
  };
}
