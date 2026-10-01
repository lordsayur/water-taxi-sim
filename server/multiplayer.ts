import { Server, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import { World } from '../shared/world';
import { SNAPSHOT_HZ } from '../shared/net';
import type { BoatInput } from '../shared/boat';
import type { SpawnPose } from '../shared/world';

// The authoritative multiplayer world. One process-wide World runs on a fixed
// 1/120 s physics step; players send input, the server steps every boat and
// broadcasts snapshots at SNAPSHOT_HZ. Passengers/score stay per-player (each
// Player owns its own GameState), so players just share the water.

const STEP = 1 / 120;
const SNAPSHOT_INTERVAL = 1000 / SNAPSHOT_HZ;

const world = new World({ seed: 1 });
const inputs = new Map<number, BoatInput>();

export function attachMultiplayer(http: HttpServer): Server {
  const io = new Server(http, {
    // The client is served from the same origin in dev (Vite middleware) and in
    // production (static), so the default same-origin policy is enough.
    serveClient: false,
  });

  io.on('connection', (socket: Socket) => {
    const player = world.addPlayer();
    socket.emit('welcome', { id: player.id });
    console.log(`player ${player.id} joined (${world.players.size} online)`);
    // Send the current world at once so a joiner sees boats before the next tick.
    socket.emit('snapshot', world.snapshot());

    socket.on('input', (input: BoatInput) => {
      inputs.set(player.id, {
        throttle: clamp(input?.throttle, -1, 1),
        steer: clamp(input?.steer, -1, 1),
      });
    });

    socket.on('name', (name: string) => {
      if (typeof name === 'string') world.setName(player.id, name);
    });

    // A client may place its own boat (restore a saved position on join, or
    // reset after a flip). Validate before trusting it.
    socket.on('spawn', (pose: SpawnPose) => {
      if (pose && typeof pose === 'object') world.setPose(player.id, pose);
    });

    socket.on('disconnect', () => {
      world.removePlayer(player.id);
      inputs.delete(player.id);
      io.emit('left', { id: player.id });
      console.log(`player ${player.id} left (${world.players.size} online)`);
    });
  });

  let acc = 0;
  let last = performance.now();
  let sinceSnapshot = SNAPSHOT_INTERVAL;
  const timer = setInterval(() => {
    const now = performance.now();
    // Clamp a long stall (tab throttling, GC) so the sim never runs away.
    acc = Math.min(acc + (now - last) / 1000, 0.5);
    last = now;
    while (acc >= STEP) {
      world.step(STEP, inputs);
      acc -= STEP;
    }
    sinceSnapshot += SNAPSHOT_INTERVAL;
    if (sinceSnapshot >= SNAPSHOT_INTERVAL) {
      sinceSnapshot = 0;
      io.emit('snapshot', world.snapshot());
    }
  }, SNAPSHOT_INTERVAL);
  timer.unref?.();

  return io;
}

function clamp(v: number | undefined, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(lo, Math.min(hi, v));
}