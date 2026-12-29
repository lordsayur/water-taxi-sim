import * as THREE from 'three';
import { NUTS, nutsOn, trunkAt, type Palm } from '../shared/climb';
import { COCONUTS, YARD, isletY } from '../shared/home';
import { PAINT_MANY, Solid, type V } from './solid';

// The coconut palms at home (shared/climb.ts), drawn straight and one metre-true size, then bent in
// the vertex shader: `bend` is how far each one's top is from over its foot. One draw for the palms
// one for the tall one, and one for their nuts.

/** The tall one is a mesh of its own: stretched that far, the rings and fronds of the others would show it. */
const MOST = 6.4;
const LEAF = ['#69a840', '#7cb94a', '#5b993c', '#8fc655', '#71ae44'];

/** A palm `LONG` metres tall, straight: ringed trunk, and fronds that rise before they droop. */
function palm(LONG: number): THREE.BufferGeometry {
  const s = new Solid();
  const wide = (h: number) => 0.125 + 0.13 * Math.exp(-h * 2.6) - (0.026 * h) / LONG;
  const rings = Array.from({ length: LONG > 10 ? 31 : 13 }, (_, k, n = LONG > 10 ? 30 : 12) => (k / n) * LONG);
  s.tube(rings.map((h): V => [0, h - (h ? 0 : 0.3), 0]), rings.map(wide), '#b9a68d', 10, 0);
  for (let h = 0.35, k = 0; h < LONG - 0.2; h += 0.24, k++) s.tube([[0, h, 0], [0, h + 0.035, 0]], [wide(h) + 0.012, wide(h) + 0.004], k % 3 ? '#94826b' : '#d0c0a8', 10, 0); // leaf scars
  s.ball([0, LONG + 0.02, 0], 0.19, '#6f6a3a', [1, 1.5, 1], 10);
  for (let k = 0; k < 15; k++) {
    const [a, up] = [k * 2.4, 0.5 + 0.55 * ((k * 0.618) % 1)];
    const long = 2.7 + 0.5 * ((k * 0.37) % 1);
    const p = (d: number) => new THREE.Vector3(Math.cos(a) * d * long, LONG + 0.1 + (up * 3.4 * d - (up + 0.66) * 2.7 * d * d) * 0.9, Math.sin(a) * d * long);
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const at = (v: THREE.Vector3) => v.toArray() as V;
    s.tube([0, 0.2, 0.45, 0.7, 1].map((d) => at(p(d))), [0.045, 0.034, 0.024, 0.016, 0.006], '#b3c468', 5, 0);
    const n = 19;
    for (let j = 0; j < n; j++) for (const m of [-1, 1]) {
      const d = 0.14 + (0.85 * j) / n;
      const far = 0.62 * Math.sin(Math.PI * (0.16 + 0.76 * d)) + 0.1;
      const tip = p(Math.min(1.1, d + 0.13)).addScaledVector(side, far * m).add(new THREE.Vector3(0, -0.45 * far, 0));
      s.quad(at(p(d)), at(p(d + 0.05)), at(tip), at(tip), LEAF[(k + j) % 5], true);
    }
  }
  return s.geometry();
}
/** A green coconut on its stalk, middle at the origin. */
export function coconut(s: Solid, at: V = [0, 0, 0], r = 0.115, color = '#7f9a3a'): Solid {
  s.ball(at, r, color, [1, 1.18, 1], 14);
  return s.tube([[at[0], at[1] + r * 1.02, at[2]], [at[0], at[1] + r * 1.3, at[2]]], [r * 0.42, r * 0.2], '#8a7a4a', 7, 0);
}

export interface Palms { draw: (t: number, palms: Palm[], eye: THREE.Vector3) => void }
export function buildPalms(home: THREE.Object3D): Palms {
  const all = new THREE.Group();
  home.add(all);
  const clock = { value: 0 };
  /** Bends whatever is drawn, the shadow too; the ends of the fronds stir by themselves. */
  const bends = (m: THREE.Material, long: number) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.clock = clock;
      s.vertexShader = `attribute vec2 bend;\nuniform float clock;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        float up = position.y / ${long.toFixed(1)};
        float out2 = dot(position.xz, position.xz);
        transformed.y += sin(clock * 2.1 + position.x * 1.3 + position.z * 0.9 + bend.x * 3.0) * 0.012 * out2;
        transformed.xz += bend * up * up;`);
    };
    m.customProgramCacheKey = () => `palm${long}`;
    return m;
  };
  const stand = (long: number, which: number[]) => {
    const mesh = new THREE.InstancedMesh(palm(long), bends(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), long), which.length);
    mesh.customDepthMaterial = bends(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), long);
    mesh.castShadow = true;
    const bend = new THREE.InstancedBufferAttribute(new Float32Array(which.length * 2), 2);
    mesh.geometry.setAttribute('bend', bend);
    which.forEach((i, n) => {
      const t = COCONUTS[i];
      mesh.setMatrixAt(n, m.compose(at.set(t.u, isletY(Math.hypot(t.u, t.v - YARD.v) / YARD.r), t.v), q.setFromAxisAngle(UP, t.r * 2), size.set(1, t.h / long, 1)));
    });
    return { mesh, bend, which };
  };
  const [m, q, size, at] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
  const UP = new THREE.Vector3(0, 1, 0);
  const tall = (h: number) => h > 10;
  const each = COCONUTS.map((_, i) => i);
  const stands = [stand(MOST, each.filter((i) => !tall(COCONUTS[i].h))), ...each.filter((i) => tall(COCONUTS[i].h)).map((i) => stand(COCONUTS[i].h, [i]))];
  const nuts = new THREE.InstancedMesh(coconut(new Solid()).geometry(), PAINT_MANY, COCONUTS.length * NUTS);
  for (const mesh of [...stands.map((s) => s.mesh), nuts]) {
    mesh.frustumCulled = false; // bounds of the straight ones; the group is hidden from afar instead
    all.add(mesh);
  }
  return {
    draw(t, palms, eye) {
      home.worldToLocal(at.copy(eye));
      all.visible = Math.hypot(at.x, at.z - YARD.v) < 700; // the tall one is a landmark
      if (!all.visible) return;
      clock.value = t;
      COCONUTS.forEach((c, i) => {
        // From the home's axes into the palm's own, which is turned.
        const [a, b] = [Math.cos(c.r) * c.lean + palms[i].bend[0], Math.sin(c.r) * c.lean + palms[i].bend[1]];
        const [cos, sin] = [Math.cos(c.r * 2), Math.sin(c.r * 2)];
        const on = stands.find((s) => s.which.includes(i))!;
        on.bend.setXY(on.which.indexOf(i), a * cos - b * sin, a * sin + b * cos);
        const left = nutsOn(palms[i], t);
        const top = trunkAt(c, c.h - 0.16, palms[i].bend);
        for (let n = 0; n < NUTS; n++) {
          const w = n * ((Math.PI * 2) / NUTS) + i;
          nuts.setMatrixAt(i * NUTS + n, m.compose(at.set(top[0] + Math.cos(w) * 0.22, top[1] - (n % 2) * 0.1, top[2] + Math.sin(w) * 0.22), q.identity(), size.setScalar(n < left ? 1 : 0)));
        }
      });
      for (const s of stands) s.bend.needsUpdate = true;
      nuts.instanceMatrix.needsUpdate = true;
    },
  };
}
