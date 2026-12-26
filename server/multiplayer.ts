import { Server, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import { Room, TICK_MS } from '../shared/room';

// The public river: one process-wide Room (shared/room.ts), which owns the world and every
// rule about it, carried over socket.io.

const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 30;
/** Sites allowed to connect from another origin (comma separated): the published game. */
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://lordsayur.github.io').split(',').map((s) => s.trim());

export function attachMultiplayer(http: HttpServer): Server {
  const room = new Room(MAX_PLAYERS);
  const io = new Server(http, { serveClient: false, cors: { origin: ORIGINS }, maxHttpBufferSize: 10_000 });

  io.on('connection', (socket: Socket) => {
    // Volatile: a client that cannot keep up skips snapshots instead of queueing stale ones.
    const seat = room.join((type, data) => (type === 'snapshot' ? socket.volatile : socket).emit(type, data));
    if (!seat) {
      socket.disconnect();
      return;
    }
    console.log(`player ${seat.id} joined (${room.world.players.size} online)`);
    socket.onAny((type: string, ...args: unknown[]) => {
      const ack = args.at(-1);
      seat.receive(type, args[0], typeof ack === 'function' ? (value) => ack(value) : undefined);
    });
    socket.on('disconnect', () => {
      seat.leave();
      console.log(`player ${seat.id} left (${room.world.players.size} online)`);
    });
  });

  const timer = setInterval(() => room.tick(), TICK_MS);
  timer.unref?.();
  return io;
}
