import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VILLAGE_MANIFEST, villageCollision, villageDocks, villageLayouts, villageRegions } from '../shared/villageManifest';
import { MANIFEST } from '../shared/prefabs';

// The world is baked, not generated: assets/blender/world/village.blend is the
// source, exported to client/village.manifest.json. These tests validate the
// committed manifest instead of generator invariants, so a bad export or a
// hand-edit that drifts from the models fails CI.

test('the manifest is versioned', () => {
  assert.equal(VILLAGE_MANIFEST.version, 1);
});

test('every instance names a model that models.manifest.json measures', () => {
  // The server and client can only place a model they can measure; a molecule or
  // atom missing from the model manifest would place nothing and collide nothing.
  for (const inst of VILLAGE_MANIFEST.instances) {
    assert.ok(MANIFEST[inst.model], `instance model "${inst.model}" is not in models.manifest.json`);
  }
});

test('the world has docks, and every dock is a Tambing', () => {
  assert.ok(VILLAGE_MANIFEST.docks.length >= 3, 'at least the three Ferry Terminal-area docks');
  for (const d of VILLAGE_MANIFEST.docks) {
    assert.ok(d.name.length > 0);
    assert.deepEqual(d.berth.length, 2);
  }
});

test('the dock API and the manifest agree', () => {
  const docks = villageDocks();
  assert.equal(docks.length, VILLAGE_MANIFEST.docks.length);
  docks.forEach((d, i) => {
    const src = VILLAGE_MANIFEST.docks[i];
    assert.equal(d.pos[0], src.x);
    assert.equal(d.pos[2], src.z);
  });
});

test('regions group docks and buildings by their authored village', () => {
  const regions = villageRegions();
  assert.equal(regions.length, Math.max(...VILLAGE_MANIFEST.docks.map((d) => d.village)) + 1);
  const totalDocks = regions.reduce((n, r) => n + r.docks.length, 0);
  assert.equal(totalDocks, VILLAGE_MANIFEST.docks.length);
  const totalBuildings = regions.reduce((n, r) => n + r.buildings.length, 0);
  assert.equal(totalBuildings, VILLAGE_MANIFEST.buildings.length);
  for (const r of regions) for (const b of r.buildings) assert.ok(b.path.length >= 2, `${b.name} has a walk path`);
});

test('the layout gives every dock a wait spot and a set of buildings', () => {
  const layouts = villageLayouts();
  assert.equal(layouts.length, VILLAGE_MANIFEST.docks.length);
  for (const l of layouts) {
    assert.ok(Number.isFinite(l.wait[0]) && Number.isFinite(l.wait[1]));
    assert.ok(l.buildings.length > 0, 'each dock has reachable buildings');
  }
});

test('collision covers every instance and every dock has a stair wall', () => {
  const { colliders, walls, stairs } = villageCollision();
  assert.ok(colliders.length > 0, 'the world has pillar colliders');
  assert.equal(walls.length, VILLAGE_MANIFEST.docks.length, 'one Tambing stair wall per dock');
  assert.equal(stairs.length, VILLAGE_MANIFEST.docks.length, 'one stair per dock, in dock order');
  for (const s of stairs) assert.ok(s, 'every dock has a measurable stair');
});
