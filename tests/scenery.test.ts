import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Solid } from '../client/solid';
import { drawTown } from '../client/villageScene';

const drawn = (o: THREE.Object3D): THREE.Mesh[] => { const all: THREE.Mesh[] = []; o.traverse((m) => { if (m instanceof THREE.Mesh) all.push(m); }); return all; };
const triangles = (ms: THREE.Mesh[]): number => ms.reduce((n, m) => n + m.geometry.index!.count / 3, 0);

test('a town in squares: all of it near by, one mesh besides what glows from afar, and in place', () => {
  const [wall, glass] = [new Solid(), new Solid()];
  for (const x of [-400, 30, 310]) {
    wall.box([x, 5, 20], [10, 10, 10], '#ffffff').box([x, 11, 20], [3, 0.1, 0.1], '#ffffff'); // a house and its rail
    glass.box([x, 5, 26], [2, 2, 1], '#224466');
  }
  const [a, b, flat] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
  const pieces = [{ geometry: wall.geometry(), material: a }, { geometry: glass.geometry(), material: b, glow: true }];
  const count = pieces.reduce((n, { geometry: g }) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
  const root = new THREE.Group();
  drawTown(root, pieces, 150, flat);
  root.updateMatrixWorld(true);
  const squares = root.children as THREE.LOD[];
  assert.equal(squares.length, 3);
  assert.equal(triangles(squares.flatMap((s) => drawn(s.levels[0].object))), count);
  for (const s of squares) {
    assert.deepEqual(new Set(drawn(s.levels[1].object).map((m) => m.material)), new Set([flat, b]));
    assert.ok(triangles(drawn(s.levels[1].object)) < triangles(drawn(s.levels[0].object)), 'without the rail');
    // Whoever stands in the square, corners too, sees the real thing.
    assert.ok(s.levels[1].distance > (150 * Math.SQRT2) / 2);
    const m = drawn(s.levels[0].object).find((q) => q.material === a)!;
    const v = new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, m.geometry.index!.getX(0)).applyMatrix4(m.matrixWorld);
    assert.ok([-400, 30, 310].some((x) => Math.abs(v.x - x) < 5.01) && Math.abs(v.z - 20) < 5.01);
  }
});
