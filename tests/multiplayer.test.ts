import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOAT_CONTACT, World, boatState, type WorldSnapshot } from '../shared/world';
import { DOCKS } from '../shared/docks';
import { SNAPSHOT_HZ } from '../shared/net';
import { WORLD_CENTER, WORLD_RADIUS } from '../shared/islands';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('the world builds the village geometry once, shared by all players', () => {
  const world = new World();
  // Three generated villages plus the authored multi-Tambing region.
  assert.equal(world.geometry.villages.length, DOCKS.length + 1);
  assert.ok(world.geometry.docks.length >= DOCKS.length + 4, 'the region adds its Tambings');
  assert.ok(world.geometry.pillars.length > 1000, 'stilts and bridge legs collide');
  assert.equal(world.geometry.walls.length, world.geometry.docks.length, 'one Tambing stair wall per dock');
});

test('adding players gives unique ids and spread-out spawns', () => {
  const world = new World();
  const a = world.addPlayer();
  const b = world.addPlayer();
  const c = world.addPlayer();
  assert.deepEqual([a.id, b.id, c.id], [1, 2, 3]);
  assert.equal(world.players.size, 3);
  // No two spawns share a spot.
  const spots = [a, b, c].map((p) => p.boat.pos);
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const d = Math.hypot(spots[i][0] - spots[j][0], spots[i][2] - spots[j][2]);
      assert.ok(d > 1, `players ${i}/${j} spawn apart (${d.toFixed(2)})`);
    }
  }
});

test('a player with throttle moves; an idle player only drifts', () => {
  const world = new World();
  const moving = world.addPlayer();
  const idle = world.addPlayer();
  const inputs = new Map([[moving.id, { throttle: 0.6, steer: 0 }]]);
  const start = [...moving.boat.pos];
  const idleStart = [...idle.boat.pos];
  for (let i = 0; i < 240; i++) world.step(1 / 120, inputs);
  const travelled = Math.hypot(moving.boat.pos[0] - start[0], moving.boat.pos[2] - start[2]);
  assert.ok(travelled > 1, `throttled boat moved (${travelled.toFixed(2)} m)`);
  assert.ok(world.t > 1.9, 'world time advanced');
  // The idle boat only bobs on the waves, far less than the driven one.
  const drifted = Math.hypot(idle.boat.pos[0] - idleStart[0], idle.boat.pos[2] - idleStart[2]);
  assert.ok(drifted < travelled / 2, `idle boat barely moved (${drifted.toFixed(2)} m)`);
});

test('every player keeps its own passenger game, so scores do not mix', () => {
  const world = new World();
  const a = world.addPlayer();
  const b = world.addPlayer();
  assert.notEqual(a.game, b.game, 'separate GameState per player');
  const inputs = new Map([[a.id, { throttle: 0, steer: 0 }]]);
  world.step(1 / 120, inputs);
  assert.equal(world.players.get(b.id)!.game.elapsed, a.game.elapsed, 'both tick together');
});

test('a snapshot carries every player boat with position and orientation', () => {
  const world = new World();
  const a = world.addPlayer();
  world.addPlayer();
  for (let i = 0; i < 120; i++) world.step(1 / 120, new Map([[a.id, { throttle: 0.5, steer: 0.2 }]]));
  const snap: WorldSnapshot = world.snapshot();
  assert.equal(snap.players.length, 2);
  assert.ok(snap.t > 0);
  for (const p of snap.players) {
    assert.ok(Number.isFinite(p.boat.x) && Number.isFinite(p.boat.z));
    near(p.boat.qx * p.boat.qx + p.boat.qy * p.boat.qy + p.boat.qz * p.boat.qz + p.boat.qw * p.boat.qw, 1, 1e-3);
  }
});

test('boatState yaw matches the hull quaternion heading', () => {
  const world = new World();
  const p = world.addPlayer();
  for (let i = 0; i < 240; i++) world.step(1 / 120, new Map([[p.id, { throttle: 0.7, steer: 1 }]]));
  const st = boatState(p.boat);
  // The hull's forward is local +z rotated by the quaternion; yaw is that
  // heading in x/z, which is what a remote client orients its boat by.
  const [x, y, z, w] = p.boat.q;
  const fx = 2 * (x * z + w * y);
  const fz = 1 - 2 * (x * x + y * y);
  near(Math.atan2(fx, fz), st.yaw, 1e-6);
  assert.ok(Math.abs(st.yaw) > 0.2, `the boat actually turned (yaw ${st.yaw.toFixed(2)})`);
});

test('snapshot rate is a sane broadcast cadence', () => {
  assert.ok(SNAPSHOT_HZ >= 10 && SNAPSHOT_HZ <= 60, `${SNAPSHOT_HZ} Hz`);
});

test('boatState carries velocity, so clients can emit wake and dock', () => {
  const world = new World();
  const p = world.addPlayer();
  for (let i = 0; i < 240; i++) world.step(1 / 120, new Map([[p.id, { throttle: 0.7, steer: 0 }]]));
  const b = world.snapshot().players[0].boat;
  assert.ok(Number.isFinite(b.vx) && Number.isFinite(b.vz));
  const speed = Math.hypot(b.vx, b.vz);
  assert.ok(speed > 0.3, `snapshot speed is above the wake threshold (${speed.toFixed(2)})`);
  assert.ok(Math.abs(speed - b.speed) < 1e-6, 'speed matches the velocity magnitude');
});

test('players carry a display name in the snapshot', () => {
  const world = new World();
  const a = world.addPlayer();
  const b = world.addPlayer();
  // A default name exists before one is chosen, so a tag is never empty.
  assert.ok(a.name.length > 0);
  world.setName(a.id, '  Captain Zaid  ');
  assert.equal(a.name, 'Captain Zaid', 'trimmed');
  world.setName(a.id, '');
  assert.equal(a.name, 'Captain Zaid', 'an empty set is ignored');
  world.setName(a.id, 'x'.repeat(40));
  assert.equal(a.name.length, 16, 'capped at 16 chars');
  const snap = world.snapshot();
  assert.equal(snap.players.find((p) => p.id === a.id)!.name, a.name);
  assert.notEqual(a.name, b.name);
});

test('removing a player drops it from the next snapshot', () => {
  const world = new World();
  const a = world.addPlayer();
  world.addPlayer();
  assert.equal(world.snapshot().players.length, 2);
  world.removePlayer(a.id);
  const ids = world.snapshot().players.map((p) => p.id);
  assert.ok(!ids.includes(a.id));
});
test('setPose places a boat and clears its momentum', () => {
  const world = new World();
  const p = world.addPlayer();
  p.boat.vel = [3, 1, -2];
  p.boat.omega = [1, 2, 3];
  assert.equal(world.setPose(p.id, { x: 12, z: -8, yaw: Math.PI / 2 }), true);
  assert.equal(p.boat.pos[0], 12);
  assert.equal(p.boat.pos[2], -8);
  assert.deepEqual(p.boat.vel, [0, 0, 0]);
  assert.deepEqual(p.boat.omega, [0, 0, 0]);
  // The yaw is applied: forward (+z) rotates to +x at 90 degrees.
  const [x, y, z, w] = p.boat.q;
  near(2 * (x * z + w * y), 1, 1e-6);
});

test('setPose rejects a bad pose and an unknown player', () => {
  const world = new World();
  const p = world.addPlayer();
  const before = [...p.boat.pos];
  assert.equal(world.setPose(p.id, { x: NaN, z: 0, yaw: 0 }), false);
  assert.equal(world.setPose(999, { x: 1, z: 2, yaw: 0 }), false);
  assert.deepEqual(p.boat.pos, before);
});

test('setPose never drops a boat onto another boat', () => {
  // The pose is client input: a reset onto someone must not shove or flip them.
  const world = new World();
  const a = world.addPlayer();
  const b = world.addPlayer();
  world.setPose(a.id, { x: 50, z: 60, yaw: 0 });
  const before = [...a.boat.pos];
  assert.equal(world.setPose(b.id, { x: 50, z: 60, yaw: 0 }), true);
  assert.ok(Math.hypot(b.boat.pos[0] - 50, b.boat.pos[2] - 60) >= BOAT_CONTACT, 'nudged clear of the other boat');
  assert.deepEqual(a.boat.pos, before, 'the other boat is untouched');
});

test('setPose keeps a boat inside the world', () => {
  const world = new World();
  const p = world.addPlayer();
  world.setPose(p.id, { x: 1e6, z: 0, yaw: 0 });
  assert.ok(Math.hypot(p.boat.pos[0] - WORLD_CENTER[0], p.boat.pos[2] - WORLD_CENTER[1]) <= WORLD_RADIUS);
});

test('a restored pose survives into the next snapshot', () => {
  const world = new World();
  const p = world.addPlayer();
  world.setPose(p.id, { x: 30, z: 40, yaw: 0 });
  const snap = world.snapshot();
  const me = snap.players.find((q) => q.id === p.id)!;
  assert.equal(me.boat.x, 30);
  assert.equal(me.boat.z, 40);
});
