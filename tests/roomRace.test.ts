import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room, GATHER } from '../shared/room';
import { readMessage, type RaceState } from '../shared/net';
import { COUNTDOWN, COURSES, gridSlot } from '../shared/race';
import { HULLS, lookOf, newRig } from '../shared/rig';

/** A room whose clock the test turns. */
function open(n: number) {
  const real = performance.now;
  let now = 0;
  performance.now = () => now;
  const room = new Room(8, true);
  const seen: (RaceState | null)[] = [];
  const seats = Array.from({ length: n }, (_, i) => room.join((type, data) => {
    if (i === n - 1 && type === 'race') seen.push(structuredClone(data) as RaceState | null);
  })!);
  const run = (sec: number, each?: () => void) => {
    for (let k = 0; k < sec * 20; k++) {
      now += 50;
      each?.();
      room.tick();
    }
  };
  return { room, seats, seen, run, state: () => seen[seen.length - 1], close: () => { performance.now = real; } };
}

test('a race in a friends room: called by the host, joined, started together and timed by the room', () => {
  const { room, seats: [host, guest, other], run, state, close } = open(3);
  try {
    const boat = (id: number) => room.world.players.get(id)!.boat;
    for (const s of [host, guest, other]) s.receive('look', lookOf(newRig()));
    guest.receive('race', { course: 4 });
    assert.equal(state(), undefined, 'only the host may call one');
    host.receive('race', { course: 99 });
    assert.equal(state(), undefined);
    host.receive('race', { course: 4 });
    guest.receive('enter', true);
    assert.deepEqual(state()!.racers.map((r) => r[0]), [host.id, guest.id]);
    assert.equal(state()!.go, null);

    run(GATHER + 0.5);
    const { go } = state()!;
    assert.ok(go !== null, 'lined up when the time was out');
    const course = COURSES[4];
    [host, guest].forEach((s, i) => {
      const slot = gridSlot(course, i);
      assert.ok(Math.hypot(boat(s.id).pos[0] - slot.x, boat(s.id).pos[2] - slot.z) < 1.5);
      assert.equal(boat(s.id).hull, HULLS.regatta.shape, 'in the boat of the course');
    });
    assert.notEqual(boat(other.id).hull, HULLS.regatta.shape);
    // A late look must not swap the lent boat, nor may a racer jump ahead.
    guest.receive('look', lookOf(newRig()));
    guest.receive('spawn', { x: -236, z: -120, yaw: Math.PI });
    guest.receive('enter', true);
    assert.equal(boat(guest.id).hull, HULLS.regatta.shape);
    assert.ok(boat(guest.id).pos[2] > 100);

    host.receive('input', { throttle: 1, steer: 0 });
    const from = boat(host.id).pos[2];
    run(COUNTDOWN - 1);
    assert.ok(Math.abs(boat(host.id).pos[2] - from) < 1.5, 'held until the signal');
    const heading = (id: number) => {
      const { q, pos } = boat(id);
      const yaw = Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] ** 2 + q[0] ** 2));
      const want = Math.PI + (pos[0] - gridSlot(course, 0).x) * 0.02;
      return Math.max(-1, Math.min(1, 2 * Math.atan2(Math.sin(yaw - want), Math.cos(yaw - want))));
    };
    run(75, () => host.receive('input', { throttle: 1, steer: heading(host.id) }));
    const [first, second] = state()!.racers;
    console.log(`regatta in a room: ${first[2]?.toFixed(1)} s flat out`);
    assert.ok(first[2]! > 20 && first[2]! < 75);
    assert.equal(second[2], null);
    guest.leave();
    run(3);
    assert.equal(state(), null, 'over once everyone left in it is home');
    assert.notEqual(boat(host.id).hull, HULLS.regatta.shape, 'back in their own boat');
  } finally {
    close();
  }
});

test('the server takes no calls to race, and a host is not believed about nonsense', () => {
  const room = new Room(8);
  let told = false;
  const seat = room.join((type) => { told ||= type === 'race'; })!;
  seat.receive('race', { course: 0 });
  assert.equal(told, false);
  const good = { course: 0, closes: 1, go: null, racers: [[1, 0, null]] };
  assert.deepEqual(readMessage('race', good), ['race', good]);
  assert.deepEqual(readMessage('race', null), ['race', null]);
  for (const bad of [{ ...good, course: 77 }, { ...good, go: 'now' }, { ...good, racers: [[1, 'x', null]] }, { ...good, racers: 3 }, {}]) assert.equal(readMessage('race', bad), null);
});
