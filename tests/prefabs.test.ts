import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DECK_Y, MANIFEST, PREFAB_SCALE, measure, pillarColliders, placePrefab, scaleFor, stairFor, stairWall } from '../client/prefabs';
import { BERTH_Z, STAIR_FOOT } from '../shared/docks';
import { ARCH_RISE, RAISED } from '../shared/villageManifest';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// A stand-in GLB scene: a mesh whose measured bounds we control via the manifest.
function stub(): THREE.Object3D {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(4, 10, 2)));
  return root;
}

test('every exported model has a manifest entry', () => {
  for (const name of ['house_a', 'tambing', 'bridge', 'gangway', 'masjid', 'awang_bro']) {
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

test('every kampong model shares one deck height, so gangways and verandahs meet flush', () => {
  const kit = Object.keys(MANIFEST).filter((n) => !n.startsWith('awang'));
  assert.ok(kit.length >= 20, `${kit.length} models`);
  for (const n of kit) near(MANIFEST[n].deck!, 10.05);
});

test('every building says where its walkway lands: on its front edge', () => {
  for (const n of ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_h', 'school', 'masjid', 'restaurant', 'kedai', 'bomba', 'tower', 'billboard', 'pondok']) {
    const m = measure(n);
    assert.ok(m.receiver, `${n} has no RECEIVER anchor`);
    assert.ok(m.receiver[1] > 0 && m.max[2] - m.receiver[1] < 1.2, `${n}: receiver at z ${m.receiver[1]}, front at ${m.max[2]}`);
  }
});

test('the baked bridge molecule levels its walkway deck to DECK_Y', () => {
  const m = measure('bridge');
  assert.ok(m.deck != null);
  assert.ok(m.foot < m.deck); // it stands on stilts, not on the deck
  const { object } = placePrefab(stub(), 'bridge', 0, 0, 0, { deckHeight: DECK_Y });
  near(object.position.y, DECK_Y - m.deck! * PREFAB_SCALE);
});

test('a baked molecule is an ordinary manifest entry, measured from its GLB', () => {
  // Molecules are exported like atoms, so measure() reads the manifest straight
  // through: no composite assembly, no code-side part list.
  for (const name of ['bridge', 'flyover_bridge']) {
    assert.ok(MANIFEST[name], `${name} missing from models.manifest.json`);
    assert.equal(measure(name), MANIFEST[name]);
  }
  // The bridge is one ramp on two pier legs, so it is stilted and walkable.
  assert.ok(MANIFEST.bridge.deck != null && MANIFEST.bridge.foot < MANIFEST.bridge.deck!);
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

test('the flyover rises over its own span and is measured from its base', () => {
  const m = measure('flyover_bridge');
  // The whole run sits on its pillars; its base is at the waterline.
  assert.ok(Math.abs(m.foot) < 1e-6, `foot=${m.foot}`);
  // Levelling uses the base level, so the raised top does not sink the unit.
  assert.ok(m.deck !== null && m.deck < m.top, 'deck is the base, top is the overpass');
  // The run is longer than a single bridge span.
  assert.ok(m.max[2] - m.min[2] > 30, 'the flyover spans several bridge lengths');
});

test('the flyover underpass is clear: every collider is a leg off the middle', () => {
  const m = measure('flyover_bridge');
  // Authored `_Col` legs, two per pillar (the pier's two stilts).
  assert.ok(m.pillars.length > 0, 'the flyover has collider legs');
  // The raised middle (|z| < 5) is open, so the boat passes under the overpass.
  const underTop = m.pillars.filter((p) => Math.abs(p.z) < 5);
  assert.equal(underTop.length, 0, 'the raised middle is clear for the boat');
  // Legs stand on both sides, so the run is supported at both ends.
  assert.ok(m.pillars.some((p) => p.z < 0) && m.pillars.some((p) => p.z > 0));
});

test('a boat clears the raised spans standing up', () => {
  // Deck underside over the lane, above the waterline: the boatman and a canopy are under 2 m.
  for (const rise of [ARCH_RISE, RAISED.flyover_bridge[1][1]]) assert.ok(DECK_Y + rise - 0.8 > 2.6);
});

test('the bridge molecule is one span on two stilts, colliders from its _Col', () => {
  const m = measure('bridge');
  // Two pier legs, each contributing the kit's two stilts.
  assert.equal(m.pillars.length, 4, 'two legs, two stilts each');
  const colliders = pillarColliders('bridge', 0, 0, 0);
  assert.equal(colliders.length, m.pillars.length);
  // The ramp is walkable and stands above the water.
  assert.ok(m.deck != null && m.foot < m.deck);
});

test('the arch bridge is a humpback: level with the bridge at both ends, only bank pillars, clear underneath', () => {
  const a = measure('arch_bridge');
  assert.equal(a.deck, measure('bridge').deck, 'its ends meet the flat bridge flush');
  assert.ok(a.top > a.deck! + 2, 'the deck rises in the middle');
  assert.equal(a.pillars.length, 4, 'two stilts at each bank');
  assert.ok(a.pillars.every((p) => Math.abs(p.z) > 4), 'nothing stands in the lane');
  assert.ok(a.pillars.some((p) => p.z < 0) && a.pillars.some((p) => p.z > 0));
});
