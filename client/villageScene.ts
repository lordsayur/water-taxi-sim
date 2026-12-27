import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VILLAGE_MANIFEST } from '../shared/villageManifest';
import { LIVERIES, boatGeometry } from './boatModel';
import { NO_REFLECT } from './ocean';
import { PAINT, farIndex, reindexed } from './solid';
import { batched, coatName, weathered } from './weather';

// Dressing for the baked village. The geometry comes from client/assets/world/village.glb
// and the collision from client/village.manifest.json (both exported from
// assets/blender/templates/game_scene.blend); this paints each house its own colour,
// weathers every surface, batches the lot, and floats the residents' boats.

// The kit's houses are all one colour in Blender; each is painted from here by where it
// stands, so it is the same for every player. Turquoise, blue and white are the river's
// favourites; roofs run to maroon, then green, blue, and bare zinc.
const WALLS = ['#6fb9b8', '#86bfd6', '#efe9da', '#8fc9ab', '#4f93b8', '#efe2ae', '#e3b3a4', '#d9d4c6', '#6d9f8b', '#b9a7cf'];
const ROOFS = ['#74282c', '#7d3034', '#2d6b57', '#74282c', '#33618f', '#8d8f8c', '#9c5a3c', '#5b6a70'];

/** Every kit material becomes its shared, weathered version; houses get their colour. */
export function dressVillage(root: THREE.Object3D): void {
  const at = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const src = o.material as THREE.MeshStandardMaterial;
    const name = coatName(src.name);
    let color = src.color;
    const home = /^(House|Kedai)/.test(o.name) || /^(House|Kedai)/.test(o.parent?.name ?? '');
    if (home && (name === 'WallPaint' || name === 'RoofTin')) {
      o.getWorldPosition(at);
      const h = Math.abs((Math.round(at.x * 3) * 73856093) ^ (Math.round(at.z * 3) * 19349663));
      color = name === 'WallPaint' ? new THREE.Color(WALLS[h % WALLS.length]) : new THREE.Color(ROOFS[(h >> 5) % ROOFS.length]);
    }
    o.material = weathered(name, color);
  });
}

/** Metres a side of the squares the village is batched in: big enough to keep draw calls
 * down, small enough that what is behind the camera is skipped. */
const BATCH = 90;

/** From this far off a square is drawn without its small pieces, and a moored boat or a tree
 * likewise; at that range they are a pixel or two. */
const FAR = 130;
/** The largest piece a far square leaves out, metres. */
const SMALL = 0.24;

/** Bake every static mesh under `root` into one mesh per kind of surface per square, each
 * with a lighter version for a distance. Collision comes from the manifest, so nothing needs
 * the individual nodes. */
export function mergeStatic(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, { material: THREE.Material; wire: boolean; parts: THREE.BufferGeometry[]; far: number[]; count: number }>();
  const squares = new Map<string, THREE.LOD>();
  const fars = new Map<THREE.BufferGeometry, number[]>(); // the kit repeats: one look at each piece
  const at = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const own = o.material as THREE.MeshStandardMaterial;
    const material = batched(own);
    const [i, j] = [Math.floor(o.getWorldPosition(at).x / BATCH), Math.floor(at.z / BATCH)];
    const mid = new THREE.Vector3((i + 0.5) * BATCH, 0, (j + 0.5) * BATCH);
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(mid.clone().negate()).multiply(toRoot).multiply(o.matrixWorld));
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, k) => k));
    const c = own.color.toArray().map((v) => Math.round(v * 65535));
    const color = new Uint16Array(n * 4);
    for (let k = 0; k < n; k++) color.set([...c, 65535], k * 4);
    g.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
    const wire = /Wire|Power/.test(o.name) || /Wire|Power/.test(o.parent?.name ?? '');
    const key = `${material.uuid}|${wire}|${i}|${j}`;
    const e = groups.get(key) ?? { material, wire, parts: [], far: [], count: 0 };
    if (!wire) {
      if (!fars.has(o.geometry)) fars.set(o.geometry, farIndex(o.geometry, SMALL));
      for (const k of fars.get(o.geometry)!) e.far.push(k + e.count);
    }
    e.parts.push(g);
    e.count += n;
    groups.set(key, e);
    if (!squares.has(`${i}|${j}`)) {
      const lod = new THREE.LOD().addLevel(new THREE.Group(), 0).addLevel(new THREE.Group(), FAR, 0.05);
      lod.position.copy(mid);
      squares.set(`${i}|${j}`, lod);
    }
  });
  root.clear(); // the kit's emptied nodes too: walking 1500 of them every frame is not free
  for (const [key, { material, wire, parts, far }] of groups) {
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    const { levels } = squares.get(key.split('|').slice(2).join('|'))!;
    for (const [k, geo] of [merged, wire ? merged : reindexed(merged, far)].entries()) {
      if (!geo.index!.count) continue;
      const m = new THREE.Mesh(geo, material);
      m.castShadow = m.receiveShadow = !wire;
      if (wire) m.layers.set(NO_REFLECT);
      levels[k].object.add(m);
    }
  }
  root.add(...squares.values());
  return groups.size;
}

/** The village as the game draws it: dressed, then batched. Returns the draw calls. */
export function prepareVillage(root: THREE.Object3D): number {
  dressVillage(root);
  return mergeStatic(root);
}

/** The residents' boats: one instanced mesh per livery, riding the waves where they are
 * tied. Call the returned function each frame with the water's height at a point, who looks, and how far off
 * boats are still worth drawing. */
export function addMoored(scene: THREE.Scene): (height: (x: number, z: number) => number, focusX: number, focusZ: number, eye: THREE.Camera, reach: number) => void {
  const near = LIVERIES.map((paint, k) => boatGeometry(paint, { canopy: k === 1 ? 'temuai' : k === 4 ? 'awning' : 'none', engine: k % 2 ? 'outboard25' : 'outboard60' }));
  const fleets = near.map((geo, k) => {
    const boats = VILLAGE_MANIFEST.moored.filter((_, i) => i % LIVERIES.length === k).map((b) => ({ ...b, m: new THREE.Matrix4(), placed: false }));
    // Full boats near by, plain ones far off; each frame deals every boat to one or the other.
    const meshes = [geo, reindexed(geo, farIndex(geo, SMALL))].map((g) => {
      const mesh = new THREE.InstancedMesh(g, PAINT, boats.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // spread over the whole map
      scene.add(mesh);
      return mesh;
    });
    return { boats, meshes };
  });
  const [q, e, p, one] = [new THREE.Quaternion(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  const [ahead, HULL] = [new THREE.Vector3(), 6];
  return (height, focusX, focusZ, eye, reach) => {
    eye.getWorldDirection(ahead);
    for (const { boats, meshes } of fleets) {
      for (const mesh of meshes) mesh.count = 0;
      for (const b of boats) {
        const off = Math.hypot(b.x - focusX, b.z - focusZ);
        // Not those lost in the haze, nor behind whoever looks.
        // ponytail: last frame's camera, and only what is behind it; upgrade path is batches culled like the trees.
        if (off > reach || (b.x - eye.position.x) * ahead.x + (b.z - eye.position.z) * ahead.z < -HULL - Math.abs(ahead.y) * eye.position.y) continue;
        // Far boats are placed once and left; nobody can see them bob.
        if (!b.placed || off < FAR) {
          const yaw = (b.yaw * Math.PI) / 180;
          const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
          const [bow, stern] = [height(b.x + dx * 3, b.z + dz * 3), height(b.x - dx * 3, b.z - dz * 3)];
          const roll = height(b.x + dz * 0.7, b.z - dx * 0.7) - height(b.x - dz * 0.7, b.z + dx * 0.7);
          e.set(-Math.atan2(bow - stern, 6), yaw, Math.atan2(roll, 1.4) * 0.5);
          b.m.compose(p.set(b.x, (bow + stern) / 2 + 0.12, b.z), q.setFromEuler(e), one);
          b.placed = true;
        }
        const mesh = meshes[off < FAR * 0.6 ? 0 : 1];
        mesh.setMatrixAt(mesh.count++, b.m);
      }
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
