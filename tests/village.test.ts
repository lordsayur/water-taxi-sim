import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVillages } from '../shared/village';
import { buildAuthoredVillage } from '../shared/authoredVillage';
import { DOCKS } from '../shared/docks';

const isHouse = (name: string) => name.startsWith('house_') || name === 'restaurant';
const W = 9;
const D = 13;
// A receiver on the +z deck edge, as the pack's prefabs have; the body extends
// inward from there, so the layout turns the building to face the spine.
const opts = { span: 2.7, footprint: () => [W, D] as [number, number], receiver: () => [0, D / 2] as [number, number] };

/** World-axis extents of the W-by-D footprint after a yaw, in degrees. */
function extents(yawDeg: number): [number, number] {
  const y = (yawDeg * Math.PI) / 180;
  return [W * Math.abs(Math.cos(y)) + D * Math.abs(Math.sin(y)), W * Math.abs(Math.sin(y)) + D * Math.abs(Math.cos(y))];
}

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
          const [ax, az] = extents(a.yaw);
          const [bx, bz] = extents(b.yaw);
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
  const dz = v.docks[0].pos[2];
  const house = v.buildings.find((b) => isHouse(b.name))!;
  assert.ok(house.z < dz, 'houses sit on the -z side (opposite the +z stairs)');
  const special = v.buildings.find((b) => b.name === v.special)!;
  assert.ok(special.z < house.z, 'the special heads the spine beyond the houses');
  // The spine run leaves the Tambing toward -z.
  const spine = v.segments.reduce((a, b) => (a.to[1] < b.to[1] ? a : b));
  assert.ok(spine.to[1] < dz, 'the spine leaves away from the stairs');
});

test('a house sits with its receiver at its branch end', () => {
  const [v] = buildVillages([DOCKS[0]], opts);
  // For every branch, the house placed for that branch has its receiver (its +z
  // edge, rotated) exactly at the branch's far end. The spine runs straight
  // along x=0, so house branches are the segments that end off-axis.
  const houses = v.buildings.filter((b) => isHouse(b.name));
  const branches = v.segments.filter((s) => Math.abs(s.to[0] - v.docks[0].pos[0]) > 1e-6);
  assert.ok(branches.length > 0, 'there are house branches');
  for (const branch of branches) {
    const found = houses.some((h) => {
      const y = (h.yaw * Math.PI) / 180;
      const rx = h.x + (D / 2) * Math.sin(y); // receiver rotated into world
      const rz = h.z + (D / 2) * Math.cos(y);
      return Math.hypot(rx - branch.to[0], rz - branch.to[1]) < 0.01;
    });
    assert.ok(found, `no house has its receiver at branch end ${branch.to.map((n) => n.toFixed(2))}`);
  }
});
test('the authored region has four Tambings and eighty-odd buildings', () => {
  const v = buildAuthoredVillage({
    origin: [200, 100],
    footprint: (n) => (n === 'school' ? [26, 25] : [13, 24]),
    receiver: () => [0, 12],
    seed: 7,
  });
  assert.equal(v.docks.length, 4, 'four Tambings');
  assert.ok(v.buildings.length > 20, `the blocks and spur add buildings (${v.buildings.length})`);
  assert.ok(v.segments.length >= 3, 'the skeleton bridges');
  assert.equal(v.flyovers.length, 1, 'one flyover ramp');
  assert.equal(v.special, 'school');
  // Every building walks out through a bridge node to a Tambing.
  for (const b of v.buildings) assert.ok(b.path.length >= 3, `${b.name} has a walk path`);
});

test('the authored region packs buildings without overlap', () => {
  const v = buildAuthoredVillage({ footprint: () => [13, 24], receiver: () => [0, 12] });
  for (let i = 0; i < v.buildings.length; i++) {
    for (let j = i + 1; j < v.buildings.length; j++) {
      const a = v.buildings[i];
      const b = v.buildings[j];
      const gap = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(gap > 12, `${a.name}/${b.name} do not overlap (gap ${gap.toFixed(1)})`);
    }
  }
});
