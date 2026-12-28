import type { DataConnection, Peer } from 'peerjs';
import { MAX_FRIENDS, readMessage } from '../shared/net';
import { Room, TICK_MS, type Seat } from '../shared/room';
import { deliver, netOver, type Net, type NetHandlers } from './net';

// Playing with friends without a server: one player's browser runs the Room (shared/room.ts)
// that the server would, and the others reach it over WebRTC. PeerJS's public server only
// introduces them, by the room's code.
// ponytail: that server is free and shared, with no promises; upgrade path is our own PeerServer.
// Networks that allow no direct line (some mobile data) go through a relay, when VITE_TURN names one.
// ponytail: its free allowance is hard-capped and its key is in the page, so it may run out; then those friends
// cannot meet until next month. Upgrade path is passes from our Worker.
// ponytail: the room ends when its host leaves; upgrade path is handing the world to a guest.

/** No I, L, O, 0 or 1, which look alike when read out to a friend. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
const peerId = (code: string) => `water-taxi-${code}`;
/** How long one call to the host may take, how long to wait before the next, and when to give up. The host is often
 * away for a while, sending the code in another app, and a phone puts the game to sleep meanwhile. */
const [PATIENCE, AGAIN, GIVE_UP] = [15_000, 3_000, 60_000];
/** Tell each what the internet calls it. */
const STUN: RTCIceServer = { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] };
/** Where to ask for the relay's passes: Metered's `…/api/v1/turn/credentials?apiKey=…`. */
const TURN: string = import.meta.env?.VITE_TURN ?? '';
async function ways(): Promise<RTCIceServer[]> {
  if (!TURN) return [STUN];
  try {
    const relays: unknown = await (await fetch(TURN, { signal: AbortSignal.timeout(4000) })).json();
    return Array.isArray(relays) ? [STUN, ...relays] : [STUN];
  } catch {
    return [STUN];
  }
}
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
  if (type === 'peer-unavailable') return 'No room with that code. Check it, and ask your friend to keep the game open on the screen.';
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
    async start(run: (PeerClass: typeof Peer, options: { config: RTCConfiguration }) => void) {
      try {
        const [{ Peer: PeerClass }, iceServers] = await Promise.all([import('peerjs'), ways()]);
        if (!over) run(PeerClass, { config: { iceServers } });
      } catch {
        this.end(reason('network'));
      }
    },
  };
}

/** Open a room and play in it: this browser owns the world until it leaves. `kept` is the code it had before the page
 * was loaded again, as phones do to a game left for another app: friends still hold that code. */
export function hostRoom(handlers: RoomHandlers, kept = ''): Net {
  const s = session(handlers);
  let mine: Seat | null = null;

  let tries = 0;
  const begin = (PeerClass: typeof Peer, options: { config: RTCConfiguration }) => {
    // The room service may think for a minute that the old page is still there.
    const code = kept && tries < 15 ? kept : newCode();
    const peer = new PeerClass(peerId(code), options);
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
      clearTimeout(retry);
      retry = setTimeout(back, 3000);
    });
    const back = () => {
      if (!document.hidden && !peer.destroyed && peer.disconnected) peer.reconnect();
    };
    document.addEventListener('visibilitychange', back); // from sending the code: at once
    s.onClose(() => document.removeEventListener('visibilitychange', back));
    peer.on('error', (e) => {
      if (room || s.over()) return;
      if (e.type !== 'unavailable-id' || ++tries > 20) return s.end(reason(e.type));
      retry = setTimeout(() => begin(PeerClass, options), kept && tries < 15 ? 5000 : 0);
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

  void s.start((PeerClass, options) => {
    const peer = new PeerClass(options);
    const until = Date.now() + GIVE_UP;
    let timer: ReturnType<typeof setTimeout> | undefined;
    s.onClose(() => {
      clearTimeout(timer);
      peer.destroy();
    });
    /** Not this time: call again in a while, or give up and say why. */
    const again = (why: string) => {
      clearTimeout(timer);
      const old = line;
      line = null;
      old?.close();
      if (Date.now() + AGAIN >= until) s.end(why);
      else timer = setTimeout(call, AGAIN);
    };
    const call = () => {
      if (s.over()) return;
      if (peer.disconnected) {
        if (Date.now() > until) return s.end(reason('network'));
        peer.reconnect();
        timer = setTimeout(call, AGAIN);
        return;
      }
      const mine = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
      line = mine;
      let met = false;
      timer = setTimeout(() => again('Your friend did not answer. Ask them to keep the game open on the screen, and try both on the same Wi-Fi: one of your networks may block this.'), Math.min(PATIENCE, until - Date.now()));
      mine.on('open', () => {
        if (s.over() || line !== mine) return;
        met = true;
        clearTimeout(timer);
        handlers.onStatus(true);
        handlers.onOpen(code);
      });
      mine.on('data', (msg) => {
        if (s.over() || line !== mine || !Array.isArray(msg)) return;
        const [type, data, n] = msg as unknown[];
        if (type === 'ack') {
          waiting.get(n as number)?.(Number(data) || 0);
          waiting.delete(n as number);
          return;
        }
        const heard = readMessage(type, data);
        if (heard) deliver(handlers, heard[0], heard[1]);
      });
      // Before they have met, the timer above sees to it.
      mine.on('close', () => { if (met && line === mine) s.end('The room has closed.'); });
      mine.on('error', () => { if (met && line === mine) s.end('The line to the room was lost.'); });
    };
    peer.on('error', (e) => {
      if (line?.open || s.over()) return;
      if (e.type === 'peer-unavailable') again(reason(e.type));
      else if (!line) s.end(reason(e.type));
    });
    let called = false;
    peer.on('open', () => {
      if (called) return; // back in touch with the room service: `call` is waiting for it
      called = true;
      call();
    });
  });

  return netOver((type, data, ack) => {
    if (!line?.open) return;
    if (ack) waiting.set(++acks, ack);
    void line.send([type, data ?? null, ack ? acks : null]);
  }, () => line?.open ?? false, s.close);
}
