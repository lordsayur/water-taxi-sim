import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVillages } from '../client/village';
import { DOCKS } from '../shared/docks';

const isHouse = (name: string) => name.startsWith('house_') || name === 'restaurant';
const footprint: [number, number] = [9, 13];
const opts = { span: 2.7, footprint: () => footprint };

test('one village per dock, each with its own signature building', () => {
  const villages = buildVillages(DOCKS, opts);
  assert.equal(villages.length, DOCKS.length);
  assert.deepEqual(villages.map((v) => v.special), ['tower', 'school', 'billboard']);
  for (const v of villages) {
    assert.equal(v.buildings.filter((b) => b.name === v.special).length, 1, 'exactly one special');
  }
});

test('each village has 10-15 houses, none of them a special', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const v of buildVillages(DOCKS, { ...opts, seed })) {
      const houses = v.buildings.filter((b) => isHouse(b.name));
      assert.ok(houses.length >= 10 && houses.length <= 15, `houses=${houses.length} (seed ${seed})`);
      assert.equal(v.buildings.length, houses.length + 1, 'only the special is not a house');
    }
  }
});

test('houses never overlap', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const v of buildVillages(DOCKS, { ...opts, seed })) {
      for (let i = 0; i < v.buildings.length; i++) {
        for (let j = i + 1; j < v.buildings.length; j++) {
          const a = v.buildings[i];
          const b = v.buildings[j];
          const [ax, az] = footprint;
          const [bx, bz] = footprint;
          const gapX = Math.abs(a.x - b.x) - (ax + bx) / 2;
          const gapZ = Math.abs(a.z - b.z) - (az + bz) / 2;
          // Overlapping only if BOTH axes overlap; a gap on either axis is clear.
          const overlap = gapX < 0 && gapZ < 0;
          assert.ok(!overlap, `${a.name} overlaps ${b.name} at rows ${i}/${j} (seed ${seed})`);
        }
      }
    }
  }
});

test('each house is reached by a single bridge off the spine', () => {
  const [v] = buildVillages([DOCKS[0]], opts);
  const houses = v.buildings.filter((b) => isHouse(b.name));
  // One branch bridge per house, plus the one spine run.
  assert.equal(v.segments.length, houses.length + 1, 'one bridge per house plus the spine');
  for (const s of v.segments) {
    assert.ok(Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) > 1e-6, 'no zero-length bridge');
  }
});

test('the spine runs opposite the Tambing stairs', () => {
  const [v] = buildVillages([DOCKS[0]], opts); // yaw 0: world axes
  const dz = v.dock.pos[2];
  const house = v.buildings.find((b) => isHouse(b.name))!;
  assert.ok(house.z < dz, 'houses sit on the -z side (opposite the +z stairs)');
  const special = v.buildings.find((b) => b.name === v.special)!;
  assert.ok(special.z < house.z, 'the special heads the spine beyond the houses');
  // The spine run leaves the Tambing toward -z.
  const spine = v.segments.reduce((a, b) => (a.to[1] < b.to[1] ? a : b));
  assert.ok(spine.to[1] < dz, 'the spine leaves away from the stairs');
});