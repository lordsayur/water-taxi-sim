import type { DataConnection, Peer } from 'peerjs';
import { MAX_FRIENDS, readMessage } from '../shared/net';
import { Room, TICK_MS, type Seat } from '../shared/room';
import { deliver, netOver, type Net, type NetHandlers } from './net';

// Playing with friends without a server: one player's browser runs the Room (shared/room.ts)
// that the server would, and the others reach it over WebRTC. PeerJS's public server only
// introduces them, by the room's code.
// ponytail: that server is free and shared, with no promises, and its relay did not answer when
// tried, so friends whose networks allow no direct line cannot meet; upgrade path is our own
// PeerServer and TURN, passed as options to `new Peer`.
// ponytail: the room ends when its host leaves; upgrade path is handing the world to a guest.

/** No I, L, O, 0 or 1, which look alike when read out to a friend. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
const peerId = (code: string) => `water-taxi-${code}`;
/** How long a guest waits for the host to answer. */
const PATIENCE = 20_000;
/** Bytes still waiting on a slow line, above which snapshots are skipped. */
const BACKLOG = 16_000;

/** A code as typed or pasted, tidied up; empty when it cannot be one. */
export function readCode(raw: string): string {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === CODE_LENGTH ? code : '';
}

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (v) => LETTERS[v % LETTERS.length]).join('');

export interface RoomHandlers extends NetHandlers {
  /** The room is open to friends, under this code. */
  onOpen: (code: string) => void;
  /** It is over, or never began: why, for the player. */
  onEnd: (why: string) => void;
}

/** What went wrong, for the player. */
function reason(type: string): string {
  if (type === 'peer-unavailable') return 'No room with that code. Check it with your friend.';
  if (type === 'browser-incompatible') return 'This browser cannot play with friends.';
  return 'Could not reach the room service. Check your connection and try again.';
}

/** Ticks even while the tab is hidden, when a page's own timers slow to one a second. */
function steadyTimer(ms: number, tick: () => void): () => void {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }));
  const worker = new Worker(url);
  worker.onmessage = tick;
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}

/** What both ends share: loading PeerJS, and stopping once whatever the reason. */
function session(handlers: RoomHandlers) {
  const closers: (() => void)[] = [];
  let over = false;
  const close = () => {
    if (over) return;
    over = true;
    removeEventListener('pagehide', close);
    for (const c of closers) c();
  };
  addEventListener('pagehide', close); // tell the others at once, not when the line times out
  return {
    close,
    over: () => over,
    onClose: (c: () => void) => closers.push(c),
    end(why: string) {
      if (over) return;
      close();
      handlers.onEnd(why);
    },
    /** Loaded when first needed: most games are played alone. */
    async start(run: (PeerClass: typeof Peer) => void) {
      try {
        const { Peer: PeerClass } = await import('peerjs');
        if (!over) run(PeerClass);
      } catch {
        this.end(reason('network'));
      }
    },
  };
}

/** Open a room and play in it: this browser owns the world until it leaves. */
export function hostRoom(handlers: RoomHandlers): Net {
  const s = session(handlers);
  let mine: Seat | null = null;

  const begin = (PeerClass: typeof Peer) => {
    const code = newCode();
    const peer = new PeerClass(peerId(code));
    let retry: ReturnType<typeof setTimeout> | undefined;
    s.onClose(() => {
      clearTimeout(retry);
      peer.destroy();
    });
    let room: Room | null = null;

    peer.on('open', () => {
      if (room || s.over()) return; // back in touch with the room service, not a new room
      room = new Room(MAX_FRIENDS, true);
      s.onClose(steadyTimer(TICK_MS, () => room!.tick()));
      handlers.onStatus(true);
      handlers.onOpen(code);
      // Later, not at once: answers to a message must not arrive while it is being sent.
      mine = room.join((type, data) => queueMicrotask(() => {
        if (!s.over()) deliver(handlers, type, data);
      }));
    });
    peer.on('connection', (line) => {
      line.on('open', () => {
        if (!room || s.over()) return line.close();
        const seat = room.join((type, data) => {
          if (type === 'snapshot' && line.dataChannel.bufferedAmount > BACKLOG) return;
          if (line.open) void line.send([type, data]);
        });
        if (!seat) return void setTimeout(() => line.close(), 1000); // once "busy" has got there
        line.on('data', (msg) => {
          if (!Array.isArray(msg)) return;
          const [type, data, n] = msg as unknown[];
          seat.receive(type, data, typeof n === 'number' ? (value) => void line.send(['ack', value ?? 0, n]) : undefined);
        });
        line.on('close', seat.leave);
      });
      line.on('error', () => line.close());
    });
    // Friends already here stay; new ones can find the room again once this is back.
    peer.on('disconnected', () => {
      if (!room || s.over()) return;
      retry = setTimeout(() => {
        if (!peer.destroyed && peer.disconnected) peer.reconnect();
      }, 3000);
    });
    peer.on('error', (e) => {
      if (!room) s.end(reason(e.type));
    });
  };
  void s.start(begin);
  return netOver((type, data, ack) => mine?.receive(type, data, (value) => ack?.(value ?? 0)), () => mine !== null, s.close);
}

/** Join a friend's room by its code. */
export function joinRoom(code: string, handlers: RoomHandlers): Net {
  const s = session(handlers);
  let line: DataConnection | null = null;
  let acks = 0;
  const waiting = new Map<number, (value: number) => void>();

  void s.start((PeerClass) => {
    const peer = new PeerClass();
    s.onClose(() => peer.destroy());
    peer.on('error', (e) => {
      if (!line?.open) s.end(reason(e.type));
    });
    peer.on('open', () => {
      if (line || s.over()) return;
      const patience = setTimeout(() => s.end('Your friend did not answer. One of you may be on a network that blocks this.'), PATIENCE);
      s.onClose(() => clearTimeout(patience));
      line = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
      line.on('open', () => {
        if (s.over()) return;
        clearTimeout(patience);
        handlers.onStatus(true);
        handlers.onOpen(code);
      });
      line.on('data', (msg) => {
        if (s.over() || !Array.isArray(msg)) return;
        const [type, data, n] = msg as unknown[];
        if (type === 'ack') {
          waiting.get(n as number)?.(Number(data) || 0);
          waiting.delete(n as number);
          return;
        }
        const heard = readMessage(type, data);
        if (heard) deliver(handlers, heard[0], heard[1]);
      });
      line.on('close', () => s.end('The room has closed.'));
      line.on('error', () => s.end('The line to the room was lost.'));
    });
  });

  return netOver((type, data, ack) => {
    if (!line?.open) return;
    if (ack) waiting.set(++acks, ack);
    void line.send([type, data ?? null, ack ? acks : null]);
  }, () => line?.open ?? false, s.close);
}
