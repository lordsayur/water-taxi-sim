import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VILLAGE_MANIFEST } from '../shared/villageManifest';
import { LIVERIES, boatGeometry } from './boatModel';
import { NO_REFLECT } from './ocean';
import { PAINT } from './solid';
import { coatName, weathered } from './weather';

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

/** Bake every static mesh under `root` into one mesh per material per square. Collision
 * comes from the manifest, so nothing needs the individual nodes. */
export function mergeStatic(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, { material: THREE.Material; wire: boolean; parts: THREE.BufferGeometry[] }>();
  const gone: THREE.Mesh[] = [];
  const at = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const material = o.material as THREE.Material;
    const g = o.geometry.clone().applyMatrix4(toRoot.clone().multiply(o.matrixWorld));
    g.deleteAttribute('uv');
    const wire = /Wire|Power/.test(o.name) || /Wire|Power/.test(o.parent?.name ?? '');
    o.getWorldPosition(at);
    const key = `${material.uuid}|${wire}|${Math.floor(at.x / BATCH)}|${Math.floor(at.z / BATCH)}|${g.index ? 'i' : 'n'}|${Object.keys(g.attributes).sort()}`;
    const e = groups.get(key) ?? { material, wire, parts: [] };
    e.parts.push(g);
    groups.set(key, e);
    gone.push(o);
  });
  for (const o of gone) o.removeFromParent();
  for (const { material, wire, parts } of groups.values()) {
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) continue;
    const m = new THREE.Mesh(merged, material);
    m.castShadow = !wire;
    m.receiveShadow = !wire;
    if (wire) m.layers.set(NO_REFLECT);
    root.add(m);
  }
  return groups.size;
}

/** The village as the game draws it: dressed, then batched. Returns the draw calls. */
export function prepareVillage(root: THREE.Object3D): number {
  dressVillage(root);
  return mergeStatic(root);
}

/** The residents' boats: one instanced mesh per livery, riding the waves where they are
 * tied. Call the returned function each frame with the water's height at a point. */
export function addMoored(scene: THREE.Scene): (height: (x: number, z: number) => number, focusX: number, focusZ: number) => void {
  const fleets = LIVERIES.map((paint, k) => {
    const boats = VILLAGE_MANIFEST.moored.filter((_, i) => i % LIVERIES.length === k);
    const mesh = new THREE.InstancedMesh(boatGeometry(paint, { canopy: k === 1 ? 'temuai' : k === 4 ? 'awning' : 'none', engine: k % 2 ? 'outboard25' : 'outboard60' }), PAINT, boats.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // spread over the whole map
    scene.add(mesh);
    return { boats, mesh, placed: false };
  });
  const [m, q, e, p, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  return (height, focusX, focusZ) => {
    for (const f of fleets) {
      let touched = false;
      f.boats.forEach((b, i) => {
        // Far boats are placed once and left; nobody can see them bob.
        if (f.placed && Math.hypot(b.x - focusX, b.z - focusZ) > 130) return;
        const yaw = (b.yaw * Math.PI) / 180;
        const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
        const [bow, stern] = [height(b.x + dx * 3, b.z + dz * 3), height(b.x - dx * 3, b.z - dz * 3)];
        const roll = height(b.x + dz * 0.7, b.z - dx * 0.7) - height(b.x - dz * 0.7, b.z + dx * 0.7);
        e.set(-Math.atan2(bow - stern, 6), yaw, Math.atan2(roll, 1.4) * 0.5);
        f.mesh.setMatrixAt(i, m.compose(p.set(b.x, (bow + stern) / 2 + 0.12, b.z), q.setFromEuler(e), one));
        touched = true;
      });
      f.placed = true;
      if (touched) f.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
