import * as THREE from 'three';

// Spray, and flames, smoke and steam: one pool of soft points whose flight is worked out on the GPU from where, when and how
// fast each was thrown. Nothing is stepped here; throwing one writes a few numbers, and the
// oldest is reused. One draw call, and none at all when the air is dry.

const POOL = 2600;
/** What a point is, added to its seed. */
const [WATER, FLAME, SMOKE, STEAM, STREAM] = [0, 1, 2, 3, 4];

export function makeSplash(scene: THREE.Scene) {
  const g = new THREE.BufferGeometry();
  const attr = (name: string, n: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(POOL * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const [from, speed, life] = [attr('position', 3), attr('speed', 3), attr('life', 4)]; // life: born, lasts, size, kind + seed
  const uniforms = { uTime: { value: 0 }, uDay: { value: 1 }, uTall: { value: 720 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    // Premultiplied, so that a flame can add its light and smoke stand in the way of it in one draw.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec3 speed; attribute vec4 life; uniform float uTime; uniform float uTall; varying float vFade; varying float vSeed; varying float vDrop; varying float vKind; varying float vAge;
      void main() {
        vKind = floor(life.w);
        float wet = 1.0 - step(0.5, vKind) * (1.0 - step(3.5, vKind));
        float a = uTime - life.x; float k = a / max(life.y, 0.001);
        if (a < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vFade = 0.0; vSeed = 0.0; vDrop = 0.0; vAge = 0.0; return; }
        vAge = k;
        // The air stops a cloud of fine drops sooner than a big one.
        float slow = (1.0 - exp(-1.6 * a)) / 1.6;
        vec3 p = position + vec3(speed.x * slow, mix(speed.y * a, speed.y * a - 4.9 * a * a, wet), speed.z * slow);
        vDrop = step(life.z, 0.1) * wet;
        vFade = smoothstep(0.0, 0.06, a) * (1.0 - k) * (1.0 - wet * smoothstep(0.1, 0.5, min(position.y, 0.6) - p.y));
        vSeed = fract(life.w);
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * v;
        float grow = vKind == 1.0 ? 1.0 - 0.6 * k : vKind == 4.0 ? 1.0 + 1.1 * a : 1.0 + 2.2 * a * (1.0 - vDrop);
        gl_PointSize = min(life.z * grow * projectionMatrix[1][1] * 0.5 * uTall / max(-v.z, 0.5), wet > 0.5 ? 160.0 : 320.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay; varying float vFade; varying float vSeed; varying float vDrop; varying float vKind; varying float vAge;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vSeed * 43.0) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float torn = mix(smoothstep(0.25, 0.75, noise(gl_PointCoord * 6.0) * 0.6 + noise(gl_PointCoord * 13.0) * 0.4), 1.0, vDrop);
        if (vKind == 4.0) torn = mix(1.0, torn, 0.45);
        float a = vFade * (1.0 - r * r) * torn * mix(0.62, 0.9, vDrop);
        float light = mix(0.32, 1.0, uDay);
        if (vKind == 1.0) {
          // White-hot at the root, orange, then a dull red tongue.
          float hot = (1.0 - vAge) * (1.0 - r * 0.6);
          vec3 fire = mix(vec3(0.75, 0.09, 0.01), mix(vec3(1.0, 0.42, 0.05), vec3(1.0, 0.88, 0.45), smoothstep(0.5, 0.95, hot)), smoothstep(0.12, 0.55, hot));
          gl_FragColor = vec4(fire * a * 1.35, a * 0.35);
        } else {
          vec3 tint = vKind == 2.0 ? mix(vec3(0.05, 0.045, 0.04), vec3(0.3, 0.29, 0.28), vAge) : vec3(0.93, 0.92, 0.87);
          a *= vKind == 0.0 || vKind == 4.0 ? 1.0 : vKind == 2.0 ? 0.9 : 0.45;
          gl_FragColor = vec4(tint * light * a, a);
        }
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.layers.set(1); // not worth drawing twice: see NO_REFLECT
  scene.add(points);
  let [next, dirty, now, last] = [0, 0, 0, -1];

  function drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, lasts: number, kind = WATER, age = 0): void {
    from.setXYZ(next, x, y, z);
    speed.setXYZ(next, vx, vy, vz);
    life.setXYZW(next, now - age, lasts, size, kind + Math.random() * 0.99);
    next = (next + 1) % POOL;
    dirty = Math.min(POOL, dirty + 1);
    last = Math.max(last, now + lasts);
  }
  const any = (m: number) => (Math.random() * 2 - 1) * m;
  /** How many this frame, of `rate` a second. */
  const some = (rate: number, dt: number) => Math.floor(rate * dt + Math.random());
  return {
    drop,
    /** Fire on something about `long` metres long at (x, y, z) heading `yaw`, `heat` 0 to 1, and the smoke off it. */
    blaze(x: number, y: number, z: number, yaw: number, long: number, heat: number, dt: number): void {
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      const spot = (): [number, number, number] => {
        const [along, side] = [any(long / 2) * Math.sqrt(heat) - long * 0.12, any(0.5)];
        return [x + s * along + c * side, y + 0.2 + Math.random() * 0.3, z + c * along - s * side];
      };
      for (let i = some(26 + 60 * heat, dt); i > 0; i--) drop(...spot(), any(0.4), 1.6 + Math.random() * (1.4 + 2.2 * heat), any(0.4), (0.55 + Math.random() * 0.8) * (0.6 + 0.6 * heat), 0.35 + Math.random() * 0.5, FLAME);
      for (let i = some(6 + 9 * heat, dt); i > 0; i--) {
        const [px, py, pz] = spot();
        drop(px, py + 1.2 + heat, pz, 0.7 + any(0.4), 1.8 + Math.random() * 1.6, any(0.5), 0.6 + Math.random() * 0.6, 2.2 + Math.random() * 1.8, SMOKE);
      }
      for (let i = some(12 * heat, dt); i > 0; i--) drop(...spot(), any(1.4), 3 + Math.random() * 3, any(1.4), 0.07, 0.8 + Math.random() * 0.7, FLAME); // sparks
    },
    /** Water played from `a` onto `b`, arching over; and steam where it falls, if that is `hot`. */
    jet(a: [number, number, number], b: [number, number, number], hot: boolean, dt: number): void {
      const flight = 0.35 + Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.042;
      const slow = (1 - Math.exp(-1.6 * flight)) / 1.6;
      for (let i = some(300, dt); i > 0; i--) {
        const [tx, tz, fine] = [b[0] + any(0.7), b[2] + any(0.7), i % 4 === 0];
        drop(...a, (tx - a[0]) / slow, (b[1] + any(0.3) - a[1] + 4.9 * flight * flight) / flight, (tz - a[2]) / slow, fine ? 0.06 + Math.random() * 0.035 : 0.24 + Math.random() * 0.16, flight * 2.4, fine ? WATER : STREAM, Math.random() * dt); // not all at once, or they fly in clumps
      }
      for (let i = some(hot ? 16 : 0, dt); i > 0; i--) drop(b[0] + any(1.2), b[1] + 0.3, b[2] + any(1.2), any(0.6), 1.2 + Math.random(), any(0.6), 0.5 + Math.random() * 0.5, 1.4 + Math.random(), STEAM);
      for (let i = some(24, dt); i > 0; i--) drop(b[0] + any(0.8), Math.max(0.2, b[1]), b[2] + any(0.8), any(2), 1 + Math.random() * 1.6, any(2), 0.05 + Math.random() * 0.2, 0.5 + Math.random() * 0.3);
    },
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
