import assert from 'node:assert/strict';
import test from 'node:test';
import { PARK, YAYASAN, worldDocks } from '../shared/city';
import { walk, type Walker } from '../shared/home';
import { CANALS, KEDAYAN } from '../shared/islands';
import { DECK_Y } from '../shared/prefabs';
import { TOWN, atLanding, landingAt, townGround, viewRoom } from '../shared/town';
import { VILLAGE_MANIFEST, doorOf, villageLayouts } from '../shared/villageManifest';

/** Everywhere one can walk to from `from`, half a metre at a time, by the game's own steps. */
function roam(from: Walker): Map<string, Walker> {
  const key = (w: Walker) => `${Math.round(w.u * 2)},${Math.round(w.v * 2)}`;
  const seen = new Map([[key(from), from]]);
  const todo = [from];
  for (const w of todo) for (const [du, dv] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
    const n = { ...w };
    if (seen.has(key({ ...w, u: w.u + 2 * du, v: w.v + 2 * dv }))) continue;
    if (walk(n, du, dv, TOWN) + walk(n, du, dv, TOWN) < 0.4 || seen.has(key(n))) continue;
    seen.set(key(n), n);
    todo.push(n);
  }
  return seen;
}
const docks = worldDocks();
const near = (seen: Map<string, Walker>, x: number, z: number, r: number) => [...seen.values()].some((w) => Math.hypot(w.u - x, w.v - z) < r);

test('from every village stair one can walk to the doors customers come from, and back aboard', () => {
  const layouts = villageLayouts();
  for (const i of VILLAGE_MANIFEST.docks.keys()) {
    const at = landingAt(i)!;
    assert.ok(!atLanding(at, at.start) && townGround(at.start.u, at.start.v) === DECK_Y, docks[i].name);
    const seen = roam(at.start);
    assert.ok([...seen.values()].some((w) => atLanding(at, w) && w.y < 1), `${docks[i].name}: down the steps`);
    const doors = layouts[i].buildings.map((b) => b.path[1]);
    const far = doors.filter(([x, z]) => !near(seen, x, z, 2.6));
    assert.ok(doors.length && !far.length, `${docks[i].name}: ${far.length} of ${doors.length} doors out of reach`);
    for (const w of seen.values()) assert.ok(w.y > 0.2 && w.y < DECK_Y + 4.1);
  }
  assert.ok(doorOf(VILLAGE_MANIFEST.buildings[0]));
});

test('the whole city front is one walk, over the bridges, with nobody in the canal or in a wall', () => {
  const city = docks.flatMap((d, i) => (d.land ? [i] : []));
  const seen = roam(landingAt(city[0], 9)!.start);
  for (const i of city) assert.ok([...seen.values()].some((w) => atLanding(landingAt(i)!, w)), docks[i].name);
  assert.ok(near(seen, YAYASAN.x1, YAYASAN.z, 1), 'through the court towards the mosque');
  assert.ok(near(seen, PARK.x, PARK.z, 2) && near(seen, -310, KEDAYAN.z1 + 20, 2), 'round the eco corridor and over its bridge');
  for (const w of seen.values()) {
    assert.ok(!TOWN.blocked(w.u, w.v, w.y));
    if (w.u < -300 && CANALS.some((c) => w.u > c.x1 && w.v > c.z0 && w.v < c.z1)) assert.ok(w.y > DECK_Y + 2 || w.y < DECK_Y, `in the canal at ${w.u}, ${w.v}`);
  }
});

test('the view comes in rather than stand inside a house', () => {
  const b = VILLAGE_MANIFEST.buildings.find((h) => h.name === 'house_a')!;
  const [x, z] = doorOf(b);
  const away = Math.atan2(x - b.x, z - b.z); // looking away from the house, with the house behind
  assert.ok(viewRoom(x, z, away, 12) < 9);
  assert.equal(viewRoom(0, 40, 0, 4.6), 4.6, 'open water');
});
