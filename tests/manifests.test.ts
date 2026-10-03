import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MANIFEST } from '../shared/prefabs';
import { VILLAGE_MANIFEST } from '../shared/villageManifest';
import sceneJson from '../client/scene.manifest.json';

// CI guard: with no Blender in CI, the GLBs and manifests are committed
// artifacts. These checks catch a stale or partial export before it ships.

test('the model manifest is non-empty and versioned by shape', () => {
  const names = Object.keys(MANIFEST);
  assert.ok(names.length >= 20, `models.manifest.json has ${names.length} entries`);
  for (const [name, m] of Object.entries(MANIFEST)) {
    assert.ok(Number.isFinite(m.foot), `${name}.foot`);
    assert.ok(Number.isFinite(m.top), `${name}.top`);
    assert.equal(m.min.length, 3, `${name}.min`);
    assert.equal(m.max.length, 3, `${name}.max`);
    assert.ok(Array.isArray(m.pillars), `${name}.pillars`);
  }
});

test('every model the world places is in models.manifest.json', () => {
  const placed = new Set(VILLAGE_MANIFEST.instances.map((i) => i.model));
  for (const name of placed) {
    assert.ok(MANIFEST[name], `village places "${name}" but models.manifest.json has no entry`);
  }
});

test('every model a village instance names has a real GLB on disk', async () => {
  // The GLBs are git-lfs artifacts. A checkout without git-lfs leaves 131-byte
  // pointer files that are still named `*.glb`, so checking the filename alone
  // would pass while the client fails at runtime. Read the magic bytes and size.
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const dir = fileURLToPath(new URL('../client/assets/models', import.meta.url));
  for (const name of new Set(VILLAGE_MANIFEST.instances.map((i) => i.model))) {
    const path = `${dir}/${name}.glb`;
    const buf = readFileSync(path);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${path} is a git-lfs pointer, not a GLB (run \`git lfs pull\`)`);
    assert.ok(buf.byteLength > 1024, `${path} is implausibly small (${buf.byteLength} bytes)`);
  }
});

test('the scene manifest carries the environment the client applies', () => {
  assert.equal(sceneJson.version, 1);
  assert.equal(sceneJson.sun.dir.length, 3);
  assert.equal(sceneJson.hemisphere.sky.length, 3);
  assert.ok(sceneJson.camera.fov > 0 && sceneJson.camera.far > sceneJson.camera.near);
  assert.ok(sceneJson.water.size > 0 && sceneJson.water.cell > 0);
});
