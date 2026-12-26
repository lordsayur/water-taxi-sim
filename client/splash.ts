import * as THREE from 'three';

// Spray: one pool of soft points whose flight is worked out on the GPU from where, when and how
// fast each was thrown. Nothing is stepped here; throwing one writes a few numbers, and the
// oldest is reused. One draw call, and none at all when the air is dry.

const POOL = 700;

export function makeSplash(scene: THREE.Scene) {
  const g = new THREE.BufferGeometry();
  const attr = (name: string, n: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(POOL * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const [from, speed, life] = [attr('position', 3), attr('speed', 3), attr('life', 4)]; // life: born, lasts, size, seed
  const uniforms = { uTime: { value: 0 }, uDay: { value: 1 }, uTall: { value: 720 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 speed; attribute vec4 life; uniform float uTime; uniform float uTall; varying float vFade; varying float vSeed; varying float vDrop;
      void main() {
        float a = uTime - life.x; float k = a / max(life.y, 0.001);
        if (a < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vFade = 0.0; vSeed = 0.0; vDrop = 0.0; return; }
        // The air stops a cloud of fine drops sooner than a big one.
        float slow = (1.0 - exp(-1.6 * a)) / 1.6;
        vec3 p = position + vec3(speed.x * slow, speed.y * a - 4.9 * a * a, speed.z * slow);
        vDrop = step(life.z, 0.1);
        vFade = smoothstep(0.0, 0.06, a) * (1.0 - k) * (1.0 - smoothstep(0.1, 0.5, position.y - p.y));
        vSeed = life.w;
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * v;
        gl_PointSize = min(life.z * (1.0 + 2.2 * a * (1.0 - vDrop)) * projectionMatrix[1][1] * 0.5 * uTall / max(-v.z, 0.5), 160.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay; varying float vFade; varying float vSeed; varying float vDrop;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vSeed * 43.0) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float torn = mix(smoothstep(0.25, 0.75, noise(gl_PointCoord * 6.0) * 0.6 + noise(gl_PointCoord * 13.0) * 0.4), 1.0, vDrop);
        float a = vFade * (1.0 - r * r) * torn * mix(0.62, 0.9, vDrop);
        gl_FragColor = vec4(vec3(0.93, 0.92, 0.87) * mix(0.32, 1.0, uDay), a);
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.layers.set(1); // not worth drawing twice: see NO_REFLECT
  scene.add(points);
  let [next, dirty, now, last] = [0, 0, 0, -1];

  function drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, lasts: number): void {
    from.setXYZ(next, x, y, z);
    speed.setXYZ(next, vx, vy, vz);
    life.setXYZW(next, now, lasts, size, Math.random());
    next = (next + 1) % POOL;
    dirty = Math.min(POOL, dirty + 1);
    last = Math.max(last, now + lasts);
  }
  const any = (m: number) => (Math.random() * 2 - 1) * m;
  return {
    drop,
    /** Water thrown up at (x, y, z) by a blow of `force` m/s. */
    burst(x: number, y: number, z: number, force: number, wide = 0.4): void {
      const k = Math.min(1, force / 9);
      for (let i = 10 + Math.round(50 * k); i > 0; i--) {
        const [a, out] = [Math.random() * Math.PI * 2, 0.6 + Math.random() * (1 + 3 * k)];
        drop(x + any(wide), y, z + any(wide), Math.cos(a) * out, 1.2 + Math.random() * (1.5 + 4.5 * k), Math.sin(a) * out, i % 3 ? 0.03 + Math.random() * 0.05 : 0.25 + Math.random() * (0.2 + 0.5 * k), 0.7 + Math.random() * 0.7);
      }
    },
    draw(t: number, day: number, tall: number): void {
      now = t;
      points.visible = t < last;
      uniforms.uTime.value = t;
      uniforms.uDay.value = day;
      uniforms.uTall.value = tall;
      if (!dirty) return;
      const first = (next - dirty + POOL) % POOL;
      for (const a of [from, speed, life]) {
        a.clearUpdateRanges();
        a.addUpdateRange(first * a.itemSize, Math.min(dirty, POOL - first) * a.itemSize);
        if (first + dirty > POOL) a.addUpdateRange(0, (first + dirty - POOL) * a.itemSize);
        a.needsUpdate = true;
      }
      dirty = 0;
    },
  };
}
export type Splash = ReturnType<typeof makeSplash>;
