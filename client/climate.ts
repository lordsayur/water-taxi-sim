import * as THREE from 'three';
import { HOUSE, WING, toWorld } from '../shared/home';
import { DECK_Y } from '../shared/prefabs';
import { Solid } from './solid';

// What moves in the air: rain round the camera, and birds over the river by day.

const DROPS = 1400;
const BOX = new THREE.Vector3(36, 22, 36);

/** Streaks of rain in a box that follows the camera. */
/** What a roof at home keeps dry: least x and z, then most, in the world. */
function roofed(u0: number, u1: number, v0: number, v1: number): THREE.Vector4 {
  const [[xa, za], [xb, zb]] = [toWorld(u0, v0), toWorld(u1, v1)];
  return new THREE.Vector4(Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb));
}
export function makeRain(scene: THREE.Scene): (dt: number, eye: THREE.Vector3, amount: number, day: number, wind: number) => void {
  const p = new Float32Array(DROPS * 6);
  for (let i = 0; i < DROPS; i++) {
    const at = [Math.random() * BOX.x, Math.random() * BOX.y, Math.random() * BOX.z];
    p.set([...at, ...at], i * 6);
  }
  const end = new Float32Array(DROPS * 2).map((_, i) => i % 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const uniforms = { uFell: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3(2.2, -17, 1) }, uEye: { value: new THREE.Vector3() }, uAmount: { value: 0 }, uDay: { value: 1 },
    uHouse: { value: roofed(-HOUSE.u, HOUSE.u, HOUSE.v0, HOUSE.v1) }, uWing: { value: roofed(WING.u0, -HOUSE.u, WING.v0, WING.v1) }, uRoof: { value: DECK_Y + HOUSE.eaves } };
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float end; uniform vec3 uFell; uniform vec3 uFall; uniform vec3 uEye; varying float vFade;
      uniform vec4 uHouse; uniform vec4 uWing; uniform float uRoof;
      bool under(vec2 p, vec4 r) { return all(greaterThan(p, r.xy)) && all(lessThan(p, r.zw)); }
      const vec3 BOX = vec3(${BOX.toArray().map((v) => v.toFixed(1)).join()});
      void main() {
        // Wrapped round the camera, so the same drops always surround it.
        vec3 q = mod(position + uFell - uEye, BOX) - BOX * 0.5;
        vFade = 1.0 - smoothstep(10.0, 18.0, length(q.xz));
        vec3 w = uEye + q - uFall * 0.035 * end;
        if (w.y < 0.0 || (w.y < uRoof && (under(w.xz, uHouse) || under(w.xz, uWing)))) vFade = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAmount; uniform float uDay; varying float vFade;
      void main() { gl_FragColor = vec4(mix(vec3(0.35, 0.4, 0.5), vec3(0.8, 0.85, 0.9), uDay), 0.42 * uAmount * vFade); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  scene.add(m);
  return (dt, eye, amount, day, wind) => {
    m.visible = amount > 0.02;
    // Added up step by step, so the drops do not jump when the wind changes.
    const { uFell: { value: fell }, uFall: { value: fall } } = uniforms;
    fall.set(1 + 7 * wind, -17, 0.4 + 2 * wind);
    fell.addScaledVector(fall, dt);
    fell.set(fell.x % BOX.x, fell.y % BOX.y, fell.z % BOX.z);
    uniforms.uEye.value.copy(eye);
    uniforms.uAmount.value = amount;
    uniforms.uDay.value = day;
  };
}

/** A brahminy kite, the red-brown and white one over the river, for the player to be. `flap` beats her wings: -1 to 1. */
export function buildKite(): { root: THREE.Group; flap: (k: number) => void } {
  const [RED, DARK, WHITE] = ['#a04e22', '#3a2016', '#f6f2ea'];
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const s = new Solid();
  s.ball([0, 0, -0.05], 0.17, RED, [0.9, 0.85, 2.3], 12);
  s.ball([0, 0.03, 0.27], 0.14, WHITE, [0.95, 0.9, 1.5], 12);
  s.ball([0, 0.08, 0.47], 0.105, WHITE, [0.95, 0.95, 1.15], 12);
  s.rod([0, 0.075, 0.56], [0, 0.03, 0.68], 0.036, 0.006, '#d9b84a', 8);
  for (const e of [-1, 1]) {
    s.ball([e * 0.075, 0.11, 0.53], 0.018, '#14100c', [1, 1, 1], 6);
    s.rod([e * 0.06, -0.12, -0.15], [e * 0.06, -0.15, -0.36], 0.02, 0.014, '#d9b84a', 5);
  }
  for (let i = -2; i <= 2; i++) s.quad([i * 0.035 - 0.05, 0.01, -0.36], [i * 0.035 + 0.05, 0.01, -0.36], [i * 0.1 + 0.055, 0, -0.84 + Math.abs(i) * 0.04], [i * 0.1 - 0.055, 0, -0.84 + Math.abs(i) * 0.04], i % 2 ? '#b8622e' : RED);
  root.add(s.mesh(paint));
  const wings = [-1, 1].map((e) => {
    const inner = new THREE.Group();
    const outer = new THREE.Group();
    inner.position.set(e * 0.08, 0.05, 0);
    outer.position.x = e * 0.6;
    const [a, b] = [new Solid(), new Solid()];
    a.quad([0, 0, 0.22], [0, 0, -0.26], [e * 0.6, 0, -0.32], [e * 0.6, 0.02, 0.27], RED);
    a.rod([0, 0, 0.2], [e * 0.6, 0.01, 0.26], 0.04, 0.03, RED, 6);
    b.quad([0, 0.02, 0.27], [0, 0, -0.32], [e * 0.4, 0, -0.2], [e * 0.42, 0.01, 0.2], '#b8622e');
    b.rod([0, 0.01, 0.26], [e * 0.42, 0.01, 0.19], 0.03, 0.015, RED, 6);
    // Fingers: the dark quills at the tip.
    for (let i = 0; i < 5; i++) b.quad([e * 0.38, 0.004, 0.19 - i * 0.08], [e * 0.38, 0.004, 0.11 - i * 0.08], [e * (0.86 - i * 0.05), 0, -0.02 - i * 0.1], [e * (0.87 - i * 0.05), 0, 0.04 - i * 0.1], DARK);
    outer.add(b.mesh(paint));
    inner.add(a.mesh(paint), outer);
    root.add(inner);
    return { e, inner, outer };
  });
  return {
    root,
    flap(k) {
      for (const { e, inner, outer } of wings) {
        inner.rotation.z = e * (0.12 + k * 0.5);
        outer.rotation.z = e * (-0.1 + k * 0.4);
      }
    },
  };
}

/** Egrets in loose flocks and a pair of brown kites, circling wherever the boat goes. */
export function makeBirds(scene: THREE.Scene): { draw: (t: number, x: number, z: number, day: number) => void; /** One flock goes up from the water there, as they do for a crocodile. */ flush: (x: number, z: number) => void } {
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
  const from = new THREE.Vector3();
  let [clock, up] = [0, -99];
  const flush = (x: number, z: number) => {
    from.set(x, 0.3, z);
    up = clock;
  };
  const draw = (t: number, x: number, z: number, day: number) => {
    clock = t;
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
      const k1 = (t - up) / 8;
      if (f === 0 && k1 < 1) { // from the water to their place in the flock
        const [ex, ez] = [o.position.x, o.position.z];
        const rise = THREE.MathUtils.smoothstep(k1, 0, 1);
        o.position.set(from.x + (k - 3) * 0.9 + (ex - from.x) * rise, from.y + (o.position.y - from.y) * Math.sqrt(rise), from.z + (k % 3) * 0.9 + (ez - from.z) * rise);
        o.rotation.set(-0.35 * (1 - rise), Math.atan2(ex - from.x, ez - from.z), 0, 'YXZ');
      }
      o.scale.setScalar(kite ? 1.9 : 1.15);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { draw, flush };
}
