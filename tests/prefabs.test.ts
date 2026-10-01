import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COMPOSITES, DECK_Y, MANIFEST, PREFAB_SCALE, assemble, measure, pillarColliders, placePrefab, scaleFor, stairFor, stairWall } from '../client/prefabs';
import { BERTH_Z, STAIR_FOOT } from '../shared/docks';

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

test('the Tambing measures one stair run with a waterline low end', () => {
  const st = MANIFEST.tambing.stair;
  assert.ok(st, 'tambing has a measured stair');
  // The run climbs from the model foot up to the deck.
  assert.ok(st.loY < st.hiY);
  assert.ok(st.width > 0.5 && st.width < 4, `stair width ${st.width} is boat-sized`);
});

test('the stair low end sits at the dock berth distance', () => {
  // The berth is on the stair centreline, just out from its waterline foot, so
  // the boat ties up at the stair. The stair lo lands STAIR_FOOT out on +z.
  const s = stairFor('tambing', 0, 0, 0, DECK_Y)!;
  near(Math.abs(s.lo[1]), STAIR_FOOT, 0.75);
  // The berth must clear the stair's collision wall, hull radius 0.75 plus the
  // stair half-width, or the docked boat would sit inside the stair.
  const wallR = (MANIFEST.tambing.stair!.width / 2) * PREFAB_SCALE;
  assert.ok(BERTH_Z - STAIR_FOOT >= 0.75 + wallR - 0.05, `berth ${BERTH_Z} clears the stair wall`);
});

test('stairWall turns with the instance and carries the stair half-width', () => {
  const wall = stairWall('tambing', 0, 0, 0)!;
  assert.ok(wall, 'tambing has a stair wall');
  near(wall.r, (MANIFEST.tambing.stair!.width / 2) * PREFAB_SCALE);
  // A yaw of 90 puts the run along -x.
  const turned = stairWall('tambing', 0, 0, 90)!;
  near(turned.x1, wall.z1, 1e-6);
});

test('every stilted composite model without a stair reports none', () => {
  assert.equal(stairWall('house_a', 0, 0, 0), null);
  assert.equal(stairFor('house_a', 0, 0, 0, DECK_Y), null);
});

test('stairFor returns world ends at the waterline and near the deck', () => {
  const s = stairFor('tambing', 5, 7, 0, DECK_Y)!;
  assert.ok(s);
  // The low end is the waterline crossing; the high end is the top tread, at
  // the deck or a step below it.
  near(s.loY, 0);
  assert.ok(s.hiY > 0 && s.hiY <= DECK_Y + 1e-6, `hiY=${s.hiY}`);
});

test('the flyover bridge is a level span, ramps up, top spans, ramps down, level span', () => {
  const parts = COMPOSITES.flyover_bridge;
  const slabs = parts
    .filter((p) => p.name === 'pier_ramp')
    .sort((a, b) => a.offset[2] - b.offset[2]);
  assert.equal(slabs.length, 8, 'eight spans');
  const slope = slabs.map((s) => Math.round(s.rot?.[0] ?? 0));
  // Two level at the base, two ramps up, two level at the top, two ramps down,
  // two level at the base: 0,-30,-30,0,0,30,30,0.
  assert.deepEqual(slope, [0, -30, -30, 0, 0, 30, 30, 0]);
  const y = slabs.map((s) => Math.round(s.offset[1] * 100) / 100);
  // The low spans share the base height; the top two share the raised height.
  assert.equal(y[0], y[7], 'both base spans level');
  assert.equal(y[3], y[4], 'both top spans level');
  assert.ok(y[3] > y[0], 'the top is above the base');
  // The ramps climb continuously between the base and the top.
  assert.ok(y[1] > y[0] && y[2] > y[1] && y[3] > y[2], 'up-ramps climb');
  assert.ok(y[4] > y[5] && y[5] > y[6] && y[6] > y[7], 'down-ramps descend');
});

test('every flyover span is railed, with pillars on the base, ramps and ends', () => {
  const parts = COMPOSITES.flyover_bridge;
  const count = (n: string) => parts.filter((p) => p.name === n).length;
  assert.equal(count('pier_rail'), 16, 'two rails per span');
  assert.equal(count('pier_shield'), 32, 'two shields per rail end');
  // Base spans (2 pairs), ramps (2 pairs each, 4 ramps), plus one pillar at each
  // end of the raised top spans.
  const pillars = parts.filter((p) => p.name.startsWith('pier_pillar'));
  assert.equal(pillars.length, 14, 'base + ramp pairs, plus the two raised ends');
  // The raised top spans are clear in the middle: no pillar stands between the
  // two end pillars of the top level (|z| < 5 is the open underpass).
  const underTop = pillars.filter((p) => Math.abs(p.offset[2]) < 5);
  assert.equal(underTop.length, 0, 'the raised middle is clear for the boat');
  // Both end pillars of the top level exist, one on each side.
  const ends = pillars.filter((p) => Math.abs(p.offset[2]) > 5);
  assert.ok(ends.some((p) => p.offset[2] < 0) && ends.some((p) => p.offset[2] > 0));
});

test('the flyover is measured from its base, not its raised top', () => {
  const m = measure('flyover_bridge');
  // The whole run sits on its pillars; its base is at the waterline.
  assert.equal(m.foot, 0);
  // Levelling uses the base level, so the raised top does not sink the unit.
  assert.ok(m.deck !== null && m.deck < m.top, 'deck is the base, top is the overpass');
  // The run is longer than a single bridge span.
  assert.ok(m.max[2] - m.min[2] > 30, 'the flyover spans several bridge lengths');
});

test('boat collides with the flyover legs, not its decks or rails', () => {
  const parts = COMPOSITES.flyover_bridge;
  // Only pillars collide; a deck slab or rail overhead must not block the boat.
  const solid = parts.filter((p) => p.collide !== false);
  assert.ok(solid.every((p) => p.name.startsWith('pier_pillar')), 'only pillars collide');
  const colliders = pillarColliders('flyover_bridge', 0, 0, 0);
  // Every pillar contributes two collider ends.
  const pillars = parts.filter((p) => p.name.startsWith('pier_pillar')).length;
  assert.equal(colliders.length, pillars * 2);
});
