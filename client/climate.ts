import * as THREE from 'three';
import { Solid } from './solid';

// What moves in the air: rain round the camera, and birds over the river by day.

const DROPS = 1400;
const BOX = new THREE.Vector3(36, 22, 36);

/** Streaks of rain in a box that follows the camera. */
export function makeRain(scene: THREE.Scene): (t: number, eye: THREE.Vector3, amount: number, day: number) => void {
  const p = new Float32Array(DROPS * 6);
  for (let i = 0; i < DROPS; i++) {
    const at = [Math.random() * BOX.x, Math.random() * BOX.y, Math.random() * BOX.z];
    p.set([...at, ...at], i * 6);
  }
  const end = new Float32Array(DROPS * 2).map((_, i) => i % 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const uniforms = { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uAmount: { value: 0 }, uDay: { value: 1 } };
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float end; uniform float uTime; uniform vec3 uEye; varying float vFade;
      const vec3 BOX = vec3(${BOX.toArray().map((v) => v.toFixed(1)).join()});
      void main() {
        vec3 fall = vec3(2.2, -17.0, 1.0);
        // Wrapped round the camera, so the same drops always surround it.
        vec3 q = mod(position + fall * uTime - uEye, BOX) - BOX * 0.5;
        vFade = 1.0 - smoothstep(10.0, 18.0, length(q.xz));
        vec3 w = uEye + q - fall * 0.035 * end;
        if (w.y < 0.0) vFade = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAmount; uniform float uDay; varying float vFade;
      void main() { gl_FragColor = vec4(mix(vec3(0.35, 0.4, 0.5), vec3(0.8, 0.85, 0.9), uDay), 0.42 * uAmount * vFade); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  scene.add(m);
  return (t, eye, amount, day) => {
    m.visible = amount > 0.02;
    uniforms.uTime.value = t % 1000;
    uniforms.uEye.value.copy(eye);
    uniforms.uAmount.value = amount;
    uniforms.uDay.value = day;
  };
}

/** Egrets in loose flocks and a pair of brown kites, circling wherever the boat goes. */
export function makeBirds(scene: THREE.Scene): (t: number, x: number, z: number, day: number) => void {
  const s = new Solid();
  s.ball([0, 0, 0], 0.13, '#ffffff', [0.9, 0.8, 2.6], 8);
  s.rod([0, 0.03, 0.3], [0, 0.05, 0.55], 0.05, 0.02, '#e8c35a', 5);
  s.quad([-0.08, 0, -0.3], [0.08, 0, -0.3], [0.14, 0, -0.62], [-0.14, 0, -0.62], '#ffffff', true);
  for (const e of [-1, 1]) {
    s.quad([0, 0.04, 0.16], [0, 0.04, -0.18], [e * 0.55, 0.04, -0.2], [e * 0.55, 0.04, 0.2], '#ffffff', true);
    s.quad([e * 0.55, 0.04, 0.2], [e * 0.55, 0.04, -0.2], [e * 1.15, 0.04, -0.24], [e * 1.05, 0.04, 0.02], '#d9dde0', true);
  }
  const beat = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uBeat = beat;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBeat;').replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nfloat ph = float(gl_InstanceID) * 1.7;\ntransformed.y += abs(position.x) * sin(uBeat * 7.0 + ph) * 0.55 * (0.45 + 0.55 * step(0.0, sin(uBeat * 0.6 + ph)));',
    );
  };
  const [flocks, each] = [3, 7];
  const n = flocks * each + 2;
  const mesh = new THREE.InstancedMesh(s.geometry(), material, n);
  mesh.frustumCulled = false;
  const [white, brown] = [new THREE.Color('#ffffff'), new THREE.Color('#8a4a24')];
  for (let i = 0; i < n; i++) mesh.setColorAt(i, i < flocks * each ? white : brown);
  scene.add(mesh);
  const home = new THREE.Vector2(NaN, 0);
  const o = new THREE.Object3D();
  return (t, x, z, day) => {
    mesh.visible = day > 0.25; // they roost at night
    if (!mesh.visible) return;
    if (!(Math.hypot(home.x - x, home.y - z) < 260)) home.set(x, z);
    home.lerp(new THREE.Vector2(x, z), 0.002);
    beat.value = t;
    for (let i = 0; i < n; i++) {
      const kite = i >= flocks * each;
      const f = kite ? 9 + i : Math.floor(i / each);
      const k = i % each;
      const r = kite ? 45 : 38 + f * 16;
      const w = (kite ? 0.09 : 0.13 - f * 0.02) * (f % 2 ? -1 : 1);
      const a = t * w + f * 2.1 - (kite ? 0 : k * 0.07 * Math.sign(w));
      const lane = kite ? 0 : ((k % 3) - 1) * 1.9;
      o.position.set(
        home.x + Math.cos(f * 2.4) * 34 + Math.cos(a) * (r + lane),
        (kite ? 26 : 8 + f * 4) + Math.sin(t * 0.5 + i) * 0.7,
        home.y + Math.sin(f * 2.4) * 34 + Math.sin(a) * (r + lane),
      );
      o.rotation.set(0, -a + (w > 0 ? 0 : Math.PI), w > 0 ? 0.25 : -0.25, 'YXZ');
      o.scale.setScalar(kite ? 1.9 : 1.15);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}
