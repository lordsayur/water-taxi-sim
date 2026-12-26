import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOAT, PLANK, collideBoat, collidePillars, collideWalls, conj, createBoat, horizontalSpeed, rotate, stepBody, type Body } from '../shared/boat';
import { createWake, flatWater, waterAt } from '../shared/waves';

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
test('two boats bump, exchanging momentum rather than bouncing off a rock', () => {
  // A drives forward (+z) into the SIDE of B, which sits broadside so the
  // contact normal is along z. Both must move apart, and B — the one hit — must
  // gain forward speed, not act like a fixed wall.
  const a = createBoat([0, 0, 0]);
  a.vel = [0, 0, 3];
  const b = createBoat([0, 0, 4], Math.PI / 2); // broadside: axis along x
  const hit = collideBoat(a, b);
  assert.equal(hit, true, 'A bow overlaps B side');
  assert.ok(b.pos[2] > 4, `B was pushed forward (z=${b.pos[2].toFixed(2)})`);
  assert.ok(a.pos[2] < 0, `A was pushed back (z=${a.pos[2].toFixed(2)})`);
  assert.ok(b.vel[2] > 0, `B gained forward speed (vz=${b.vel[2].toFixed(2)})`);
  assert.ok(a.vel[2] < 3, `A slowed (vz=${a.vel[2].toFixed(2)})`);
  // Equal mass: the pair's centre of mass does not drift (only a split push).
  assert.ok(Math.abs(a.pos[2] + b.pos[2] - 4) < 1e-6, 'no net translation of the pair');
});

test('distant boats do not touch', () => {
  const a = createBoat([0, 0, 0]);
  const b = createBoat([0, 0, 20]);
  assert.equal(collideBoat(a, b), false);
  assert.equal(a.pos[2], 0);
  assert.equal(b.pos[2], 20);
});

test('a broadside collision flips a boat above the speed threshold', () => {
  // A drives +x into B's side at the boat's top speed, touching for as long as they overlap,
  // as in the game. The blow lands at the rub rail, over the drag of the water, so B heels away
  // from it while A's stem climbs aboard; past ~90 degrees buoyancy cannot right her.
  const wake = createWake();
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  const a = createBoat([-4, 0, 0], Math.PI / 2);
  a.vel = [12.4, 0, 0];
  const b = createBoat([0, 0, 0]);
  assert.equal(collideBoat(a, b), true);
  let minUp = 1;
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 6; i++) {
    collideBoat(a, b);
    stepBody(PLANK.spec, a, dt, i * dt, water);
    stepBody(PLANK.spec, b, dt, i * dt, water);
    minUp = Math.min(minUp, rotate(b.q, [0, 1, 0])[1]);
  }
  assert.ok(minUp < 0, `the struck hull rolled past 90 degrees (min up=${minUp.toFixed(2)})`);
});

test('a slow broadside bump only heels, never flips', () => {
  const a = createBoat([-4, 0, 0], Math.PI / 2);
  a.vel = [3, 0, 0];
  const b = createBoat([0, 0, 0]);
  collideBoat(a, b);
  let minUp = 1;
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 6; i++) {
    stepBody(PLANK.spec, a, dt, i * dt, flatWater);
    stepBody(PLANK.spec, b, dt, i * dt, flatWater);
    minUp = Math.min(minUp, rotate(a.q, [0, 1, 0])[1], rotate(b.q, [0, 1, 0])[1]);
  }
  assert.ok(minUp > 0.5, `both stayed upright through the bump (min up=${minUp.toFixed(2)})`);
});

test('a head-on collision does not roll either boat', () => {
  // Bow-to-bow: the normal runs along each hull's centreline, so the contact
  // impulse has no roll lever and both stay level (they pitch and stop).
  const a = createBoat([0, 0, -4]);
  a.vel = [0, 0, 12.4];
  const b = createBoat([0, 0, 0]);
  collideBoat(a, b);
  let minUp = 1;
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 4; i++) {
    stepBody(PLANK.spec, a, dt, i * dt, flatWater);
    stepBody(PLANK.spec, b, dt, i * dt, flatWater);
    minUp = Math.min(minUp, rotate(a.q, [0, 1, 0])[1], rotate(b.q, [0, 1, 0])[1]);
  }
  assert.ok(minUp > 0.7, `no hull rolled over in a head-on hit (min up=${minUp.toFixed(2)})`);
});

test('a hull collision conserves linear momentum', () => {
  // The contact impulse is equal and opposite, so the pair's total momentum is
  // unchanged: the property that marks it as real contact, not a positional fudge.
  const a = createBoat([0, 0, -4], 0);
  a.vel = [1, 0, 12.4];
  const b = createBoat([0, 0, 0], Math.PI / 2);
  b.vel = [-2, 0, 1];
  const before = [a.vel[0] + b.vel[0], a.vel[1] + b.vel[1], a.vel[2] + b.vel[2]];
  assert.equal(collideBoat(a, b), true);
  const after = [a.vel[0] + b.vel[0], a.vel[1] + b.vel[1], a.vel[2] + b.vel[2]];
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(after[i] - before[i]) < 1e-9, `momentum axis ${i} conserved`);
});

test('the hull outline is convex, as the overlap test needs', () => {
  PLANK.outline.forEach((p, i) => {
    const [q, r] = [PLANK.outline[(i + 1) % PLANK.outline.length], PLANK.outline[(i + 2) % PLANK.outline.length]];
    assert.ok((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > 0, `corner ${i + 1}`);
  });
});

test('hulls touch where they are drawn: a fine bow passes where a full beam would not', () => {
  // Side by side, 1.2 m apart: bow beside bow is clear, midships beside midships is not.
  assert.equal(collideBoat(createBoat([0, 0, 0]), createBoat([1.2, 0, 7], Math.PI)), false);
  assert.equal(collideBoat(createBoat([0, 0, 0]), createBoat([1.2, 0, 0])), true);
});

test('a glancing hit scrapes: she loses way, and both boats swing', () => {
  const a = createBoat([0, 0, 0]);
  a.vel = [1.5, 0, 6];
  const b = createBoat([1.4, 0, 4]);
  const hit = { x: 0, z: 0, impact: 0 };
  assert.equal(collideBoat(a, b, hit), true);
  assert.ok(a.vel[2] < 6 && a.vel[2] > 4, `slowed, not stopped (${a.vel[2].toFixed(2)})`);
  assert.ok(b.vel[2] > 0, 'the other is dragged along');
  assert.ok(a.omega[1] !== 0 && b.omega[1] !== 0, 'both swing');
  assert.ok(hit.impact > 0.5 && hit.x > 0 && hit.x < 1.4 && hit.z > 0, `touching between them (${JSON.stringify(hit)})`);
});

test('a collision never adds energy', () => {
  const energy = (o: Body) => {
    const w = rotate(conj(o.q), o.omega);
    return (BOAT.mass * (o.vel[0] ** 2 + o.vel[1] ** 2 + o.vel[2] ** 2) + BOAT.inertia[0] * w[0] ** 2 + BOAT.inertia[1] * w[1] ** 2 + BOAT.inertia[2] * w[2] ** 2) / 2;
  };
  for (let k = 0; k < 200; k++) {
    const r = (n: number, m: number) => (((Math.sin(k * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1 * 2 * m - m;
    const [a, b] = [createBoat([0, 0, 0], r(1, 3)), createBoat([r(2, 4), 0, r(3, 4)], r(4, 3))];
    a.vel = [r(5, 10), 0, r(6, 10)];
    b.vel = [r(7, 10), 0, r(8, 10)];
    const before = energy(a) + energy(b);
    collideBoat(a, b);
    assert.ok(energy(a) + energy(b) <= before * (1 + 1e-9), `case ${k}`);
  }
});
