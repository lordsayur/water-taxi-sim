import { Server, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import { World } from '../shared/world';
import { FULL_EVERY, SNAPSHOT_HZ, packBoat, snapshotFor } from '../shared/net';
import type { BoatInput } from '../shared/boat';
import { readLook } from '../shared/rig';
import type { SpawnPose } from '../shared/world';

// The authoritative multiplayer world. One process-wide World runs on a fixed
// 1/120 s physics step; players send input, the server steps every boat and
// sends each player the boats around them at SNAPSHOT_HZ. Passengers and score
// are played on each client, so players just share the water.

const STEP = 1 / 120;
/** The sim catches up this often, so an input waits at most one tick to count. */
const TICKS_PER_SNAPSHOT = 3;
const TICK_MS = 1000 / SNAPSHOT_HZ / TICKS_PER_SNAPSHOT;

const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 30;
/** Sites allowed to connect from another origin (comma separated): the published game. */
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://lordsayur.github.io').split(',').map((s) => s.trim());
/** Messages per second one client may send, and the burst on top; the rest are dropped. */
const [MSG_RATE, MSG_BURST] = [60, 120];

export function attachMultiplayer(http: HttpServer): Server {
  const world = new World({ passengers: false });
  const inputs = new Map<number, BoatInput>();
  const sockets = new Map<number, Socket>();
  /** Players whose boat has changed since everyone was last told. */
  const changed = new Set<number>();
  const io = new Server(http, { serveClient: false, cors: { origin: ORIGINS }, maxHttpBufferSize: 10_000 });

  io.on('connection', (socket: Socket) => {
    if (world.players.size >= MAX_PLAYERS) {
      socket.emit('busy');
      socket.disconnect();
      return;
    }
    const player = world.addPlayer();
    sockets.set(player.id, socket);

    let [allowance, seen] = [MSG_BURST, performance.now()];
    socket.use((_, next) => {
      const now = performance.now();
      allowance = Math.min(MSG_BURST, allowance + ((now - seen) / 1000) * MSG_RATE);
      seen = now;
      if (allowance < 1) return;
      allowance--;
      next();
    });

    socket.emit('welcome', { id: player.id });
    socket.emit('names', [...world.players.values()].map((p) => [p.id, p.name]));
    socket.emit('looks', [...world.players.values()].flatMap((p) => (p.look ? [[p.id, p.look]] : [])));
    socket.broadcast.emit('names', [[player.id, player.name]]);
    console.log(`player ${player.id} joined (${world.players.size} online)`);

    socket.on('input', (input: BoatInput) => {
      inputs.set(player.id, {
        throttle: clamp(input?.throttle, -1, 1),
        steer: clamp(input?.steer, -1, 1),
      });
    });

    socket.on('name', (name: string) => {
      if (typeof name !== 'string') return;
      const before = player.name;
      world.setName(player.id, name);
      if (player.name !== before) io.emit('names', [[player.id, player.name]]);
    });

    socket.on('look', (raw: unknown) => {
      world.setLook(player.id, readLook(raw));
      changed.add(player.id);
    });

    // A client may place its own boat (restore a saved position on join, or
    // reset after a flip). Validate before trusting it.
    socket.on('spawn', (pose: SpawnPose, ack?: unknown) => {
      if (pose && typeof pose === 'object') world.setPose(player.id, pose);
      if (typeof ack === 'function') ack(world.t);
    });

    socket.on('sync', (ack?: unknown) => {
      if (typeof ack === 'function') ack();
    });

    socket.on('disconnect', () => {
      world.removePlayer(player.id);
      inputs.delete(player.id);
      sockets.delete(player.id);
      changed.delete(player.id);
      io.emit('left', { id: player.id });
      console.log(`player ${player.id} left (${world.players.size} online)`);
    });
  });

  let acc = 0;
  let last = performance.now();
  let tick = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    // Clamp a long stall (tab throttling, GC) so the sim never runs away.
    acc = Math.min(acc + (now - last) / 1000, 0.5);
    last = now;
    while (acc >= STEP) {
      world.step(STEP, inputs);
      acc -= STEP;
    }
    if (++tick % TICKS_PER_SNAPSHOT || !sockets.size) return;
    const full = (tick / TICKS_PER_SNAPSHOT) % FULL_EVERY === 0;
    if (full && changed.size) {
      io.emit('looks', [...changed].map((id) => [id, world.players.get(id)!.look]));
      changed.clear();
    }
    const snap = world.snapshot();
    const wire = snap.players.map(packBoat);
    // Volatile: a client that cannot keep up skips snapshots instead of queueing stale ones.
    for (const [id, socket] of sockets) socket.volatile.emit('snapshot', snapshotFor(id, snap, wire, full));
  }, TICK_MS);
  timer.unref?.();

  return io;
}

function clamp(v: number | undefined, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(lo, Math.min(hi, v));
}
