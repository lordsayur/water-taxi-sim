import { io, type Socket } from 'socket.io-client';
import type { ClientMessages, ServerMessages } from '../shared/net';
import type { SpawnPose, WorldSnapshot } from '../shared/world';
import type { BoatInput } from '../shared/boat';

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
  onSnapshot: (snap: WorldSnapshot) => void;
  onLeft: (id: number) => void;
  onStatus: (connected: boolean) => void;
}

export interface Net {
  sendInput: (input: BoatInput) => void;
  /** Set the player's display name; shown above their boat for everyone. */
  sendName: (name: string) => void;
  /** Place this player's boat at a pose (restore a save, or reset). */
  sendSpawn: (pose: SpawnPose) => void;
  dispose: () => void;
}

export function connect(handlers: NetHandlers): Net {
  const socket: Socket = io(SERVER);
  socket.on('connect', () => handlers.onStatus(true));
  socket.on('disconnect', () => handlers.onStatus(false));
  socket.on('welcome' satisfies keyof ServerMessages, (msg) => handlers.onWelcome(msg.id));
  socket.on('snapshot' satisfies keyof ServerMessages, (snap) => handlers.onSnapshot(snap));
  socket.on('left' satisfies keyof ServerMessages, (msg) => handlers.onLeft(msg.id));

  return {
    sendInput: (input: BoatInput) => socket.emit('input' satisfies keyof ClientMessages, input),
    sendName: (name: string) => socket.emit('name' satisfies keyof ClientMessages, name),
    sendSpawn: (pose: SpawnPose) => socket.emit('spawn' satisfies keyof ClientMessages, pose),
    dispose: () => socket.disconnect(),
  };
}