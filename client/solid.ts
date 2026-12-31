import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coat } from './weather';

// A tiny modelling kit for the things built in code (boats, people, landmarks): pieces are
// flat-shaded, vertex-coloured and merged, so a whole part is one mesh and one draw call.

export type V = [number, number, number];

/** The corners of a grid piece's two triangles, in the order gridGeometry lists them. */
export const CELL = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const;
/** A smooth surface through (M + 1) x (N + 1) points. */
export function gridGeometry(M: number, N: number, at: (i: number, j: number) => V): THREE.BufferGeometry {
  const p = Array.from({ length: M + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => new THREE.Vector3(...at(i, j))));
  const nor = p.map((row, i) => row.map((_, j) => p[Math.min(i + 1, M)][j].clone().sub(p[Math.max(i - 1, 0)][j]).cross(row[Math.min(j + 1, N)].clone().sub(row[Math.max(j - 1, 0)])).normalize()));
  const [pos, n]: [number[], number[]] = [[], []];
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) for (const [a, b] of CELL) {
    pos.push(...p[i + a][j + b].toArray());
    n.push(...nor[i + a][j + b].toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}

/** Every rounded box made so far: they are slow to work out, and people and boats ask for the same ones again and again. */
const PADS = new Map<string, THREE.BufferGeometry>();

export class Solid {
  private parts: THREE.BufferGeometry[] = [];
  get empty(): boolean {
    return !this.parts.length;
  }

  /** Add any geometry in one colour, optionally transformed. */
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4, smooth = false): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    if (!smooth) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count;
    const c = new THREE.Color(color).toArray();
    const a = new Float32Array(n * 3);
    for (let i = 0; i < a.length; i++) a[i] = c[i % 3];
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }

  box(at: V, size: V, color: THREE.ColorRepresentation, rot: V = [0, 0, 0]): this {
    return this.add(new THREE.BoxGeometry(...size), color, place(at, rot));
  }

  /** A square-section bar from a to b. */
  bar(a: V, b: V, w: number, h: number, color: THREE.ColorRepresentation): this {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const len = p.distanceTo(q);
    const m = new THREE.Matrix4().lookAt(q, p, Math.abs(q.y - p.y) > len * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    return this.add(new THREE.BoxGeometry(w, h, len), color, m.setPosition(p.lerp(q, 0.5)));
  }

  /** A round bar (or cone) from a to b. */
  rod(a: V, b: V, r0: number, r1: number, color: THREE.ColorRepresentation, sides = 8): this {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
    return this.add(new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), sides), color, m.setPosition(p.clone().lerp(q, 0.5)), sides > 6);
  }

  /** A surface of revolution about the vertical at `at`; prof = [radius, height]... upward. */
  lathe(at: V, prof: [number, number][], color: THREE.ColorRepresentation, sides = 12, smooth = true, scale: V = [1, 1, 1]): this {
    const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), sides);
    return this.add(g, color, place(at, [0, 0, 0], scale), smooth);
  }

  ball(at: V, r: number, color: THREE.ColorRepresentation, scale: V = [1, 1, 1], detail = 10): this {
    return this.add(new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7)), color, place(at, [0, 0, 0], scale), true);
  }

  /** A box with soft edges, `r` metres round. */
  pad(at: V, size: V, r: number, color: THREE.ColorRepresentation, rot: V = [0, 0, 0]): this {
    const key = `${size}|${r}`;
    if (!PADS.has(key)) PADS.set(key, new RoundedBoxGeometry(...size, 2, Math.min(r, ...size.map((d) => d / 2 - 1e-4))));
    return this.add(PADS.get(key)!.clone(), color, place(at, rot), true);
  }

  /** A smooth skin over rings strung along a path, round at both ends: limbs, trunks, a head.
   * Each radius is one number, or [across, fore and aft] for an oval. `bulge` 0 cuts the ends flat. */
  tube(path: V[], radii: (number | [number, number])[], color: THREE.ColorRepresentation, sides = 10, bulge = 1): this {
    const p = path.map((v) => new THREE.Vector3(...v));
    const rings: { at: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3 }[] = [];
    const [x, z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)];
    p.forEach((at, i) => {
      const t = p[Math.min(i + 1, p.length - 1)].clone().sub(p[Math.max(i - 1, 0)]).normalize();
      const side = Math.abs(t.x) > 0.95 ? z : x;
      const a = side.clone().addScaledVector(t, -side.dot(t)).normalize();
      const b = new THREE.Vector3().crossVectors(a, t);
      const r = radii[i];
      const [ra, rb] = typeof r === 'number' ? [r, r] : r;
      const ring = (k: number, out: number) => rings.push({ at: at.clone().addScaledVector(t, out * bulge * Math.min(ra, rb)), a: a.clone().multiplyScalar(ra * k), b: b.clone().multiplyScalar(rb * k) });
      if (i === 0) for (const e of [1.52, 0.8]) ring(Math.cos(e), -Math.sin(e));
      ring(1, 0);
      if (i === p.length - 1) for (const e of [0.8, 1.52]) ring(Math.cos(e), Math.sin(e));
    });
    const [pos, idx]: [number[], number[]] = [[], []];
    rings.forEach(({ at, a, b }, i) => {
      for (let k = 0; k < sides; k++) {
        const w = (k / sides) * Math.PI * 2;
        const v = at.clone().addScaledVector(a, Math.cos(w)).addScaledVector(b, Math.sin(w));
        pos.push(v.x, v.y, v.z);
        if (!i) continue;
        const [q, n] = [(i - 1) * sides, (k + 1) % sides];
        idx.push(q + k, q + sides + k, q + n, q + n, q + sides + k, q + sides + n);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return this.add(g, color, undefined, true);
  }

  /** Two triangles; both sides show when `both`. */
  quad(a: V, b: V, c: V, d: V, color: THREE.ColorRepresentation, both = false): this {
    const g = new THREE.BufferGeometry();
    const tri = [a, b, c, a, c, d, ...(both ? [a, c, b, a, d, c] : [])];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri.flat()), 3));
    return this.add(g, color);
  }

  /** A smooth surface through a grid of points, seen from both sides. */
  sheet(M: number, N: number, at: (i: number, j: number) => V, color: THREE.ColorRepresentation): this {
    return this.add(gridGeometry(M, N, at), color, undefined, true).add(gridGeometry(N, M, (j, i) => at(i, j)), color, undefined, true);
  }

  /** Add a geometry that is already coloured. */
  take(g: THREE.BufferGeometry): this {
    this.parts.push(g);
    return this;
  }

  /** Merge geometries that are already coloured. */
  join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
    this.parts.push(...parts);
    return this.geometry();
  }

  geometry(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }

  mesh(material: THREE.Material = PAINT): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** Everything in `o` that `Solid` made, as one geometry in o's own space: one draw call. */
export function baked(o: THREE.Object3D): THREE.BufferGeometry {
  o.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  o.traverse((m) => {
    if (m instanceof THREE.Mesh && m.geometry.attributes.color) parts.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  return new Solid().join(parts);
}

/** For what never moves again: where it stands is worked out once, not every frame. */
export function still<T extends THREE.Object3D>(o: T): T {
  o.updateMatrixWorld(true);
  o.updateMatrixWorld = () => {};
  return o;
}

/**
 * Which triangles still matter from afar: the index of `geo` without its slender or tiny
 * pieces (rails, mullions, bolts), those no more than `min` metres across their second
 * longest side. A piece is whatever shares corners. The vertices are untouched, so the far
 * version of a mesh costs only a second index.
 */
export function farIndex(geo: THREE.BufferGeometry, min: number): number[] {
  if (!sizes.has(geo)) sizes.set(geo, pieceSizes(geo));
  const size = sizes.get(geo)!;
  const out: number[] = [];
  for (let t = 0; t < size.length; t++) {
    if (size[t] > min) for (let k = t * 3; k < t * 3 + 3; k++) out.push(geo.index ? geo.index.getX(k) : k);
  }
  return out;
}

const sizes = new WeakMap<THREE.BufferGeometry, Float32Array>();
/** For every triangle, the second longest side of the piece it belongs to. */
function pieceSizes(geo: THREE.BufferGeometry): Float32Array {
  const p = geo.attributes.position;
  const n = geo.index ? geo.index.count : p.count;
  const vert = (i: number) => (geo.index ? geo.index.getX(i) : i);
  // Flat shading splits every corner, so join vertices by where they are: millimetres in one number, since text would
  // take most of the time the game needs to load. Heights 2.048 m apart look the same, which at worst keeps a piece.
  const ids = new Map<number, number>();
  const mm = (v: number) => Math.round(v * 1000);
  const corner = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const k = ((mm(p.getX(i)) + 2 ** 20) * 2 ** 21 + mm(p.getZ(i)) + 2 ** 20) * 2 ** 11 + (mm(p.getY(i)) & 2047);
    let id = ids.get(k);
    if (id === undefined) ids.set(k, (id = ids.size));
    corner[i] = id;
  }
  const up = Uint32Array.from({ length: ids.size }, (_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < n; i += 3) {
    const a = root(corner[vert(i)]);
    up[root(corner[vert(i + 1)])] = a;
    up[root(corner[vert(i + 2)])] = a;
  }
  const boxes = new Map<number, THREE.Box3>();
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const r = root(corner[vert(i)]);
    let b = boxes.get(r);
    if (!b) boxes.set(r, (b = new THREE.Box3()));
    b.expandByPoint(v.fromBufferAttribute(p, vert(i)));
  }
  const across = new Map([...boxes].map(([r, b]) => [r, b.getSize(v).toArray().sort((x, y) => x - y)[1]]));
  return Float32Array.from({ length: n / 3 }, (_, t) => across.get(root(corner[vert(t * 3)]))!);
}

/** A mesh's geometry with another index: same vertices, already on the GPU once. */
export function reindexed(geo: THREE.BufferGeometry, index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  g.setIndex(index);
  return g;
}

export const place = (at: V, rot: V = [0, 0, 0], scale: V = [1, 1, 1]): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));

/** Vertex-coloured paint for everything built with `Solid`. */
export const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });
coat(PAINT, 'Fine', true);
/** The same for instanced meshes: sharing one would have three.js look its shader up anew at every change. */
export const PAINT_MANY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });
coat(PAINT_MANY, 'Fine', true);
/** The same for people: cloth and skin do not shine. */
export const CLOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });
coat(CLOTH, 'Cloth', true);
