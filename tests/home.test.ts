import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldCollision, worldDocks } from '../shared/city';
import { FIRST_START } from '../shared/home';
import { berthPoint as firstBerth } from '../shared/docks';
import { FLOORS, FIRE, HOME_GATE, atHome, blocked, boardingSpot, groundAt, homeBerth, homeWalls, indoors, toHome, toWorld, walk, type Walker } from '../shared/home';
import { ISLANDS } from '../shared/islands';
import { collideBoat, createBoat, type Body } from '../shared/boat';
import { navGrid } from '../shared/race';
import { worldCollision } from '../shared/city';
import { HULLS, hasRoof, newRig, parkedOf, powerOf, readRig, takeOut, type HullKey } from '../shared/rig';

const hulls = Object.keys(HULLS) as HullKey[];
/** Walk to each point in turn, as a player steering at it would. */
function follow(w: Walker, route: [number, number][]): void {
  for (const [u, v] of route) {
    for (let i = 0; i < 2000 && Math.hypot(u - w.u, v - w.v) > 0.15; i++) {
      const d = Math.hypot(u - w.u, v - w.v);
      walk(w, ((u - w.u) / d) * 0.04, ((v - w.v) / d) * 0.04);
    }
    assert.ok(Math.hypot(u - w.u, v - w.v) <= 0.15, `stuck at ${w.u.toFixed(1)}, ${w.v.toFixed(1)} on the way to ${u}, ${v}`);
  }
}

test('one can walk from the jetty through both rooms to the fire on the islet', () => {
  const w = boardingSpot('plank');
  follow(w, [[0, 21], [0, 17], [0, 14], [0, 12]]);
  assert.ok(indoors(w.u, w.v));
  follow(w, [[0.9, 9.3], [2.6, 9.3], [0, 9.3], [0, 5], [0, -2], [0, FIRE.v + 2]]);
  assert.ok(w.y < 1.1 && w.y > 0.5, `on the ground, at ${w.y}`);
});

test('the kitchen wing opens on the living room and on the back of the deck, and the sun deck is walked to', () => {
  const w: Walker = { u: 0, v: 9.3, y: FLOORS.deck.y0 };
  follow(w, [[-2, 8.2], [-5.5, 8.2], [-6.1, 7], [-6.1, 5]]);
  assert.ok(indoors(-7, 8) && !indoors(-7, 13));
  Object.assign(w, { u: 0, v: 14 });
  follow(w, [[-5, 13], [-6.6, 11.6], [-9.8, 11.4]]);
});

test('nobody walks through walls, off the deck or into the river', () => {
  const w: Walker = { u: -3.5, v: 14, y: FLOORS.deck.y0 };
  for (let i = 0; i < 200; i++) walk(w, 0, -0.05);
  assert.ok(w.v > 12.6, 'the front wall holds');
  Object.assign(w, { u: 0, v: 30, y: 1 });
  for (let i = 0; i < 200; i++) walk(w, 0.05, 0);
  assert.ok(groundAt(w.u, w.v) !== null && w.u <= FLOORS.jetty.u1);
  assert.deepEqual(toHome(...toWorld(3, 8)).map((x) => Math.round(x * 1e6) / 1e6), [3, 8]);
});

test('every boat has a berth: clear of the others, the islands and the jetty, and beside where one boards', () => {
  const bodies = hulls.map((k): Body => {
    const { x, z, yaw } = homeBerth(k);
    return Object.assign(createBoat([x, 0, z], yaw), { hull: HULLS[k].shape });
  });
  for (const [i, a] of bodies.entries()) {
    const spot = boardingSpot(hulls[i]);
    assert.ok(!blocked(spot.u, spot.v) && groundAt(spot.u, spot.v) !== null);
    assert.ok(atHome(a.pos[0], a.pos[2], 0), hulls[i]);
    for (const isle of ISLANDS) assert.ok(Math.hypot(isle.x - a.pos[0], isle.z - a.pos[2]) > isle.r + 1);
    for (const [j, b] of bodies.entries()) if (j > i) assert.ok(!collideBoat(structuredClone(a), structuredClone(b)), `${hulls[i]} and ${hulls[j]} touch`);
  }
  assert.ok(homeWalls().length);
});

test('the way home is open water', () => {
  const { colliders, walls } = worldCollision();
  const grid = navGrid({ pillars: colliders, walls });
  assert.ok(grid);
  for (const p of colliders) assert.ok(Math.hypot(p.x - HOME_GATE.x, p.z - HOME_GATE.z) > p.r + 8);
  for (const { x1, z1, x2, z2, r } of walls) {
    const [dx, dz] = [x2 - x1, z2 - z1];
    const t = Math.max(0, Math.min(1, ((HOME_GATE.x - x1) * dx + (HOME_GATE.z - z1) * dz) / (dx * dx + dz * dz || 1)));
    assert.ok(Math.hypot(HOME_GATE.x - x1 - dx * t, HOME_GATE.z - z1 - dz * t) > r + 7.5);
  }
});

test('changing boats keeps each as she was left, across a save', () => {
  const rig = newRig();
  takeOut(rig, 'tourist');
  assert.equal(rig.boat, 'plank', 'not hers yet');
  rig.owned.push('tourist', 'regatta');
  Object.assign(rig, { fuel: 7, hull: 55 });
  rig.style.words = 'SATU';
  takeOut(rig, 'tourist');
  assert.deepEqual([rig.fuel, rig.hull, rig.style.words], [40, 100, '']);
  assert.ok(hasRoof(rig));
  const back = readRig(JSON.parse(JSON.stringify(rig)));
  assert.equal(parkedOf(back, 'plank').hull, 55);
  takeOut(back, 'plank');
  assert.deepEqual([back.fuel, back.hull, back.style.words], [7, 55, 'SATU']);
  takeOut(back, 'regatta');
  assert.equal(powerOf(back), HULLS.regatta.paddled);
  const odd = readRig({ owned: ['speed'], boat: 'speed', parked: { racer: { fuel: 3 }, plank: { fuel: 'x', engine: 'jet' }, __proto__: 1 } });
  assert.deepEqual(Object.keys(odd.parked), ['plank'], 'only boats she owns');
  assert.equal(odd.parked.plank!.engine, 'outboard60');
});

test("a new player has open water from their start to the first fare's stairs", () => {
  const dock = worldDocks().find((d) => d.name === FIRST_START.stairs)!;
  const [bx, , bz] = firstBerth(dock);
  const { colliders, walls } = worldCollision();
  const [dx, dz] = [bx - FIRST_START.x, bz - FIRST_START.z];
  const len = Math.hypot(dx, dz);
  for (let d = 0; d <= len - 4; d += 2) {
    const [x, z] = [FIRST_START.x + (dx * d) / len, FIRST_START.z + (dz * d) / len];
    assert.ok(!colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 2), `something in the water ${d} m out`);
    for (const w of walls) {
      const [wx, wz] = [w.x2 - w.x1, w.z2 - w.z1];
      const k = Math.max(0, Math.min(1, ((x - w.x1) * wx + (z - w.z1) * wz) / (wx * wx + wz * wz || 1)));
      assert.ok(Math.hypot(w.x1 + wx * k - x, w.z1 + wz * k - z) >= w.r + 2, `a wall ${d} m out`);
    }
  }
});
