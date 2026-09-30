import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collidePillars, collideWalls, createBoat, horizontalSpeed } from '../shared/boat';

test('a boat driving straight at a pillar is stopped and pushed clear', () => {
  const boat = createBoat([0, 0, 0]);
  boat.vel = [0, 0, 4];
  // The hull capsule runs z = -4 .. 3.6 (bow at +z), radius 0.75; a pillar just
  // ahead of the bow is overlapped and must be pushed out of.
  const pillar = { x: 0, z: 4.5, r: 0.5 };
  const hits = collidePillars(boat, [pillar]);
  assert.equal(hits, 1, 'the bow capsule overlaps the pillar');
  const d = Math.hypot(boat.pos[0] - pillar.x, boat.pos[2] - pillar.z);
  assert.ok(d >= 0.75 + 0.5 - 1e-6, `pushed clear of the pillar (d=${d.toFixed(2)})`);
  assert.ok(boat.vel[2] <= 0, `velocity reflected, not tunnelled (vz=${boat.vel[2].toFixed(2)})`);
});

test('a boat between two stilts passes through without a hit', () => {
  const boat = createBoat([0, 0, 0]);
  boat.vel = [0, 0, 4];
  // Two pillars 5 m apart on x, boat threaded up the middle at z=-3.
  const pillars = [
    { x: -2.5, z: -3, r: 0.5 },
    { x: 2.5, z: -3, r: 0.5 },
  ];
  const hits = collidePillars(boat, pillars);
  assert.equal(hits, 0, 'the gap is wide enough to slip between the stilts');
  assert.ok(boat.pos[0] === 0 && boat.pos[2] === 0, 'untouched');
});

test('a glancing hit adds a little spin', () => {
  const boat = createBoat([0, 0, 0]);
  boat.vel = [0, 0, 4];
  // A pillar off the bow's starboard side: the push is lateral, so the hull
  // turns as well as slowing.
  collidePillars(boat, [{ x: 0.6, z: 4.1, r: 0.5 }]);
  assert.notEqual(boat.omega[1], 0, 'the hull turned off the pillar');
});

test('the hull capsule follows the boat heading', () => {
  // Yaw the boat 90 degrees; the bow now faces +x, so a pillar off to +x is hit
  // while the same pillar ahead of the original (+z) bearing is clear.
  const boat = createBoat([0, 0, 0], Math.PI / 2);
  boat.vel = [4, 0, 0];
  assert.equal(collidePillars(boat, [{ x: 4.5, z: 0, r: 0.5 }]), 1, 'bow hits the +x pillar');
  const clear = createBoat([0, 0, 0], Math.PI / 2);
  assert.equal(collidePillars(clear, [{ x: 0, z: 4.5, r: 0.5 }]), 0, 'nothing at the old +z bearing');
});

test('no pillars, no work', () => {
  const boat = createBoat([0, 0, 0]);
  boat.vel = [1, 0, 1];
  const before = horizontalSpeed(boat);
  assert.equal(collidePillars(boat, []), 0);
  assert.equal(horizontalSpeed(boat), before);
});

test('a boat driving into a stair wall is stopped and pushed clear', () => {
  const boat = createBoat([0, 0, 0]);
  boat.vel = [0, 0, 4];
  // A wall across the bow (the stair's inclined rectangle) with 0.65 m half
  // thickness. The hull must stop a hull radius + half-thickness short of it.
  const wall = { x1: -2, z1: 4.5, x2: 2, z2: 4.5, r: 0.65 };
  const hits = collideWalls(boat, [wall]);
  assert.equal(hits, 1);
  assert.ok(boat.pos[2] < 4.5, `stopped short of the wall (z=${boat.pos[2].toFixed(2)})`);
  assert.ok(boat.vel[2] <= 0, 'velocity reflected, not tunnelled');
});

test('a wall held well off the hull leaves the boat alone', () => {
  const boat = createBoat([0, 0, 0]);
  boat.vel = [0, 0, 4];
  assert.equal(collideWalls(boat, [{ x1: -2, z1: 12, x2: 2, z2: 12, r: 0.65 }]), 0);
  assert.equal(boat.pos[2], 0);
});