import * as THREE from 'three';
import { NO_REFLECT } from './ocean';
import { addCity } from './city';
import { MOSQUE, cityPalms } from '../shared/city';
import { ISLANDS, QUAY, RIPAS, RIPAS_PIERS, WORLD_CENTER, WORLD_RADIUS } from '../shared/islands';
import { buildJongBatu } from './jongBatu';
import { COCONUTS, COOP, FIRE, HOME_TREES, ISLET, blocked, ISLET_PROFILE, isletY, YARD, toWorld } from '../shared/home';
import { DECK_Y } from '../shared/prefabs';
import { TOURS } from '../shared/tours';
import { addMonkeys, type Perch } from './monkeys';
import { Solid, type V } from './solid';
import { GRASS, GREENS, lawn, leafy, sways, town } from './weather';

// Everything around the villages: the river's banks and their forested hills, the mangrove
// islets, the Omar Ali Saifuddien mosque on the city shore, and the RIPAS bridge. Built
// once, in code, deterministic; none of it moves but the monkeys (client/monkeys.ts) and what the wind bends (`sways`). What the boat can hit (islets, bridge
// piers) is sized from shared/islands.ts, so the drawing and the collision agree.

const rand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};


// --- trees -------------------------------------------------------------------

/** One round lump of a crown, smooth-shaded however few its faces. */
function lump(r: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const [p, n] = [g.attributes.position, g.attributes.normal];
  for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r);
  return g;
}

/** A mangrove: a lumpy crown on arching prop roots. Unit-ish, about 5 m tall. */
function mangroveGeometry(far = false): THREE.BufferGeometry {
  const s = new Solid();
  const r = rand(4);
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4;
    const d = k ? 1.25 : 0;
    const g = lump(1.1 + r() * 0.6, far ? k % 2 : 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 0.86 + 0.28 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3 + p.getZ(i) * 6.7 + k));
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.78, p.getZ(i) * n);
    }
    s.add(g, GREENS[k % GREENS.length], new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 3.2 + r() * 1.3, Math.sin(a) * d), true);
  }
  for (let k = 0; k < 7 && !far; k++) {
    const a = k * 0.9;
    const out = (d: number, y: number): V => [Math.cos(a) * d, y, Math.sin(a) * d];
    s.tube([out(1.4, -0.7), out(1.25, 0.1), out(0.85, 0.95), out(0.2, 1.75)], [0.045, 0.05, 0.06, 0.09], '#7d6a54', 5, 0);
  }
  s.rod([0, 1.4, 0], [0, 3, 0], 0.16, 0.12, '#7d6a54', 6);
  return s.geometry();
}

/** A clump of rainforest canopy for the far hills: crowns only, few triangles. */
function canopyGeometry(far = false): THREE.BufferGeometry {
  const s = new Solid();
  for (let k = 0; k < 4; k++) {
    const r = 1.5 + (k % 3) * 0.35;
    const g = lump(r, far ? k % 2 : 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 0.8 + 0.34 * Math.abs(Math.sin(p.getX(i) * 6.1 + p.getY(i) * 4.3 + p.getZ(i) * 5.7 + k));
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.85, p.getZ(i) * n);
    }
    s.add(g, GREENS[(k * 2 + 1) % 5], new THREE.Matrix4().makeTranslation(Math.cos(k * 2.1) * 1.7, 0.5 + (k % 2) * 0.8, Math.sin(k * 2.1) * 1.7), true);
  }
  return s.geometry();
}

/** A coconut (or nibong) palm, 9 m tall. */
function palmGeometry(far = false): THREE.BufferGeometry {
  const s = new Solid();
  const at = (k: number): V => [0.9 * (k / 5) ** 2, 1.7 * k, 0];
  s.tube([0, 1, 2, 3, 4, 5].map(at), [0.24, 0.17, 0.155, 0.14, 0.125, 0.12], '#b09d84', far ? 4 : 9, 0);
  if (!far) for (let k = 0.3; k < 5; k += 0.32) s.tube([at(k), at(k + 0.05)], [0.185 - k * 0.012, 0.18 - k * 0.012], '#8a7862', 9, 0); // old leaf scars
  const [tx, ty] = at(5);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4;
    const up = k % 2 ? 0.75 : 0.15;
    const p = (d: number): THREE.Vector3 => new THREE.Vector3(tx + Math.cos(a) * d * 3.1, ty + up * d * 1.9 - d * d * 2.2, Math.sin(a) * d * 3.1);
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    if (!far) {
      // A rib with drooping leaflets down both sides.
      const n = 15;
      s.tube([0, 0.33, 0.66, 1].map((d) => p(d).toArray() as V), [0.035, 0.028, 0.018, 0.008], '#a3b257', 4, 0);
      for (let j = 0; j < n; j++) for (const m of [-1, 1]) {
        const d = 0.1 + (0.88 * j) / n;
        const [q, q1] = [p(d), p(d + 0.045)];
        const long = 0.75 * Math.sin(Math.PI * (0.14 + 0.8 * d)) + 0.12;
        const tip = p(d + 0.1).addScaledVector(side, long * m).add(new THREE.Vector3(0, -0.42 * long, 0));
        s.quad(q.toArray() as V, q1.toArray() as V, tip.toArray() as V, tip.toArray() as V, GREENS[(k + j) % 5], true);
      }
      continue;
    }
    for (let j = 0; j < 3; j++) {
      const [q0, q1] = [p(j / 3), p((j + 1) / 3)];
      const [w0, w1] = [[0.12, 0.42, 0.36][j], [0.42, 0.36, 0.03][j]];
      for (const m of [-1, 1]) {
        const e = (q: THREE.Vector3, w: number): V => [q.x + side.x * w * m, q.y - w * 0.5, q.z + side.z * w * m];
        s.quad(q0.toArray() as V, q1.toArray() as V, e(q1, w1), e(q0, w0), GREENS[(k + 1) % 5], true);
      }
    }
  }
  if (!far) for (let k = 0; k < 4; k++) s.ball([tx + Math.cos(k * 1.7) * 0.22, ty - 0.18, Math.sin(k * 1.7) * 0.22], 0.14, '#8a7a36', [1, 1, 1], 6);
  return s.geometry();
}

interface Trees { mangrove: Tree[]; palm: Tree[]; canopy: Tree[] }
interface Tree { x: number; y: number; z: number; s: number; r: number }
const [LEAFY, RAGGED] = [leafy(false, 'tree'), leafy(true, 'tree')];

/** From this far off a batch of trees is drawn with coarser crowns. */
const FAR_TREES = 90;

const UP = new THREE.Vector3(0, 1, 0);
const poseOf = (t: Tree, m: THREE.Matrix4): THREE.Matrix4 =>
  m.compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(UP, t.r), new THREE.Vector3(t.s, t.s * (0.85 + 0.3 * ((t.r * 7) % 1)), t.s));

/** Instanced trees, in square batches so the ones behind the camera are culled. */
function plant(scene: THREE.Scene, make: (far?: boolean) => THREE.BufferGeometry, trees: Tree[], cast: boolean, near: THREE.Material = RAGGED): void {
  const [geo, farGeo] = [make(), make(true)];
  const batches = new Map<string, Tree[]>();
  for (const t of trees) {
    const k = `${Math.floor(t.x / 170)}|${Math.floor(t.z / 170)}`;
    batches.set(k, [...(batches.get(k) ?? []), t]);
  }
  const [m, tint] = [new THREE.Matrix4(), new THREE.Color()];
  for (const list of batches.values()) {
    const im = new THREE.InstancedMesh(geo, near, list.length);
    list.forEach((t, i) => {
      im.setMatrixAt(i, poseOf(t, m));
      const v = 0.8 + 0.45 * ((t.r * 13) % 1);
      im.setColorAt(i, tint.setRGB(v, v, v * 0.92));
    });
    const far = new THREE.InstancedMesh(farGeo, LEAFY, list.length);
    far.instanceMatrix = im.instanceMatrix;
    far.instanceColor = im.instanceColor;
    // The LOD measures from its own position, so it stands at the batch's middle and its
    // meshes shift back.
    im.computeBoundingSphere();
    const lod = new THREE.LOD();
    lod.position.copy(im.boundingSphere!.center);
    for (const [mesh, from] of [[im, 0], [far, FAR_TREES + im.boundingSphere!.radius]] as const) {
      mesh.castShadow = mesh.receiveShadow = cast;
      mesh.computeBoundingSphere();
      mesh.position.copy(lod.position).negate();
      lod.addLevel(mesh, from, 0.05);
    }
    scene.add(lod);
  }
}

// --- land --------------------------------------------------------------------

const BANK = WORLD_RADIUS + 14; // where the shore starts, from the world's centre
/** The city side: the mosque's direction from the world's centre, where hills give way. */
const cityAngle = Math.atan2(MOSQUE.z - WORLD_CENTER[1], MOSQUE.x - WORLD_CENTER[0]);
const cityness = (a: number) => Math.exp(-((Math.atan2(Math.sin(a - cityAngle), Math.cos(a - cityAngle)) / 0.26) ** 2));

function hillHeight(a: number, d: number): number {
  // d = metres inland. Low bank, then ridges that never repeat around the ring.
  const ridge = 34 + 17 * Math.sin(a * 3 + 1) + 13 * Math.sin(a * 7 + 2.2) + 8 * Math.sin(a * 17) + 4 * Math.sin(a * 41 + d * 0.05);
  const k = Math.min(1, Math.max(0, (d - 14) / 130));
  const h = ridge * k * k * (3 - 2 * k) + 5 * Math.sin(a * 60 + d * 0.11) * k;
  return 0.9 + h * (1 - 0.82 * cityness(a));
}

/** Whether the city's flat ground (client/city.ts) covers a point, `inset` metres in from its sides. */
const inCity = (x: number, z: number, inset = 0) => x < QUAY.x + 50 && x > QUAY.back + inset * 2 && z > QUAY.z0 + inset && z < QUAY.z1 - inset;

/** How high the land stands, 0 over the river: for whoever flies there. */
export function landHeight(x: number, z: number): number {
  if (inCity(x, z)) return x < QUAY.x ? DECK_Y : 0;
  const [dx, dz] = [x - WORLD_CENTER[0], z - WORLD_CENTER[1]];
  const d = Math.hypot(dx, dz) - BANK;
  return d < 0 ? 0 : hillHeight(Math.atan2(dz, dx), d) * (d > 200 ? 0.5 : 1);
}

function land(scene: THREE.Scene, trees: Trees): void {
  const [N, rows] = [260, [-10, 0, 8, 26, 50, 80, 115, 150, 200, 300]];
  const [pos, col, idx]: [number[], number[], number[]] = [[], [], []];
  const r = rand(21);
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    rows.forEach((d, j) => {
      let y = j === 0 ? -2.5 : j === 1 ? 0.35 : hillHeight(a, d) * (d > 200 ? 0.5 : 1);
      const rad = BANK + d + (j === 1 ? 5 * Math.sin(a * 23) + 3 * Math.sin(a * 51) : 0);
      const [x, z] = [WORLD_CENTER[0] + Math.cos(a) * rad, WORLD_CENTER[1] + Math.sin(a) * rad];
      if (inCity(x, z, 14)) y = -5; // under the city's own ground, and out of its canal
      else if (inCity(x, z)) y = Math.min(y, 1.6);
      pos.push(x, y, z);
      c.set(j < 2 ? '#5d5038' : GREENS[Math.floor(r() * 5)]).multiplyScalar(0.75 + 0.35 * r());
      col.push(c.r, c.g, c.b);
      if (i < N && j < rows.length - 1) {
        const p = i * rows.length + j;
        const q = p + rows.length;
        idx.push(p, p + 1, q, q, p + 1, q + 1);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const ground = leafy(false);
  ground.side = THREE.DoubleSide;
  scene.add(new THREE.Mesh(g, ground));

  // Rainforest: a mangrove hem at the waterline, bigger crowns up the slopes, palms between.
  const HEM = 620;
  for (let i = 0; i < 3200; i++) {
    const a = r() * Math.PI * 2;
    if (r() < cityness(a) * 0.93) continue;
    const hem = i < HEM;
    const d = hem ? 1 + r() * 8 : 8 + r() ** 1.2 * 150;
    const rad = BANK + d;
    const t = { x: WORLD_CENTER[0] + Math.cos(a) * rad, y: 0.2, z: WORLD_CENTER[1] + Math.sin(a) * rad, s: 1.1 + r() * 0.9, r: r() * 6.28 };
    if (Math.abs(t.x - RIPAS.x) < 16 || inCity(t.x, t.z, -7)) continue; // the road comes ashore here
    if (!hem) Object.assign(t, { y: hillHeight(a, d) + 0.6, s: 2 + r() * 1.9 });
    if (r() < 0.09) trees.palm.push({ ...t, y: t.y + 0.5, s: hem ? 1.1 : 1.7 });
    else (hem ? trees.mangrove : trees.canopy).push(t);
  }
}

/** Where the lawn of the home islet is worn bare, in the home's axes: the path, round the fire, the cage, the palms. */
const BARE: { a: [number, number]; b: [number, number]; r: number }[] = [
  { a: [0, -2], b: [0, FIRE.v], r: 0.95 },
  { a: [FIRE.u, FIRE.v], b: [FIRE.u, FIRE.v], r: 3.2 },
  { a: [FIRE.u, FIRE.v], b: [COOP.u, COOP.v + 2], r: 0.5 },
  { a: [COOP.u - 1, COOP.v], b: [COOP.u + 1, COOP.v], r: 1.9 },
  ...COCONUTS.map((t) => ({ a: [t.u, t.v] as [number, number], b: [t.u, t.v] as [number, number], r: 0.75 })),
];
const bareAt = (u: number, v: number) => BARE.some(({ a, b, r }) => {
  const [du, dv] = [b[0] - a[0], b[1] - a[1]];
  const k = Math.max(0, Math.min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1)));
  return Math.hypot(u - a[0] - du * k, v - a[1] - dv * k) < r + 0.15;
});
/** Clumps of long grass on that lawn, lit as the ground is so that they belong to it; gone from afar. */
function tufts(): THREE.LOD {
  const [pos, col, idx]: [number[], number[], number[]] = [[], [], []];
  const [foot, tip] = [new THREE.Color(GRASS).multiplyScalar(0.8), new THREE.Color('#a8d06a')];
  for (let i = 0; i < 9; i++) {
    const [a, out, up] = [i * 2.4, 0.1 + 0.05 * (i % 4), 0.42 - 0.035 * (i % 5)];
    const [c, s, w] = [Math.cos(a), Math.sin(a), 0.026];
    const n = pos.length / 3;
    for (const [d, y, half, k] of [[0.03, 0, w, 0], [0.03 + out * 0.35, up * 0.6, w * 0.8, 0.5], [0.03 + out, up, 0, 1]]) for (const e of half ? [-1, 1] : [0]) {
      pos.push(c * d - s * half * e, y, s * d + c * half * e);
      col.push(...foot.clone().lerp(tip, k).toArray());
    }
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const r = rand(21);
  const at: [number, number][] = [];
  for (let i = 0; i < 7000; i++) {
    const [a, d] = [r() * Math.PI * 2, YARD.r * 0.9 * Math.sqrt(r())];
    const [u, v] = [Math.cos(a) * d, YARD.v + Math.sin(a) * d];
    // In drifts, with short grass between them.
    if (Math.sin(u * 0.55 + 1) + Math.sin(v * 0.47) + Math.sin((u + v) * 0.9) * 0.6 > r() * 3 - 1.3 && !blocked(u, v, 0.1) && !bareAt(u, v)) at.push([u, v]);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  // Both sides of a blade as bright as the lawn: its normal is the ground's.
  material.onBeforeCompile = (s) => { sways(s, 'grass'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  const mesh = new THREE.InstancedMesh(g, material, at.length);
  const [m, q, size] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3()];
  const [x0, z0] = toWorld(0, YARD.v);
  at.forEach(([u, v], i) => {
    const [x, z] = toWorld(u, v);
    const k = 0.55 + 0.75 * r();
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x - x0, isletY(Math.hypot(u, v - YARD.v) / YARD.r), z - z0), q.setFromAxisAngle(UP, r() * 6.28), size.set(k, k * (0.8 + 0.4 * r()), k)));
  });
  mesh.receiveShadow = true;
  mesh.layers.set(NO_REFLECT);
  const lod = new THREE.LOD();
  lod.position.set(x0, 0, z0);
  lod.addLevel(mesh, 0).addLevel(new THREE.Object3D(), 130);
  return lod;
}

/** Islets matching the shared collision circles: a mud bank under a mangrove thicket. */
function islets(scene: THREE.Scene, trees: Trees): void {
  const s = new Solid();
  const rnd = rand(8);
  for (const isle of ISLANDS) {
    const { x, z, r } = isle;
    const up = [...ISLET_PROFILE].reverse().map(([k, y]): [number, number] => [Math.max(0.01, r * k), y]);
    s.lathe([x, 0, z], [[r * 1.04, -3], ...up], '#6b5c40', 40);
    if (isle === ISLET) {
      // The player's own: a lawn, and trees where one walks round them (shared/home.ts).
      const green = new Solid();
      green.lathe([x, 0.015, z], up.slice(2), GRASS, 40);
      const ground = green.mesh(lawn(BARE.map(({ a, b, r }) => ({ a: toWorld(...a), b: toWorld(...b), r }))));
      scene.add(ground, tufts());
      for (const t of HOME_TREES) {
        const [tx, tz] = toWorld(t.u, t.v);
        const tree = { x: tx, z: tz, s: t.s, r: t.r, y: isletY(Math.hypot(t.u, t.v - YARD.v) / YARD.r) - (t.kind === 'palm' ? 0.1 : 0.3) };
        trees[t.kind].push(tree);
      }
      continue;
    }
    const n = Math.round(r * 1.5);
    for (let k = 0; k < n; k++) {
      const a = k * 2.399963;
      const d = r * 0.92 * Math.sqrt((k + 0.5) / n);
      const t = { x: x + Math.cos(a) * d, y: 0.2, z: z + Math.sin(a) * d, s: 0.75 + rnd() * 0.65, r: rnd() * 6.28 };
      if (k % 7 === 3) trees.palm.push({ ...t, y: 0.5, s: 0.75 + rnd() * 0.4 });
      else trees.mangrove.push(t);
    }
  }
  const m = s.mesh(leafy(false));
  scene.add(m);
}

/** Where the monkeys sit: on the crowns round three islets, the side nearest to where the boats come by. */
function perches(trees: Tree[]): Perch[][] {
  const geo = mangroveGeometry();
  const ray = new THREE.Raycaster();
  const stop = TOURS.flatMap((t) => t.stops).find((s) => s.name.includes('monkeys'))!;
  return [[ISLANDS[0], stop], [ISLANDS[4], { x: 0, z: 0 }], [ISLANDS[5], { x: 200, z: 0 }]].map(([isle, from]) => {
    const crowns = trees.filter((t) => Math.hypot(t.x - isle.x, t.z - isle.z) < ISLANDS[0].r * 2).map((t) => {
      const crown = new THREE.Mesh(geo);
      poseOf(t, crown.matrixWorld);
      return { t, crown };
    });
    const off = ({ x, z }: Tree) => Math.hypot(x - from.x, z - from.z);
    return [...crowns].sort((a, b) => off(a.t) - off(b.t)).slice(0, 10).flatMap(({ t }): Perch[] => {
      const yaw = Math.atan2(from.x - t.x, from.z - t.z);
      ray.set(new THREE.Vector3(t.x + Math.sin(yaw) * 1.3 * t.s, 30, t.z + Math.cos(yaw) * 1.3 * t.s), new THREE.Vector3(0, -1, 0));
      const [hit] = ray.intersectObjects(crowns.map((c) => c.crown));
      return hit ? [{ at: hit.point, yaw }] : [];
    });
  });
}

// --- the city shore ----------------------------------------------------------

/** Omar Ali Saifuddien Mosque, seen across the water: white marble, one great gold dome,
 * the tall minaret, and the ceremonial barge in its lagoon. */
function mosque(scene: THREE.Scene): void {
  const [w, gold, trim] = ['#f3efe4', '#e0a92e', '#d8d2c2'];
  const s = new Solid();
  const g = new Solid();
  const onion = (x: number, y: number, z: number, r: number) => {
    g.lathe([x, y, z], [[r * 0.86, 0], [r, r * 0.28], [r * 1.02, r * 0.55], [r * 0.88, r * 0.95], [r * 0.55, r * 1.3], [r * 0.2, r * 1.6], [r * 0.05, r * 2.05], [0.01, r * 2.5]], gold, 24);
  };
  s.box([0, 0.2, 0], [74, 1, 60], trim);
  s.box([43, 0.1, -4], [22, 0.5, 44], '#2f6377'); // the lagoon
  s.box([0, 8, 0], [40, 12, 30], w);
  s.box([0, 15, 0], [30, 4, 24], w);
  s.rod([0, 17, 0], [0, 23, 0], 9.4, 9.4, w, 24);
  onion(0, 23, 0, 9.6);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    s.rod([x * 19, 2, z * 14], [x * 19, 21, z * 14], 1.7, 1.5, w, 10);
    s.rod([x * 19, 21, z * 14], [x * 19, 21.6, z * 14], 2.3, 2.3, trim, 10);
    onion(x * 19, 22, z * 14, 1.8);
  }
  for (let k = -3; k <= 3; k++) {
    s.box([20.1, 7.5, k * 4], [0.3, 8, 2.2], '#8fa3a8'); // arcade windows, river side
    s.box([20.2, 11.6, k * 4], [0.4, 0.5, 3], gold);
  }
  s.box([24, 5.5, 0], [9, 7, 12], w); // porch
  onion(24, 9.4, 0, 2.6);
  // The minaret.
  s.rod([4, 2, 25], [4, 40, 25], 3.1, 2.5, w, 12);
  for (const y of [16, 28, 39.6]) s.rod([4, y, 25], [4, y + 1, 25], 3.7, 3.7, trim, 12);
  s.rod([4, 40, 25], [4, 45, 25], 1.9, 1.8, w, 12);
  onion(4, 45, 25, 2.2);
  // Mahligai: the stone royal barge in front.
  s.box([44, 1.6, -4], [6, 1.6, 26], w);
  s.box([44, 4, -4], [4, 3.4, 8], w);
  s.box([44, 6, -4], [5.4, 0.7, 9.6], gold);
  const root = new THREE.Group();
  root.add(s.mesh(town('Plain', 0.3)), g.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, emissive: 0x8a5c0c, emissiveIntensity: 0.4 })));
  root.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  root.position.set(MOSQUE.x, 2.6, MOSQUE.z); // on Yayasan's axis, facing the river
  scene.add(root);

}

// --- the bridge --------------------------------------------------------------

/** Jambatan RIPAS: one round pylon crowned by a golden lantern dome, a fan of white stays
 * either side, and the long viaduct ashore. */
export function buildRipas(): THREE.Group {
  const { x, pylonZ, pylonHeight: H, deckY: Y, half, span } = RIPAS;
  const root = new THREE.Group();
  const s = new Solid();
  const con = '#c9c4b6';

  // Deck: a slim box girder, parapets, a median, road.
  const [z0, z1] = [pylonZ - half, pylonZ + half];
  const L = z1 - z0;
  s.box([0, -0.9, pylonZ], [13, 1.0, L], con);
  s.box([0, -1.9, pylonZ], [7, 1.2, L], '#b3aea1');
  s.box([0, -0.36, pylonZ], [12.4, 0.1, L], '#4a4c4f');
  for (const e of [-6.4, 6.4]) {
    s.box([e, 0.05, pylonZ], [0.25, 0.9, L], '#dcd8cb');
    s.box([e, 0.75, pylonZ], [0.12, 0.12, L], '#8b9094');
  }
  s.box([0, -0.1, pylonZ], [2.6, 0.5, L], '#dcd8cb');
  for (let z = z0 + 12; z < z1; z += 24) {
    for (const e of [-1, 1]) {
      s.rod([e * 6.3, 0, z], [e * 6.3, 8.4, z], 0.11, 0.07, '#e4e4df', 5);
      s.bar([e * 6.3, 8.4, z], [e * 4.4, 8.8, z], 0.1, 0.08, '#e4e4df');
    }
  }

  // Pylon, in heights above the river: a tapering shaft that flares to carry the gallery.
  const y = (h: number) => h - Y;
  s.lathe([0, y(0), pylonZ], [[3.9, -4], [3.5, 6], [3.0, H * 0.45], [2.55, H * 0.8], [2.6, H * 0.83], [3.4, H * 0.865], [4.6, H * 0.888], [4.8, H * 0.9], [0.01, H * 0.9]], con, 28);
  s.rod([0, y(-4), pylonZ], [0, y(1.8), pylonZ], 9, 8.6, '#a8a294', 28); // pile cap
  for (const dz of [-1, 1]) s.box([0, y(Y - 4.5), pylonZ + dz * 4], [11, 3, 3], con); // corbels under the deck
  s.rod([0, y(H * 0.9), pylonZ], [0, y(H * 0.905), pylonZ], 4.9, 4.9, '#e9e5d8', 28);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    s.rod([Math.cos(a) * 4.5, y(H * 0.9), pylonZ + Math.sin(a) * 4.5], [Math.cos(a) * 4.5, y(H * 0.9) + 1.4, pylonZ + Math.sin(a) * 4.5], 0.06, 0.06, '#e9e5d8', 4);
  }

  // Piers.
  for (const p of RIPAS_PIERS.slice(1)) s.rod([p.x - x, y(-4), p.z], [p.x - x, y(Y - 2.6), p.z], p.r * 0.95, p.r * 0.8, con, 12);
  for (const z of new Set(RIPAS_PIERS.slice(1).map((p) => p.z))) s.box([0, y(Y - 2.9), z], [11.5, 1.5, 2.6], con);

  // Stays: a semi-fan, anchored down the median in two close planes.
  const n = 21;
  for (const side of [-1, 1]) for (let k = 1; k <= n; k++) {
    const dz = 14 + ((span - 20) * k) / n;
    const h = H * (0.42 + (0.38 * k) / n);
    for (const e of [-0.7, 0.7]) s.rod([e, 0, pylonZ + side * dz], [e * 0.6, y(h), pylonZ + side * 1.8], 0.1, 0.1, '#ece9df', 5);
  }
  const body = s.mesh();
  root.add(body);

  // The lantern: a lit drum of glass under a gold onion dome and spire.
  const g = new Solid();
  const R = 3.5;
  const by = y(H * 0.905);
  g.lathe([0, by, pylonZ], [[R * 0.9, 0], [R * 1.0, R * 0.3], [R * 1.02, R * 0.6], [R * 0.93, R * 1.0]], '#ffd98a', 24);
  g.lathe([0, by, pylonZ], [[R * 0.98, R * 0.98], [R * 0.92, R * 1.12], [R * 0.62, R * 1.45], [R * 0.26, R * 1.72], [R * 0.1, R * 1.95], [R * 0.16, R * 2.05], [R * 0.05, R * 2.2], [0.01, R * 2.7]], '#e3a92b', 24);
  root.add(g.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.25, emissive: 0xb57a18, emissiveIntensity: 0.45 })));

  root.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  body.castShadow = body.receiveShadow = true;
  root.position.set(x, Y, 0);
  return root;
}

/** Add everything beyond the villages. The answer moves the monkeys, called every frame. */
export function addLandmarks(scene: THREE.Scene): ReturnType<typeof addMonkeys> {
  const trees: Trees = { mangrove: [], palm: [], canopy: [] };
  land(scene, trees);
  trees.palm.push(...cityPalms());
  islets(scene, trees);
  plant(scene, mangroveGeometry, trees.mangrove, true);
  plant(scene, canopyGeometry, trees.canopy, false);
  plant(scene, palmGeometry, trees.palm, true, LEAFY);
  mosque(scene);
  addCity(scene);
  scene.add(buildRipas(), buildJongBatu());
  return addMonkeys(scene, perches(trees.mangrove));
}

