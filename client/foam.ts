import * as THREE from 'three';
import type { Wake } from '../shared/waves';

// White water, drawn from above into one small texture that the river's shader looks up once
// per pixel. Every boat's trail is a ribbon along its path: the propeller's wash down the
// middle, and the two arms of the bow wave opening behind her. Redrawn whole each frame from
// the trails the physics keeps anyway, so nothing accumulates and a crowd costs a few quads.

/** Metres across the square of river the texture covers, centred on the player. */
export const FOAM_SPAN = 160;
const POINTS = 2048;
const FLOATS = 7;

export function makeFoam(renderer: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false });
  /** Middle of the square, x and z. */
  const centre = new THREE.Vector2();
  const data = new THREE.InterleavedBuffer(new Float32Array(POINTS * 2 * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 2, 0));
  geo.setAttribute('trail', new THREE.InterleavedBufferAttribute(data, 4, 2)); // across, along, age, power
  geo.setAttribute('arm', new THREE.InterleavedBufferAttribute(data, 1, 6));
  const index = new THREE.BufferAttribute(new Uint16Array(POINTS * 6), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setIndex(index);
  const ribbon = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uCentre: { value: centre } },
    vertexShader: /* glsl */ `
      uniform vec2 uCentre; attribute vec4 trail; attribute float arm; varying vec4 vTrail; varying float vArm;
      void main() { vTrail = trail; vArm = arm; gl_Position = vec4((position.xy - uCentre) * ${(2 / FOAM_SPAN).toFixed(6)}, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec4 vTrail; varying float vArm;
      void main() {
        float x = abs(vTrail.x); float s = vTrail.y; float age = vTrail.z;
        float wide = min(0.55 + 0.07 * s, 2.0);
        float wash = exp(-age / 3.8) * smoothstep(3.2, 4.8, s) * exp(-x * x / (wide * wide));
        float edge = (x - vArm) / min(0.3 + 0.05 * max(s, 0.0), 1.5);
        float arms = exp(-max(s, 0.0) / 24.0) * smoothstep(-2.4, -0.6, s) * exp(-edge * edge);
        float churn = 0.4 * exp(-max(s, 0.0) / 14.0) * smoothstep(0.5, 3.5, s) * (1.0 - smoothstep(vArm - 0.6, vArm + 0.2, x));
        gl_FragColor = vec4(vTrail.w * min(1.0, wash + 0.75 * arms + churn * (1.0 - wash)), 0.0, 0.0, 1.0);
      }`,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    // Where trails cross the whiter one shows.
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  }));
  ribbon.frustumCulled = false;
  const scene = new THREE.Scene().add(ribbon);
  const camera = new THREE.Camera();
  renderer.compile(scene, camera);

  // The trail being laid, newest point first.
  const at = new Float32Array((POINTS + 2) * 5); // x, z, along, age, power
  let n = 0;
  const lay = (x: number, z: number, along: number, age: number, power: number) => {
    at.set([x, z, along, age, power], n++ * 5);
  };
  let [verts, tris] = [0, 0];
  /** Turn the points laid so far into ribbon, and start afresh. */
  function sew() {
    if (n > 1 && verts + n * 2 <= POINTS * 2) {
      const a = data.array as Float32Array;
      const ix = index.array as Uint16Array;
      for (let i = 0; i < n; i++) {
        const [p, q] = [Math.max(0, i - 1) * 5, Math.min(n - 1, i + 1) * 5];
        const [dx, dz] = [at[p] - at[q], at[p + 1] - at[q + 1]];
        const l = Math.hypot(dx, dz) || 1;
        const j = i * 5;
        const along = Math.max(0, at[j + 2]);
        const arm = 0.62 + 0.19 * Math.min(along, 50);
        const half = arm + 1.8;
        for (const side of [-1, 1]) {
          const o = verts * FLOATS;
          a[o] = at[j] - (dz / l) * half * side;
          a[o + 1] = at[j + 1] + (dx / l) * half * side;
          a[o + 2] = half * side;
          a[o + 3] = at[j + 2];
          a[o + 4] = at[j + 3];
          a[o + 5] = at[j + 4];
          a[o + 6] = arm;
          verts++;
        }
        if (i) for (const k of [-4, -3, -2, -2, -3, -1]) ix[tris++] = verts + k;
      }
    }
    n = 0;
  }

  const strength = (speed: number) => Math.min(1, Math.max(0, (speed - 0.8) / 6.5));
  function update(wakes: Wake[], t: number, x: number, z: number): void {
    // In whole texels, or the foam would crawl as the square follows the boat.
    const texel = FOAM_SPAN / size;
    centre.set(Math.round(x / texel) * texel, Math.round(z / texel) * texel);
    const reach = FOAM_SPAN / 2 + 12;
    verts = tris = 0;
    for (const { head, sources: s, count, index: next } of wakes) {
      let [px, pz, pt] = head;
      let along = 0;
      const live = t - pt < 0.5;
      for (let i = 1; i <= count; i++) {
        const j = ((next - i + count) % count) * 4;
        const [sx, sz, st, speed] = [s[j], s[j + 1], s[j + 2], s[j + 3]];
        const step = Math.hypot(sx - px, sz - pz);
        // A jump (a respawn, a tow) breaks the ribbon; so does leaving the square.
        if (speed <= 0 || t - st > 20 || st > t) break;
        if (step > 6 || pt - st > 1.5 || Math.abs(sx - centre.x) > reach || Math.abs(sz - centre.y) > reach) sew();
        else if (i === 1 && live && step > 0.05) {
          const power = strength(head[3]);
          lay(px + ((px - sx) / step) * 2.4, pz + ((pz - sz) / step) * 2.4, -2.4, 0, power);
          lay(px, pz, 0, 0, power);
        }
        along += step;
        if (step > 0.02 || !n) lay(sx, sz, along, t - st, strength(speed));
        [px, pz, pt] = [sx, sz, st];
      }
      sew();
    }
    geo.setDrawRange(0, tris);
    for (const [b, used] of [[data, verts * FLOATS], [index, tris]] as const) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, used);
      b.needsUpdate = true;
    }
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    if (tris) renderer.render(scene, camera);
    else renderer.clear();
    renderer.setRenderTarget(was);
  }
  return { texture: target.texture, centre, update };
}
