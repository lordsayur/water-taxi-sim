import * as THREE from 'three';
import { makeFlag, normalAt, stepFlag, type Flag } from '../shared/flag';
import type { V3 } from '../shared/boat';
import { WIND, gust } from '../shared/waves';
import { CELL, type V } from './solid';

// Flags that are really cloth (shared/flag.ts). One is an ordinary mesh, cut in the shape it keeps where nothing moves
// it: in pictures, far off, and on the lightest picture. Whatever flags were in sight last frame, `flyFlags` moves the nearest.

const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const seen = new Set<THREE.Mesh>();
interface Flown { M: number; N: number; hoist: Float32Array; flag?: Flag; at?: number }

/** M by N pieces of cloth held along i = 0. In a colour a piece, or with a picture that `both` sides show the right way round. */
export function flagMesh(M: number, N: number, at: (i: number, j: number) => V, look: ((i: number, j: number) => THREE.ColorRepresentation) | THREE.MeshStandardMaterial, both = false): THREE.Mesh {
  const [pos, uv, color, index]: number[][] = [[], [], [], []];
  const c = new THREE.Color();
  const net = Array.from({ length: (M + 1) * (N + 1) }, (_, k) => at(Math.floor(k / (N + 1)), k % (N + 1))).flat();
  const coloured = typeof look === 'function';
  // Coloured cloth has corners of its own to every piece, or the colours would run; `from` is where each comes from in the net.
  const from: number[] = [];
  for (const side of [0, 1]) for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
    if (coloured) c.set(look(i, j));
    const o = from.length;
    for (const [a, b] of [CELL[0], CELL[1], CELL[2], CELL[5]]) {
      from.push((i + a) * (N + 1) + j + b);
      const u = (i + a) / M;
      uv.push(both && !side ? 1 - u : u, 1 - (j + b) / N);
      color.push(c.r, c.g, c.b);
    }
    index.push(...(side ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3]));
  }
  for (const k of from) pos.push(net[k * 3], net[k * 3 + 1], net[k * 3 + 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  g.setAttribute(coloured ? 'color' : 'uv', new THREE.Float32BufferAttribute(coloured ? color : uv, coloured ? 3 : 2));
  g.setIndex(index);
  g.userData.from = from;
  lay(g, { M, N }, net);
  // Wherever it flies, it is no further from its hoist than it is long.
  const reach = Math.max(...net.map((_, k) => (k % 3 ? 0 : Math.hypot(net[k] - net[0], net[k + 1] - net[1], net[k + 2] - net[2]))));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(net[0], net[1], net[2]), reach * 1.1);
  const mesh = new THREE.Mesh(g, coloured ? plain : look);
  const flown: Flown = { M, N, hoist: Float32Array.from(net) };
  mesh.userData.flown = flown;
  mesh.onBeforeRender = () => void seen.add(mesh);
  return mesh;
}

const n: V3 = [0, 0, 0];
/** Lay the drawn cloth over the points of the net. */
function lay(g: THREE.BufferGeometry, size: { M: number; N: number }, net: ArrayLike<number>): void {
  const [pos, nor] = [g.attributes.position.array, g.attributes.normal.array];
  const from = g.userData.from as number[];
  for (let v = 0; v < from.length; v++) {
    const k = from[v];
    const back = v < from.length / 2 ? 1 : -1;
    normalAt(size, net, Math.floor(k / (size.N + 1)), k % (size.N + 1), n);
    for (let e = 0; e < 3; e++) {
      pos[v * 3 + e] = net[k * 3 + e];
      nor[v * 3 + e] = n[e] * -back;
    }
  }
}

const [inverse, p, blow] = [new THREE.Matrix4(), new THREE.Vector3(), [0, 0, 0] as V3];
/** Fly the `most` nearest of the flags in `scene` that were in sight, `reach` metres from `eye` at most; `wind` as in Air. */
export function flyFlags(scene: THREE.Scene, eye: THREE.Vector3, t: number, dt: number, wind: number, most: number, reach = 110): void {
  if (!seen.size) return;
  const near = [...seen].map((mesh) => ({ mesh, d: p.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye) })).filter(({ mesh, d }) => {
    let top: THREE.Object3D = mesh;
    while (top.parent) top = top.parent;
    return top === scene && d < reach; // not those that sit for a picture (client/studio.ts)
  }).sort((a, b) => a.d - b.d).slice(0, most);
  seen.clear();
  const speed = (1.6 + 11.5 * wind) * (0.45 + 0.75 * gust(t));
  [blow[0], blow[2]] = [WIND.x * speed, WIND.z * speed];
  for (const { mesh } of near) {
    const f = mesh.userData.flown as Flown;
    const { hoist } = f;
    const world = new Float64Array(hoist.length);
    const move = (from: ArrayLike<number>, to: { [k: number]: number }, m: THREE.Matrix4, count: number) => {
      for (let k = 0; k < count; k += 3) {
        p.set(from[k], from[k + 1], from[k + 2]).applyMatrix4(m);
        [to[k], to[k + 1], to[k + 2]] = [p.x, p.y, p.z];
      }
    };
    // Out of sight for a while, or carried off somewhere else: begin again.
    const jumped = f.flag && Math.hypot(f.flag.pos[0] - p.set(hoist[0], hoist[1], hoist[2]).applyMatrix4(mesh.matrixWorld).x, f.flag.pos[2] - p.z) > 3;
    if (!f.flag || t - f.at! > 0.5 || t < f.at! || jumped) {
      move(hoist, world, mesh.matrixWorld, hoist.length);
      f.flag = makeFlag(f.M, f.N, world);
    }
    f.at = t;
    move(hoist, world, mesh.matrixWorld, (f.N + 1) * 3);
    stepFlag(f.flag, world, blow, dt);
    move(f.flag.pos, world, inverse.copy(mesh.matrixWorld).invert(), world.length);
    if (!Number.isFinite(world[world.length - 1])) {
      f.flag = undefined;
      continue;
    }
    lay(mesh.geometry, f, world);
    mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.normal.needsUpdate = true;
  }
}

/** A picture on cloth: `paint` fills w by h pixels. Null where nothing can be drawn (tests). */
export function printed(w: number, h: number, paint: (x: CanvasRenderingContext2D) => void, glow = 0): THREE.MeshStandardMaterial | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  paint(c.getContext('2d')!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.8, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: glow }); // thin cloth lets light through
}
