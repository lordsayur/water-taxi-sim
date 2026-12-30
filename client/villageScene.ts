import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DECK_Y } from '../shared/prefabs';
import { VILLAGE_MANIFEST } from '../shared/villageManifest';
import { LIVERIES, boatGeometry } from './boatModel';
import { flagMesh, printed } from './flag';
import { NO_REFLECT } from './ocean';
import { PAINT_MANY, farIndex, reindexed } from './solid';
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
/** The same once more, for what is hardly more than an outline. */
const [FARTHER, COARSE] = [320, 0.7];

/** Something that never moves, to be batched: in the axes of what it is batched under. */
export interface Piece { geometry: THREE.BufferGeometry; material: THREE.Material; wire?: boolean; shadow?: boolean; /** Lights up after dark, so it keeps its own surface from afar. */ glow?: boolean; far?: number[]; farther?: number[] }

/** Draw the pieces of each square as one mesh per kind of surface near by and, from afar, as one mesh in `flat` for
 * everything that does not glow: draw calls are what a frame has least room for. All of them share one set of vertices. */
function drawSquares(root: THREE.Object3D, squares: Map<string, Piece[]>, size: number, flat: THREE.Material): number {
  let calls = 0;
  for (const [key, pieces] of squares) {
    const [i, j] = key.split('|').map(Number);
    const mid = new THREE.Vector3((i + 0.5) * size, 0, (j + 0.5) * size);
    for (const { geometry } of pieces) geometry.translate(-mid.x, -mid.y, -mid.z);
    const all = mergeGeometries(pieces.map((p) => p.geometry), false);
    all.computeBoundingSphere();
    // Three numbers a colour, four apart: with the fourth in use the home island's surfaces, which have none, would need other shaders.
    const { color } = all.attributes;
    if (color.itemSize === 4) all.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(color.array as Uint16Array, 4), 3, 0, true));
    // What would be the fourth is how far it gives to the wind.
    if (color.itemSize === 4) all.setAttribute('flex', new THREE.InterleavedBufferAttribute((all.attributes.color as THREE.InterleavedBufferAttribute).data as THREE.InterleavedBuffer, 1, 3, true));
    const kinds = new Map<string, Piece & { index: number[][] }>();
    const plain: number[][] = [[], []];
    let base = 0;
    for (const p of pieces) {
      const id = `${p.material.uuid}|${p.wire}`;
      if (!kinds.has(id)) kinds.set(id, { ...p, index: [[], [], []] });
      const { index } = kinds.get(id)!;
      for (const k of p.geometry.index!.array) index[0].push(k + base);
      if (!p.wire) [p.far ?? farIndex(p.geometry, SMALL), p.farther ?? farIndex(p.geometry, COARSE)].forEach((from, n) => {
        const to = p.glow ? index[n + 1] : plain[n];
        for (const k of from) to.push(k + base);
      });
      else for (const k of p.geometry.index!.array) index[1].push(k + base);
      base += p.geometry.attributes.position.count;
      p.geometry.dispose();
    }
    const lod = new THREE.LOD();
    lod.position.copy(mid);
    // Measured from the middle of the square, so its corner is added: `thin` in client/ocean.ts leaves that part alone.
    const pad = (lod.userData.pad = size * 0.7);
    [0, FAR - 45 + pad, FARTHER - 45 + pad].forEach((from, n) => {
      const level = new THREE.Group();
      const put = (index: number[], material: THREE.Material, wire = false, shadow = true) => {
        if (!index.length) return;
        const geo = reindexed(all, index);
        geo.boundingSphere = all.boundingSphere;
        const m = new THREE.Mesh(geo, material);
        m.castShadow = shadow && !wire;
        m.receiveShadow = !wire;
        if (wire) m.layers.set(NO_REFLECT);
        level.add(m);
        if (!n) calls++;
      };
      for (const { index, material, wire, shadow } of kinds.values()) put(index[n], material, wire, shadow);
      if (n) put(plain[n - 1], flat);
      lod.addLevel(level, from, 0.05);
    });
    root.add(lod);
  }
  return calls;
}

/** The square of side `size` that (x, z) is in. */
const squareOf = (x: number, z: number, size: number) => `${Math.floor(x / size)}|${Math.floor(z / size)}`;
const into = (squares: Map<string, Piece[]>, key: string, p: Piece) => { if (!squares.has(key)) squares.set(key, []); squares.get(key)!.push(p); };

/** Whole meshes, each as big as a town, cut into squares of side `size` and drawn as the village is. */
export function drawTown(root: THREE.Object3D, meshes: Piece[], size: number, flat: THREE.Material): void {
  const squares = new Map<string, Piece[]>();
  for (const { geometry: g, ...rest } of meshes) {
    const p = g.attributes.position;
    const n = g.index ? g.index.count : p.count;
    const vert = (i: number) => (g.index ? g.index.getX(i) : i);
    const cut = new Map<string, number[]>();
    for (let i = 0; i < n; i += 3) {
      const t = [vert(i), vert(i + 1), vert(i + 2)];
      const key = squareOf((p.getX(t[0]) + p.getX(t[1]) + p.getX(t[2])) / 3, (p.getZ(t[0]) + p.getZ(t[1]) + p.getZ(t[2])) / 3, size);
      if (!cut.has(key)) cut.set(key, []);
      cut.get(key)!.push(...t);
    }
    for (const [key, verts] of cut) {
      const part = new THREE.BufferGeometry();
      const spot = new Map<number, number>();
      const index = verts.map((v) => spot.get(v) ?? (spot.set(v, spot.size), spot.size - 1));
      for (const [name, a] of Object.entries(g.attributes)) {
        const to = new (a.array.constructor as new (n: number) => Float32Array)(spot.size * a.itemSize);
        let o = 0;
        for (const v of spot.keys()) for (let c = 0; c < a.itemSize; c++) to[o++] = a.array[v * a.itemSize + c];
        part.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
      }
      part.setIndex(index);
      into(squares, key, { ...rest, geometry: part });
    }
    g.dispose();
  }
  drawSquares(root, squares, size, flat);
}

/** How far a power pole gives to the wind at its top, as a share of what the middle of a wire does. */
const POLE_GIVES = 0.2;
/** How far each vertex of `o` gives to the wind (`flex`, client/weather.ts); `g` is the same where it stands. A wire goes with the
 * pole at either end of it, or with the roof at its far one. */
function flexOf(o: THREE.Mesh, g: THREE.BufferGeometry): (k: number) => number {
  const name = `${o.name} ${o.parent?.name ?? ''}`;
  const [own, at] = [o.geometry.attributes.position, g.attributes.position];
  if (/Drop.?Wire|Power.?Line/.test(name)) return (k) => {
    const u = Math.min(1, Math.abs(own.getZ(k))); // the kit's wires are 1 long
    return POLE_GIVES * (/Drop/.test(name) ? 1 - u : 1) + (1 - POLE_GIVES) * 4 * u * (1 - u);
  };
  if (/\bPole/.test(name)) return (k) => POLE_GIVES * Math.min(1, Math.max(0, (at.getY(k) - DECK_Y) / 6)) ** 2;
  return () => 0;
}

/** Bake every static mesh under `root` into squares (see drawSquares). Collision comes from the manifest, so nothing
 * needs the individual nodes. */
export function mergeStatic(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const squares = new Map<string, Piece[]>();
  const fars = new Map<THREE.BufferGeometry, [number[], number[]]>(); // the kit repeats: one look at each piece
  const at = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const own = o.material as THREE.MeshStandardMaterial;
    o.getWorldPosition(at);
    const g = o.geometry.clone().applyMatrix4(toRoot.clone().multiply(o.matrixWorld));
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, k) => k));
    const c = own.color.toArray().map((v) => Math.round(v * 65535));
    const color = new Uint16Array(n * 4);
    const flex = flexOf(o, g);
    for (let k = 0; k < n; k++) color.set([...c, Math.round(flex(k) * 65535)], k * 4);
    g.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
    if (!fars.has(o.geometry)) fars.set(o.geometry, [farIndex(o.geometry, SMALL), farIndex(o.geometry, COARSE)]);
    const [far, farther] = fars.get(o.geometry)!;
    into(squares, squareOf(at.x, at.z, BATCH), {
      geometry: g, material: batched(own), far, farther, glow: !!own.userData.glow || own.emissive.getHex() > 0,
      wire: /Wire|Power/.test(o.name) || /Wire|Power/.test(o.parent?.name ?? ''),
    });
  });
  root.clear(); // the kit's emptied nodes too: walking 1500 of them every frame is not free
  return drawSquares(root, squares, BATCH, batched(weathered('Plain', new THREE.Color())));
}

/** Take Brunei's flags (`flag` in tools/build_kampong.py: a flat yellow sheet twice as wide as high, a white band and a
 * black one just off it) from the poles of the school and the fire station, and return them as cloth (client/flag.ts). */
function unfurl(root: THREE.Object3D): THREE.Mesh[] {
  const look = printed(380, 190, (x) => {
    x.fillStyle = '#f2c41d';
    x.fillRect(0, 0, 380, 190);
    for (const [color, a, b] of [['#f4f4ee', 0, 0.32], ['#1b1b1d', 0.32, 0.56]] as const) {
      x.fillStyle = color;
      x.beginPath();
      for (const [u, v] of [[0, a], [1, a + 0.44], [1, b + 0.44], [0, b]]) x.lineTo(u * 380, v * 190);
      x.fill();
    }
  }, 0.12);
  if (!look) return [];
  root.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  const back = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !/^(School|Bomba)/.test(`${o.parent?.name}`) || coatName((o.material as THREE.Material).name) !== 'Yellow') return;
    const box = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position);
    const { min, max } = box;
    const [wide, high] = [max.x - min.x, max.y - min.y];
    if (Math.abs(wide / high - 2) > 0.05 || max.z - min.z > 0.02) return; // not a flag after all
    box.expandByScalar(0.04);
    const v = new THREE.Vector3();
    for (const part of o.parent!.children) if (part instanceof THREE.Mesh) {
      const g = part.geometry as THREE.BufferGeometry;
      const inside = (k: number) => box.containsPoint(v.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, k));
      const index = g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, k) => k);
      const kept = index.filter((_, k) => !index.slice(k - (k % 3), k - (k % 3) + 3).every(inside));
      if (kept.length < index.length) part.geometry = g.clone().setIndex(kept);
    }
    const z = (min.z + max.z) / 2;
    const cloth = flagMesh(14, 7, (i, j) => [min.x + (i / 14) * wide, max.y - (j / 7) * high - 0.1 * (i / 14) ** 2, z + 0.09 * Math.sin(i * 0.5) * Math.min(1, i / 5)], look);
    back.clone().multiply(o.matrixWorld).decompose(cloth.position, cloth.quaternion, cloth.scale);
    out.push(cloth);
  });
  return out;
}

/** The village as the game draws it: dressed, then batched. Returns the draw calls. */
export function prepareVillage(root: THREE.Object3D): number {
  const flags = unfurl(root);
  dressVillage(root);
  const calls = mergeStatic(root);
  for (const f of flags) root.add(f);
  return calls + flags.length;
}

/** The residents' boats: one instanced mesh per livery, riding the waves where they are
 * tied. Call the returned function each frame with the water's height at a point, who looks, and how far off
 * boats are still worth drawing. */
export function addMoored(scene: THREE.Scene): (height: (x: number, z: number) => number, focusX: number, focusZ: number, eye: THREE.Camera, reach: number) => void {
  const near = LIVERIES.map((paint, k) => boatGeometry(paint, { canopy: k === 1 ? 'temuai' : k === 4 ? 'awning' : 'none', engine: k % 2 ? 'outboard25' : 'outboard60' }));
  const fleets = near.map((geo, k) => {
    const boats = VILLAGE_MANIFEST.moored.filter((_, i) => i % LIVERIES.length === k).map((b) => ({ ...b, m: new THREE.Matrix4(), placed: false }));
    // Full boats near by, plain ones far off; each frame deals every boat to one or the other.
    const meshes = [geo, reindexed(geo, farIndex(geo, SMALL)), reindexed(geo, farIndex(geo, COARSE))].map((g) => {
      const mesh = new THREE.InstancedMesh(g, PAINT_MANY, boats.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // spread over the whole map
      scene.add(mesh);
      return mesh;
    });
    return { boats, meshes };
  });
  const [q, e, p, one] = [new THREE.Quaternion(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  const [sight, view, ball] = [new THREE.Frustum(), new THREE.Matrix4(), new THREE.Sphere(new THREE.Vector3(), 10)];
  return (height, focusX, focusZ, eye, reach) => {
    sight.setFromProjectionMatrix(view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    for (const { boats, meshes } of fleets) {
      for (const mesh of meshes) mesh.count = 0;
      for (const b of boats) {
        const off = Math.hypot(b.x - focusX, b.z - focusZ);
        // Not those lost in the haze, nor out of sight. It is last frame's camera, so the balls are generous.
        ball.center.set(b.x, 0, b.z);
        if (off > reach || !sight.intersectsSphere(ball)) continue;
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
        const mesh = meshes[off < FAR * 0.6 ? 0 : off < FARTHER * 0.6 ? 1 : 2];
        mesh.setMatrixAt(mesh.count++, b.m);
      }
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
