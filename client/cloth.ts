import * as THREE from 'three';
import { gust } from '../shared/waves';
import { setBreeze } from './weather';
import { CELL, gridGeometry, type V } from './solid';

// Cloth in the wind: sails that fill and slacken with the gusts, flags that stream. All of a ship's is one mesh; each
// corner carries how far and which way it is blown (`sway`, w: how far along the ripple), and the GPU does the rest.

const air = { time: { value: 0 }, gust: { value: 0 } };
/** Blow on everything that gives, `wind` as in Air. */
export function setWind(t: number, wind: number): void {
  setBreeze(t, wind);
  air.time.value = t;
  air.gust.value = gust(t) * Math.min(1.3, 0.45 + 0.9 * wind);
}

export interface Blown { at: V; sway: V; phase: number }

export class Cloth {
  private parts: { pos: number[]; nor: number[]; color: number[]; sway: number[] } = { pos: [], nor: [], color: [], sway: [] };

  /** M by N pieces of cloth; `at` takes 0..M, 0..N, `color` a piece. */
  sheet(M: number, N: number, at: (i: number, j: number) => Blown, color: (i: number, j: number) => THREE.ColorRepresentation): this {
    const g = gridGeometry(M, N, (i, j) => at(i, j).at);
    for (const v of g.attributes.position.array) this.parts.pos.push(v);
    for (const v of g.attributes.normal.array) this.parts.nor.push(v);
    const c = new THREE.Color();
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
      c.set(color(i, j));
      for (const [a, b] of CELL) {
        const { sway, phase } = at(i + a, j + b);
        this.parts.sway.push(...sway, phase);
        this.parts.color.push(c.r, c.g, c.b);
      }
    }
    return this;
  }

  /** `billow` metres per metre of sway with the gusts, `flutter` with the ripple, which runs along `along` (1/m times `phase`'s rate). */
  mesh(billow: number, flutter: number, rate: number, along: V, m = new THREE.MeshStandardMaterial({ roughness: 0.95 })): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    const { pos, nor, color, sway } = this.parts;
    for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['color', color, 3], ['sway', sway, 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    m.vertexColors = true;
    m.side = THREE.DoubleSide;
    const own = { uBlow: { value: new THREE.Vector3(billow, flutter, rate) }, uAlong: { value: new THREE.Vector3(...along) } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own, { uTime: air.time, uGust: air.gust });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 sway;\nuniform vec3 uBlow;\nuniform vec3 uAlong;\nuniform float uTime;\nuniform float uGust;\nvarying vec3 vCloth;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float ripple = sway.w - uTime * uBlow.z;
          float strong = uBlow.y * (0.3 + uGust);
          objectNormal = normalize(objectNormal - uAlong * dot(objectNormal, sway.xyz) * strong * (cos(ripple) + 0.8 * cos(ripple * 1.9 + 1.0)));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vCloth = position;
          transformed += sway.xyz * (uBlow.x * (uGust - 0.5) + strong * (sin(ripple) + 0.42 * sin(ripple * 1.9 + 1.0)));`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
        // The weave, gone before it can shimmer.
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 weave = vec2(vCloth.x + vCloth.z, vCloth.y) * 22.0;
          float aa = 1.0 - smoothstep(0.15, 0.6, max(fwidth(weave.x), fwidth(weave.y)));
          diffuseColor.rgb *= 1.0 + 0.14 * aa * sin(weave.x * 6.2832) * sin(weave.y * 6.2832);`);
    };
    m.customProgramCacheKey = () => 'cloth';
    return new THREE.Mesh(g, m);
  }
}
