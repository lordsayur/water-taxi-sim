import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import * as THREE from 'three';
import { attachMultiplayer } from '../server/multiplayer';
import { farIndex } from '../client/solid';
import { collidePillars, createBoat, stepBoat } from '../shared/boat';
import { NEAR, packBoat, readMessage, snapshotFor, unpackBoat, type WireSnapshot } from '../shared/net';
import { Predictor, sample, type Pose } from '../shared/predict';
import type { Look } from '../shared/rig';
import { WAKE, createWake, emitWake, packWakes, waterAt } from '../shared/waves';
import { World } from '../shared/world';
import { Room } from '../shared/room';

test('pillars at any distance or heading still stop the hull', () => {
  // The quick distance check must never skip a pillar the hull touches: bow and stern reach furthest.
  for (let k = 0; k < 16; k++) {
    const yaw = (k / 16) * Math.PI * 2;
    for (const [along, hit] of [[-4.6, true], [0, true], [4.2, true], [4.7, false], [-5.1, false]] as const) {
      const p = { x: 30 + Math.sin(yaw) * along, z: -20 + Math.cos(yaw) * along, r: 0.2 };
      assert.equal(collidePillars(createBoat([30, 0, -20], yaw), [p]) > 0, hit, `yaw ${yaw} at ${along}`);
    }
  }
});

test('wakes: everything fits when it can, a crowd keeps the fresh and near, and the box holds them', () => {
  const [mine, theirs, others] = [createWake(), createWake(), createWake()];
  for (let i = 0; i < 60; i++) {
    emitWake(mine, i, 0, 5, i / 10);
    emitWake(theirs, 400 + i, 0, 5, i / 10);
    emitWake(others, 800 + i, 0, 5, i / 10);
  }
  const out = { sources: new Float32Array(WAKE.count * 4), count: 0, box: [0, 0, 0, 0] as [number, number, number, number] };
  packWakes(out, [mine], 6, 100, 0);
  assert.equal(out.count, 60);
  packWakes(out, [mine, theirs, others], 6, 100, 0);
  assert.equal(out.count, WAKE.count);
  const xs = Array.from({ length: out.count }, (_, i) => out.sources[i * 4]);
  assert.equal(xs.filter((x) => x < 200).length, 60, 'the near trail is whole');
  assert.ok(Math.min(...xs) > out.box[0] && Math.max(...xs) < out.box[2]);
  packWakes(out, [mine], 16, 0, 0);
  assert.equal(out.count, 0, 'old trails are gone');
});

test('a boat survives the wire, and only near boats are sent between full snapshots', () => {
  const world = new World({ passengers: false });
  const [a, b, c] = [world.addPlayer(), world.addPlayer(), world.addPlayer()];
  world.setPose(a.id, { x: -235, z: 180, yaw: 1 });
  world.setPose(b.id, { x: -235, z: 150, yaw: 0 });
  world.setPose(c.id, { x: -235, z: 120 - NEAR, yaw: 0 });
  const snap = world.snapshot();
  const wire = snap.players.map(packBoat);
  assert.deepEqual(snapshotFor(a.id, snap, wire, false).boats.map((w) => w[0]), [a.id, b.id]);
  assert.equal(snapshotFor(a.id, snap, wire, true).boats.length, 3);
  const { pose } = unpackBoat(wire[0], 0);
  a.boat.q.forEach((v, i) => assert.ok(Math.abs(v - pose.q[i]) < 1e-3));
});

test('sample blends between snapshots, coasts past the last, then stops', () => {
  const at = (t: number, x: number): Pose => ({ t, pos: [x, 0, 0], q: [0, 0, 0, 1], vel: [10, 0, 0] });
  const buf = [at(0, 0), at(0.1, 1), at(0.2, 2)];
  const x = (t: number) => sample(buf, t).pos[0];
  assert.ok(Math.abs(x(0.15) - 1.5) < 1e-9 && Math.abs(x(0.25) - 2.5) < 1e-9);
  assert.equal(x(-1), 0);
  assert.equal(x(9), x(5));
});

test('prediction: agreement leaves the boat alone, a shove eases in, a respawn jumps', () => {
  // Server and client run the same boat; the client hears each state 100 ms late.
  const [server, client] = [createBoat([0, 0, 0]), createBoat([0, 0, 0])];
  const p = new Predictor();
  const sent: Pose[] = [];
  const input = { throttle: 1, steer: 0.3 };
  const water = (x: number, z: number, t: number) => waterAt(x, z, t);
  const gap = () => Math.hypot(server.pos[0] - client.pos[0], server.pos[2] - client.pos[2]);
  let worst = 0;
  const run = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const t = i / 120;
      for (const b of [server, client]) stepBoat(b, 1 / 120, t, input, water);
      p.record(t, client);
      if (i % 6 === 0) sent.push({ t, pos: [...server.pos], q: [...server.q], vel: [...server.vel] });
      while (sent.length && sent[0].t < t - 0.1) p.reconcile(client, sent.shift()!);
      worst = Math.max(worst, gap());
    }
  };
  run(0, 600);
  assert.ok(worst < 1e-6, `no fighting the player: ${worst}`);
  server.pos[0] += 2; // hit by another boat
  run(600, 1200);
  assert.ok(gap() < 0.25, `converged to ${gap()}`);
  assert.ok(worst < 2.6, `without overshooting: ${worst}`);
  p.reset(Infinity);
  p.reconcile(client, { t: 11, pos: [500, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0] });
  assert.ok(client.pos[0] < 400, 'stale state ignored while a respawn is pending');
  p.reset(11);
  p.reconcile(client, { t: 12, pos: [500, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0] });
  assert.equal(client.pos[0], 500);
});

test('farIndex drops slender pieces and keeps the walls', () => {
  const geo = new THREE.BoxGeometry(4, 3, 4);
  assert.equal(farIndex(geo, 0.24).length, geo.index!.count);
  assert.equal(farIndex(new THREE.BoxGeometry(0.1, 0.1, 5), 0.24).length, 0);
});

test('a real server: join, drive, be seen, be allowed in from the game site, leave', { timeout: 15_000 }, async (ctx) => {
  const http = createServer();
  const server = attachMultiplayer(http);
  await new Promise<void>((r) => http.listen(0, r));
  const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const open = () => io(url, { forceNew: true, reconnection: false });
  const [a, b] = [open(), open()];
  ctx.after(async () => {
    a.disconnect();
    b.disconnect();
    await server.close();
    http.closeAllConnections();
  });
  const welcome = new Promise<number>((r) => a.once('welcome', (m) => r(m.id)));
  const res = await fetch(`${url}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: 'https://lordsayur.github.io' } });
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://lordsayur.github.io');
  const other = await fetch(`${url}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);

  const id = await welcome;
  const named = new Promise<void>((r) => b.on('names', (l: [number, string][]) => l.some(([i, n]) => i === id && n === 'Zaid') && r()));
  a.emit('name', 'Zaid');
  await named;
  const dressed = new Promise<Look>((r) => b.on('looks', (l: [number, Look][]) => l.forEach(([i, look]) => i === id && r(look))));
  a.emit('look', { boat: 'racer', engine: 'outboard90', roof: 'moon', wear: 2, style: { words: 'LAJU', sticker: 'naga', props: ['flag', 'cannon'] }, extra: 'x'.repeat(500) });
  const look = await dressed;
  assert.deepEqual([look.boat, look.engine, look.roof, look.wear, look.style.words, look.style.sticker, look.style.props], ['racer', 'outboard90', 'none', 2, 'LAJU', 'naga', ['flag']]);
  assert.ok(!('extra' in look));
  const t = await new Promise<number>((r) => a.emit('spawn', { x: 0, z: 0, yaw: 0 }, r));
  assert.ok(Number.isFinite(t));
  a.emit('input', { throttle: 1, steer: 0 });
  await new Promise<void>((r) => b.on('snapshot', (s: WireSnapshot) => {
    const w = s.boats.find((x) => x[0] === id);
    if (w && Math.hypot(w[8], w[10]) > 100) r(); // over 1 m/s
  }));
  const left = new Promise<void>((r) => b.on('left', (m) => m.id === id && r()));
  a.disconnect();
  await left;
});

test('a room: full is full, leaving frees the seat, junk is ignored', () => {
  const room = new Room(2);
  const heard: [string, unknown][][] = [[], [], []];
  const join = (i: number) => room.join((type, data) => heard[i].push([type, data]));
  const [a, b] = [join(0)!, join(1)!];
  assert.equal(join(2), null);
  assert.deepEqual(heard[2], [['busy', undefined]]);
  for (const junk of [null, undefined, 7, 'x', [], { x: NaN }, { throttle: 'full' }]) for (const type of ['input', 'name', 'look', 'spawn', 'sync', 'nonsense', null]) a.receive(type, junk);
  for (let i = 0; i < 12; i++) room.world.step(1 / 120, new Map());
  assert.ok(room.world.players.get(a.id)!.boat.pos.every(Number.isFinite));
  a.leave();
  a.leave();
  assert.deepEqual(heard[1].filter(([type]) => type === 'left'), [['left', { id: a.id }]]);
  a.receive('spawn', { x: 0, z: 0, yaw: 0 });
  assert.ok(join(2) && b.id !== a.id);
});

test('a host is only another player: guests take well formed messages alone', () => {
  const boat = [1, 0, 0, 0, 0, 0, 0, 10000, 0, 0, 0];
  assert.deepEqual(readMessage('snapshot', { t: 1, full: true, boats: [boat] }), ['snapshot', { t: 1, full: true, boats: [boat] }]);
  for (const boats of [null, [[1, 2]], [boat.map(() => null)], Array(99).fill(boat)]) assert.equal(readMessage('snapshot', { t: 1, boats }), null);
  assert.equal(readMessage('welcome', null), null);
  assert.equal(readMessage('constructor', {}), null);
  assert.deepEqual(readMessage('names', [[1, 'x'.repeat(99)], 'junk']), ['names', [[1, 'x'.repeat(16)]]]);
  assert.equal((readMessage('looks', [[1, { boat: 'ghost' }]]) as ['looks', [number, Look][]])[1][0][1].boat, 'plank');
});
