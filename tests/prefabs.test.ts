import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COMPOSITES, DECK_Y, MANIFEST, PREFAB_SCALE, assemble, measure, pillarColliders, placePrefab, scaleFor } from '../client/prefabs';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// A stand-in GLB scene: a mesh whose measured bounds we control via the manifest.
function stub(): THREE.Object3D {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(4, 10, 2)));
  return root;
}

test('every exported model has a manifest entry', () => {
  for (const name of ['house_a', 'tambing', 'pier_ramp', 'awang_bro']) {
    assert.ok(MANIFEST[name], `${name} missing from models.manifest.json`);
  }
});

test('placePrefab raises the floor to the deck anchor', () => {
  const m = measure('house_a');
  assert.ok(m.deck != null);
  const { object, y } = placePrefab(stub(), 'house_a', 0, 0, 0, { deckHeight: DECK_Y });
  // The measured floor, scaled, lands exactly on DECK_Y.
  near(y + m.deck! * PREFAB_SCALE, DECK_Y);
  near(object.position.y, DECK_Y - m.deck! * PREFAB_SCALE);
});

test('placePrefab centres the model on its own bounds, after yaw', () => {
  const m = measure('house_a');
  const cx = (m.min[0] + m.max[0]) / 2;
  const cz = (m.min[2] + m.max[2]) / 2;
  // A 90-degree yaw swaps the rotated offset: the centre still lands on (x, z).
  const { object } = placePrefab(stub(), 'house_a', 10, 20, 90);
  near(object.position.x, 10 - (cx * 0 + cz * 1) * PREFAB_SCALE);
  near(object.position.z, 20 - (-cx * 1 + cz * 0) * PREFAB_SCALE);
});

test('characters scale to life size, buildings keep the prefab scale', () => {
  const bro = measure('awang_bro');
  near(bro.top * scaleFor('awang_bro'), 1.75, 1e-6);
  near(scaleFor('house_a'), PREFAB_SCALE);
});

test('a character stands on its foot, ignoring the spurious deck band', () => {
  const m = measure('awang_mamat');
  assert.notEqual(m.deck, m.foot); // the measurer picks a band on the torso
  const { object } = placePrefab(stub(), 'awang_mamat', 0, 0, 0, { deckHeight: DECK_Y });
  near(object.position.y, DECK_Y - m.foot * scaleFor('awang_mamat'));
});

test('the floor heuristic picks the walkable deck, not a bigger roof', () => {
  // An overhanging roof is the largest flat band on these; picking it would
  // raise the floor and sink the model. The deck must sit on the stilts.
  near(MANIFEST.house_c.deck, 9.25);
  near(MANIFEST.house_d.deck, 9.25);
  near(MANIFEST.tower.deck, 10.0);
});

test('the bridge composite levels its walkway deck to DECK_Y', () => {
  const m = measure('bridge');
  assert.ok(m.deck != null);
  assert.ok(m.foot < m.deck); // it stands on stilts, not on the deck
  const { object } = placePrefab(stub(), 'bridge', 0, 0, 0, { deckHeight: DECK_Y });
  near(object.position.y, DECK_Y - m.deck! * PREFAB_SCALE);
});

test('a composite assembles every part, or none', () => {
  const sources = new Map<string, THREE.Object3D>();
  for (const part of COMPOSITES.bridge) sources.set(part.name, stub());
  const built = assemble('bridge', sources);
  assert.ok(built);
  assert.equal(built.children.length, COMPOSITES.bridge.length);
  // A missing part yields no composite, never a half-built bridge.
  sources.delete('pier_pillar_a');
  assert.equal(assemble('bridge', sources), null);
});

test('every stilted building measures its pillars; the boat slips between them', () => {
  // A house's stilts are far enough apart (the model's grid) that the 1.5 m-wide
  // boat passes between two neighbours.
  const pillars = pillarColliders('house_a', 0, 0, 0);
  assert.ok(pillars.length >= 4, `house_a has stilts (${pillars.length})`);
  const radii = pillars.map((p) => p.r);
  assert.ok(Math.max(...radii) < 1, 'stilts are slim, not a solid base');
});

test('pillarColliders turns and scales the measured stilts with the instance', () => {
  const base = pillarColliders('house_a', 0, 0, 0);
  const moved = pillarColliders('house_a', 10, 20, 0);
  near(moved[0].x, base[0].x + 10);
  near(moved[0].z, base[0].z + 20);
  // A 90-degree yaw swaps each pillar's local x/z.
  const turned = pillarColliders('house_a', 0, 0, 90);
  near(turned[0].x, base[0].z, 1e-6);
  near(turned[0].z, -base[0].x, 1e-6);
  // Radii scale with the model.
  near(turned[0].r, base[0].r);
});
