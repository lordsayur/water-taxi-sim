import * as THREE from 'three';
import { ISLANDS, RIPAS, RIPAS_PIERS, WORLD_CENTER, WORLD_RADIUS } from '../shared/islands';
import { Solid, type V } from './solid';

// Everything around the villages: the river's banks and their forested hills, the mangrove
// islets, the Omar Ali Saifuddien mosque on the city shore, and the RIPAS bridge. Built
// once, in code, deterministic; none of it moves. What the boat can hit (islets, bridge
// piers) is sized from shared/islands.ts, so the drawing and the collision agree.

const rand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const GREENS = ['#2f5227', '#3b6430', '#476f33', '#2a4a2a', '#55793a'];

// --- trees -------------------------------------------------------------------

/** A mangrove: a lumpy crown on arching prop roots. Unit-ish, about 5 m tall. */
function mangroveGeometry(far = false): THREE.BufferGeometry {
  const s = new Solid();
  const r = rand(4);
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4;
    const d = k ? 1.25 : 0;
    const g = new THREE.IcosahedronGeometry(1.1 + r() * 0.6, far ? 0 : 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 0.86 + 0.28 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3 + p.getZ(i) * 6.7 + k));
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.78, p.getZ(i) * n);
    }
    s.add(g, GREENS[k % GREENS.length], new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 3.2 + r() * 1.3, Math.sin(a) * d));
  }
  for (let k = 0; k < 7 && !far; k++) {
    const a = k * 0.9;
    s.rod([Math.cos(a) * 1.3, -0.6, Math.sin(a) * 1.3], [Math.cos(a) * 0.25, 1.7, Math.sin(a) * 0.25], 0.05, 0.08, '#4d3f30', 5);
  }
  s.rod([0, 1.4, 0], [0, 3, 0], 0.16, 0.12, '#4d3f30', 6);
  return s.geometry();
}

/** A clump of rainforest canopy for the far hills: crowns only, few triangles. */
function canopyGeometry(far = false): THREE.BufferGeometry {
  const s = new Solid();
  for (let k = 0; k < 4; k++) {
    const r = 1.5 + (k % 3) * 0.35;
    const g = far ? new THREE.DodecahedronGeometry(r * 1.06) : new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 0.8 + 0.34 * Math.abs(Math.sin(p.getX(i) * 6.1 + p.getY(i) * 4.3 + p.getZ(i) * 5.7 + k));
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.85, p.getZ(i) * n);
    }
    s.add(g, GREENS[(k * 2 + 1) % 5], new THREE.Matrix4().makeTranslation(Math.cos(k * 2.1) * 1.7, 0.5 + (k % 2) * 0.8, Math.sin(k * 2.1) * 1.7));
  }
  return s.geometry();
}

/** A coconut (or nibong) palm, 9 m tall. */
function palmGeometry(far = false): THREE.BufferGeometry {
  const s = new Solid();
  const at = (k: number): V => [0.9 * (k / 5) ** 2, 1.7 * k, 0];
  for (let k = 0; k < 5; k++) s.rod(at(k), at(k + 1), 0.17 - k * 0.015, 0.155 - k * 0.015, '#7a6852', far ? 3 : 6);
  const [tx, ty] = at(5);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4;
    const up = k % 2 ? 0.75 : 0.15;
    const p = (d: number): THREE.Vector3 => new THREE.Vector3(tx + Math.cos(a) * d * 3.1, ty + up * d * 1.9 - d * d * 2.2, Math.sin(a) * d * 3.1);
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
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
const LEAFY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

/** From this far off a batch of trees is drawn with coarser crowns. */
const FAR_TREES = 160;

/** Instanced trees, in square batches so the ones behind the camera are culled. */
function plant(scene: THREE.Scene, make: (far?: boolean) => THREE.BufferGeometry, trees: Tree[], cast: boolean): void {
  const [geo, farGeo] = [make(), make(true)];
  const batches = new Map<string, Tree[]>();
  for (const t of trees) {
    const k = `${Math.floor(t.x / 170)}|${Math.floor(t.z / 170)}`;
    batches.set(k, [...(batches.get(k) ?? []), t]);
  }
  const [m, q, tint] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Color()];
  for (const list of batches.values()) {
    const im = new THREE.InstancedMesh(geo, LEAFY, list.length);
    list.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.r);
      im.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.s, t.s * (0.85 + 0.3 * ((t.r * 7) % 1)), t.s)));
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
export const MOSQUE = { x: -352, z: -44 };
const cityAngle = Math.atan2(MOSQUE.z - WORLD_CENTER[1], MOSQUE.x - WORLD_CENTER[0]);
const cityness = (a: number) => Math.exp(-((Math.atan2(Math.sin(a - cityAngle), Math.cos(a - cityAngle)) / 0.26) ** 2));

function hillHeight(a: number, d: number): number {
  // d = metres inland. Low bank, then ridges that never repeat around the ring.
  const ridge = 34 + 17 * Math.sin(a * 3 + 1) + 13 * Math.sin(a * 7 + 2.2) + 8 * Math.sin(a * 17) + 4 * Math.sin(a * 41 + d * 0.05);
  const k = Math.min(1, Math.max(0, (d - 14) / 130));
  const h = ridge * k * k * (3 - 2 * k) + 5 * Math.sin(a * 60 + d * 0.11) * k;
  return 0.9 + h * (1 - 0.82 * cityness(a));
}

function land(scene: THREE.Scene, trees: Trees): void {
  const [N, rows] = [260, [-10, 0, 8, 26, 50, 80, 115, 150, 200, 300]];
  const [pos, col, idx]: [number[], number[], number[]] = [[], [], []];
  const r = rand(21);
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    rows.forEach((d, j) => {
      const y = j === 0 ? -2.5 : j === 1 ? 0.35 : hillHeight(a, d) * (d > 200 ? 0.5 : 1);
      const rad = BANK + d + (j === 1 ? 5 * Math.sin(a * 23) + 3 * Math.sin(a * 51) : 0);
      pos.push(WORLD_CENTER[0] + Math.cos(a) * rad, y, WORLD_CENTER[1] + Math.sin(a) * rad);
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
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  scene.add(new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));

  // Rainforest: a mangrove hem at the waterline, bigger crowns up the slopes, palms between.
  const HEM = 620;
  for (let i = 0; i < 3200; i++) {
    const a = r() * Math.PI * 2;
    if (r() < cityness(a) * 0.93) continue;
    const hem = i < HEM;
    const d = hem ? 1 + r() * 8 : 8 + r() ** 1.2 * 150;
    const rad = BANK + d;
    const t = { x: WORLD_CENTER[0] + Math.cos(a) * rad, y: 0.2, z: WORLD_CENTER[1] + Math.sin(a) * rad, s: 1.1 + r() * 0.9, r: r() * 6.28 };
    if (Math.abs(t.x - RIPAS.x) < 16) continue; // the road comes ashore here
    if (!hem) Object.assign(t, { y: hillHeight(a, d) + 0.6, s: 2 + r() * 1.9 });
    if (r() < 0.09) trees.palm.push({ ...t, y: t.y + 0.5, s: hem ? 1.1 : 1.7 });
    else (hem ? trees.mangrove : trees.canopy).push(t);
  }
}

/** Islets matching the shared collision circles: a mud bank under a mangrove thicket. */
function islets(scene: THREE.Scene, trees: Trees): void {
  const s = new Solid();
  const rnd = rand(8);
  for (const { x, z, r } of ISLANDS) {
    s.lathe([x, 0, z], [[r * 1.04, -3], [r * 1.0, -0.1], [r * 0.86, 0.45], [r * 0.5, 0.8], [0.01, 0.95]], '#5f5139', 22, false);
    const n = Math.round(r * 1.5);
    for (let k = 0; k < n; k++) {
      const a = k * 2.399963;
      const d = r * 0.92 * Math.sqrt((k + 0.5) / n);
      const t = { x: x + Math.cos(a) * d, y: 0.2, z: z + Math.sin(a) * d, s: 0.75 + rnd() * 0.65, r: rnd() * 6.28 };
      if (k % 7 === 3) trees.palm.push({ ...t, y: 0.5, s: 0.75 + rnd() * 0.4 });
      else trees.mangrove.push(t);
    }
  }
  const m = s.mesh(LEAFY);
  scene.add(m);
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
  s.box([0, 1, 0], [74, 2.4, 60], trim);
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
  root.add(s.mesh(), g.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, emissive: 0x8a5c0c, emissiveIntensity: 0.4 })));
  root.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  root.position.set(MOSQUE.x, 0.6, MOSQUE.z);
  root.rotation.y = -Math.atan2(20 - MOSQUE.z, 150 - MOSQUE.x);
  scene.add(root);

  // Low downtown blocks and the waterfront either side.
  const c = new Solid();
  const r = rand(77);
  for (let k = 0; k < 34; k++) {
    const a = cityAngle + (r() - 0.5) * 0.62;
    const rad = BANK + 26 + r() * 85;
    const [x, z] = [WORLD_CENTER[0] + Math.cos(a) * rad, WORLD_CENTER[1] + Math.sin(a) * rad];
    if (Math.hypot(x - MOSQUE.x, z - MOSQUE.z) < 58) continue;
    const [bw, bh, bd] = [12 + r() * 16, 8 + r() * r() * 32, 12 + r() * 12];
    const tone = ['#e6dfd0', '#cfd3d2', '#d9c7ae', '#b9c4c9', '#e9e4da'][Math.floor(r() * 5)];
    const m = (y: number, h: number, k2: number, col: string) => c.add(new THREE.BoxGeometry(bw * k2, h, bd * k2), col, new THREE.Matrix4().makeRotationY(-a).setPosition(x, y, z));
    m(bh / 2, bh, 1, tone);
    for (let y = 3; y < bh - 1.5; y += 3.4) m(y, 1.3, 1.01, '#5b6c76');
    m(bh + 0.4, 0.8, 1.05, r() < 0.4 ? '#8c3b34' : '#a9a49a');
  }
  const cm = c.mesh();
  cm.castShadow = cm.receiveShadow = false;
  scene.add(cm);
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

/** Add everything beyond the villages. */
export function addLandmarks(scene: THREE.Scene): void {
  const trees: Trees = { mangrove: [], palm: [], canopy: [] };
  land(scene, trees);
  islets(scene, trees);
  plant(scene, mangroveGeometry, trees.mangrove, true);
  plant(scene, canopyGeometry, trees.canopy, false);
  plant(scene, palmGeometry, trees.palm, true);
  mosque(scene);
  scene.add(buildRipas());
}

