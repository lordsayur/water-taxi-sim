import * as THREE from 'three';
import { onRiver } from '../shared/islands';
import { hillAt, shoreAt } from '../shared/shore';
import { FIREFLIES } from '../shared/tours';

// The fireflies of Pulau Sibungor: after dark they sit in the mangroves by the water and flash together, tree by tree.
// One draw of points that blink on the GPU, and none by day or from far off.

const [COUNT, REACH] = [420, 42];

export function makeFireflies(scene: THREE.Scene): (t: number, day: number, eye: THREE.Vector3, tall: number) => void {
  const at: number[] = [];
  const beat: number[] = [];
  // In clumps, each a tree of its own, along the nearest bank and a little way in.
  for (let tree = 0; at.length < COUNT * 3 && tree < 4000; tree++) {
    const [x, z] = [FIREFLIES.x + (Math.random() * 2 - 1) * REACH, FIREFLIES.z + (Math.random() * 2 - 1) * REACH];
    if (onRiver(x, z, 1.5) || shoreAt(x, z) < -9) continue;
    const [foot, phase] = [Math.max(0, hillAt(x, z)), Math.random()];
    for (let i = 0; i < 14 && at.length < COUNT * 3; i++) {
      const [a, r] = [Math.random() * 6.283, 2.4 * Math.sqrt(Math.random())];
      at.push(x + Math.cos(a) * r, foot + 1 + Math.random() * 4.2, z + Math.sin(a) * r);
      beat.push(phase + Math.random() * 0.12);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('beat', new THREE.Float32BufferAttribute(beat, 1));
  const uniforms = { uTime: { value: 0 }, uDark: { value: 0 }, uTall: { value: 720 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float beat; uniform float uTime; uniform float uDark; uniform float uTall; varying float vLit;
      void main() {
        float k = fract(uTime * 0.55 + beat);
        vLit = uDark * (0.06 + smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.2, 0.62, k)));
        vec3 p = position + 0.16 * vec3(sin(uTime * 0.9 + beat * 40.0), sin(uTime * 1.3 + beat * 71.0), cos(uTime * 0.8 + beat * 53.0));
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(0.34 * projectionMatrix[1][1] * 0.5 * uTall / max(-v.z, 1.0), 2.5, 40.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLit;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = max(0.0, 1.0 - r);
        gl_FragColor = vec4(mix(vec3(0.55, 1.0, 0.18), vec3(1.0, 1.0, 0.75), a * a) * (a * a + 0.9 * smoothstep(0.72, 0.95, a)) * vLit * 1.5, 1.0);
      }`,
  }));
  points.name = 'Fireflies';
  points.renderOrder = 3;
  points.visible = false;
  scene.add(points);
  return (t, day, eye, tall) => {
    points.visible = day < 0.4 && Math.hypot(eye.x - FIREFLIES.x, eye.z - FIREFLIES.z) < 260;
    uniforms.uTime.value = t;
    uniforms.uDark.value = 1 - day / 0.4;
    uniforms.uTall.value = tall;
  };
}
