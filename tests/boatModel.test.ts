import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BASE_BOAT, HELM, LIVERIES, PARTS, SEATS, STICKER_ART, aboard, buildBoat, facing, lines, seatsOf, type Slot } from '../client/boatModel';
import { HULL_RADIUS } from '../shared/boat';
import { HULLS, PROPS, STICKERS, lookOf, newRig, newStyle, readRig, type HullKey, type PropKey } from '../shared/rig';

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
    // A longer hull comes with a longer tiller, so the engine is made again with it.
    const rest = slots.filter((s) => s !== slot && !(slot === 'hull' && s === 'engine'));
    const others = rest.map((s) => meshes(boat.root.getObjectByName(s)!)[0]?.uuid);
    for (const part of Object.keys(PARTS[slot])) {
      boat.fit(slot, part as never);
      const n = meshes(boat.root.getObjectByName(slot)!).length;
      assert.equal(n > 0, part !== 'none', `${slot}/${part} has ${n} meshes`);
      for (const m of meshes(boat.root)) for (const v of m.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `${slot}/${part} has a NaN vertex`);
    }
    assert.deepEqual(rest.map((s) => meshes(boat.root.getObjectByName(s)!)[0]?.uuid), others);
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

test('passengers face each other from side benches, and nobody sits in anyone else', () => {
  for (const seats of [SEATS, seatsOf('tourist')]) for (const [i, a] of seats.entries()) {
    assert.ok(Math.abs(a[0]) > 0.35, 'on a bench, not in the aisle');
    assert.ok(Math.sin(facing(a)) * a[0] < 0, 'facing inboard');
    for (const b of seats.slice(i + 1)) assert.ok(Math.abs(a[2] - b[2]) > 0.6 || (seats !== SEATS && Math.abs(a[0] - b[0]) > 1.3), 'knees clear');
  }
});

test('every prop, sticker and light can be put on her and taken off again', () => {
  const boat = buildBoat();
  const trim = () => meshes(boat.root.getObjectByName('trim')!);
  assert.equal(trim().length, 0);
  for (const k of Object.keys(PROPS) as PropKey[]) {
    boat.dress({ props: [k] });
    assert.ok(trim().length > 0, k);
    for (const m of trim()) for (const v of m.geometry.attributes.position.array) assert.ok(Number.isFinite(v), k);
  }
  boat.dress({ props: Object.keys(PROPS) as PropKey[], neon: '#22e6ff' });
  // What is painted, what is lit, neon, and the streamer: cloth moves by itself, so it cannot be one mesh with the rest.
  assert.ok(trim().length <= 4, `${trim().length} draw calls for the lot`);
  boat.dress({ props: [], neon: '' });
  assert.equal(trim().length, 0);
});

test('a style read back from storage keeps what is sound and paid for, and drops the rest', () => {
  const read = (style: unknown, owned: string[] = []) => readRig({ style, owned }).style;
  assert.deepEqual(read(undefined), newStyle());
  const s = read({ paint: { band: '#112233', seat: 'url(x)', evil: '#000000' }, words: 'x'.repeat(99), ink: 5, neon: '#22e6ff', props: ['flag', 'spot', 'cannon'] }, ['flag', 'cannon']);
  assert.deepEqual(s.paint, { band: '#112233' });
  assert.equal(s.words.length, 16);
  assert.equal(s.neon, '', 'neon was never bought');
  assert.deepEqual(s.props, ['flag']);
  assert.equal(read({ neon: '#22e6ff' }, ['neon']).neon, '#22e6ff');
});

test('each hull is as big as its physics says, seats everyone, and comes with its engine on the transom', () => {
  assert.deepEqual(Object.keys(STICKER_ART).sort(), Object.keys(STICKERS).sort());
  for (const [key, { shape, seats }] of Object.entries(HULLS) as [HullKey, (typeof HULLS)[HullKey]][]) {
    const boat = buildBoat();
    boat.wear({ ...lookOf(newRig()), boat: key, wear: 3 });
    boat.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(boat.root.getObjectByName('BoatHull')!.children[0]);
    assert.ok(Math.abs(box.max.z - box.min.z - 8 * shape.length) < 0.35, `${key} is ${box.max.z - box.min.z} m`);
    assert.ok(Math.abs(boat.engine.position.z + 4 * shape.length) < 0.1, key);
    assert.equal(seatsOf(key).length, seats);
    assert.equal(boat.crew.children.length > 0, !!HULLS[key].paddled, `${key}: a crew only where there are paddles`);
    boat.stroke(0.3, 1);
    for (const [x, , z] of [...seatsOf(key), aboard(HELM, key)]) {
      assert.ok(Math.abs(x) + 0.12 < lines((z / shape.length + 4) / 8).b * shape.beam, `${key}: seat at ${x}, ${z}`);
    }
  }
});
