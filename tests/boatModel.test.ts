import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BASE_BOAT, HELM, LIVERIES, PARTS, SEATS, buildBoat, lines, type Slot } from '../client/boatModel';
import { HULL_RADIUS } from '../shared/boat';

const slots = Object.keys(PARTS) as Slot[];
const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => { if (c instanceof THREE.Mesh) out.push(c); });
  return out;
};

test('the drawn hull matches the physics hull: 8 m long, no wider than the collision capsule', () => {
  const hull = buildBoat().root.getObjectByName('BoatHull')!;
  const size = new THREE.Box3().setFromObject(hull).getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.z - 8) < 0.25, `length ${size.z}`);
  assert.ok(size.x / 2 <= HULL_RADIUS + 0.12, `half beam ${size.x / 2}`);
});

test('every part of every slot builds, and swapping one leaves the others alone', () => {
  const boat = buildBoat();
  for (const slot of slots) {
    const others = slots.filter((s) => s !== slot).map((s) => meshes(boat.root.getObjectByName(s)!)[0]?.uuid);
    for (const part of Object.keys(PARTS[slot])) {
      boat.fit(slot, part as never);
      const n = meshes(boat.root.getObjectByName(slot)!).length;
      assert.equal(n > 0, part !== 'none', `${slot}/${part} has ${n} meshes`);
      for (const m of meshes(boat.root)) for (const v of m.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `${slot}/${part} has a NaN vertex`);
    }
    assert.deepEqual(slots.filter((s) => s !== slot).map((s) => meshes(boat.root.getObjectByName(s)!)[0]?.uuid), others);
  }
  assert.throws(() => boat.fit('engine', 'jet' as never), /no engine part/);
});

test('the hull is painted on the outside: side faces point away from the keel line', () => {
  // A flipped winding shows the inside colour from outside (and once did).
  const g = meshes(buildBoat().root.getObjectByName('BoatHull')!)[0].geometry;
  const [p, n, c] = [g.attributes.position, g.attributes.normal, g.attributes.color];
  const band = new THREE.Color(BASE_BOAT.paint.band);
  let seen = 0;
  for (let i = 0; i < p.count; i += 3) {
    if (Math.abs(c.getX(i) - band.r) + Math.abs(c.getY(i) - band.g) + Math.abs(c.getZ(i) - band.b) > 1e-3) continue;
    const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2);
    if (Math.abs(x) < 0.3) continue;
    seen++;
    assert.ok(n.getX(i) * x > 0, `band face at x ${x / 3} faces inboard`);
  }
  assert.ok(seen > 40, `${seen} band faces`);
});

test('repaint and liveries change colours without touching the base boat', () => {
  const before = JSON.stringify(BASE_BOAT);
  const boat = buildBoat({ paint: LIVERIES[1] });
  boat.repaint({ band: '#ff00ff' });
  assert.equal(boat.options.paint.band, '#ff00ff');
  assert.equal(JSON.stringify(BASE_BOAT), before);
});

test('everyone sits inside the hull', () => {
  for (const [x, , z] of [...SEATS, HELM]) assert.ok(Math.abs(x) + 0.15 < lines((z + 4) / 8).b, `seat at (${x}, ${z})`);
});
