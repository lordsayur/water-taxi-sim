import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A tiny modelling kit for the things built in code (boats, people, landmarks): pieces are
// flat-shaded, vertex-coloured and merged, so a whole part is one mesh and one draw call.

export type V = [number, number, number];

export class Solid {
  private parts: THREE.BufferGeometry[] = [];

  /** Add any geometry in one colour, optionally transformed. */
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4, smooth = false): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    if (!smooth) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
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

  /** Two triangles; both sides show when `both`. */
  quad(a: V, b: V, c: V, d: V, color: THREE.ColorRepresentation, both = false): this {
    const g = new THREE.BufferGeometry();
    const tri = [a, b, c, a, c, d, ...(both ? [a, c, b, a, d, c] : [])];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri.flat()), 3));
    return this.add(g, color);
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

export const place = (at: V, rot: V = [0, 0, 0], scale: V = [1, 1, 1]): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));

/** Vertex-coloured paint for everything built with `Solid`. */
export const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });
