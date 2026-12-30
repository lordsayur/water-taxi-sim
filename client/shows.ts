import * as THREE from 'three';
import { FLIGHT, PICTURE, SHOW_FOR, dots, figures, newYear, pictureAt, type ShowKind } from '../shared/shows';

// The shows of New Year's Eve (shared/shows.ts): fireworks from one pool of sparks and a swarm of
// drones, both flown on the GPU. One draw call each while they are on, none the rest of the year.

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DRONES = 1700;
const SPARKS = 9000;
const G = 9.8;
const ease = (since: number) => THREE.MathUtils.smoothstep(since, 0, FLIGHT);
const any = (m: number) => (Math.random() * 2 - 1) * m;

const lights = (vertexShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms,
  vertexShader,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  // A white-hot middle in a coloured glow.
  fragmentShader: /* glsl */ `
    varying vec3 vColor; varying float vLit;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0 || vLit <= 0.0) discard;
      float core = smoothstep(0.5, 0.12, r);
      gl_FragColor = vec4((vColor * (pow(1.0 - r, 2.0) * 0.8 + core) + core * 0.3) * vLit, 1.0);
    }`,
});

export function makeShows(scene: THREE.Scene, boom: (wait: number, loud: number, crackle: boolean) => void) {
  const attr = (g: THREE.BufferGeometry, name: string, n: number, size: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const add = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial) => {
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 3;
    p.visible = false;
    scene.add(p);
    return p;
  };
  const uTall = { value: 720 };

  // Fireworks: where each spark starts, how fast, its colour, and [lit at, lasts, size, drag].
  const sky = new THREE.BufferGeometry();
  const [from, speed, tint, life] = [attr(sky, 'position', SPARKS, 3), attr(sky, 'speed', SPARKS, 3), attr(sky, 'tint', SPARKS, 3), attr(sky, 'life', SPARKS, 4)];
  const uTime = { value: 0 };
  const sparks = add(sky, lights(/* glsl */ `
    attribute vec3 speed; attribute vec3 tint; attribute vec4 life; uniform float uTime; uniform float uTall; varying vec3 vColor; varying float vLit;
    void main() {
      float a = uTime - life.x; float k = a / max(life.y, 0.001);
      vColor = tint; vLit = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      if (a < 0.0 || k >= 1.0) return;
      float d = life.w; float slow = (1.0 - exp(-d * a)) / d;
      vec3 p = position + speed * slow; p.y -= ${G.toFixed(1)} / d * (a - slow);
      vec4 v = viewMatrix * vec4(p, 1.0);
      // A ball, not a disc: the half that comes this way is brighter and bigger than the half that goes.
      float near = clamp((v.z - (viewMatrix * vec4(position, 1.0)).z) / 30.0, -1.0, 1.0);
      vLit = min(1.0, (1.0 - k) * 1.8) * (1.0 + 0.6 * near);
      gl_Position = projectionMatrix * v;
      gl_PointSize = clamp(life.z * (1.0 + 0.4 * near) * projectionMatrix[1][1] * 0.5 * uTall / max(-v.z, 0.5), 2.0, 40.0);
    }`, { uTime, uTall }));
  let [next, clock, due] = [0, 0, 0];
  const color = new THREE.Color();
  function spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, dim: number, born: number, lasts: number, size: number, drag: number): void {
    from.setXYZ(next, x, y, z);
    speed.setXYZ(next, vx, vy, vz);
    tint.setXYZ(next, c.r * dim, c.g * dim, c.b * dim);
    life.setXYZW(next, born, lasts, size, drag);
    next = (next + 1) % SPARKS;
  }
  const COLORS = ['#ff3b30', '#ffc72e', '#36e06f', '#38a8ff', '#c45cff', '#ff66b8', '#fff2d8', '#ff8a2a'];
  const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)];
  /** One shell: up from the river at (x, z), and open. */
  function shell(x: number, z: number, eye: THREE.Vector3): void {
    const [h, rise] = [75 + Math.random() * 60, 1.5 + Math.random() * 0.5];
    const slow = (1 - Math.exp(-0.5 * rise)) / 0.5;
    const up = (h + (G / 0.5) * (rise - slow)) / slow;
    color.set('#ffcf87');
    for (let i = 0; i < 14; i++) spark(x, 1, z, 0, up, 0, color, 0.8 - i * 0.05, clock + i * 0.03, rise, 1.3, 0.5);
    const kind = ['peony', 'peony', 'ring', 'willow', 'crackle', 'double'][Math.floor(Math.random() * 6)];
    const [a, b] = [new THREE.Color(kind === 'willow' ? '#ffb347' : pick()), new THREE.Color(pick())];
    const [count, tail, drag, lasts] = kind === 'willow' ? [90, 6, 1.1, 3.6] : kind === 'ring' ? [60, 3, 1.7, 2.1] : [150, 3, 1.8, 2.3];
    const [power, tilt] = [48 + Math.random() * 26, new THREE.Euler(any(1), any(3), any(1))];
    const way = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      // Evenly over a ball, or round a hoop.
      const [t, up01] = [i * 2.39996, 1 - (2 * (i + 0.5)) / count];
      if (kind === 'ring') way.set(Math.cos((i / count) * 2 * Math.PI), 0, Math.sin((i / count) * 2 * Math.PI)).applyEuler(tilt);
      else way.set(Math.cos(t) * Math.sqrt(1 - up01 * up01), up01, Math.sin(t) * Math.sqrt(1 - up01 * up01));
      const inner = kind === 'double' && i % 3 === 0;
      way.multiplyScalar(power * (inner ? 0.5 : 1) * (0.94 + Math.random() * 0.12) * (kind === 'willow' ? 0.62 : 1));
      const last = lasts * (0.8 + Math.random() * 0.3);
      for (let j = 0; j < tail; j++) spark(x, h, z, way.x, way.y, way.z, inner ? b : a, 1 - j / (tail + 1), clock + rise + j * 0.055, last, j ? 1.5 : 2.3, drag);
      if (kind === 'crackle' && i % 2) { // and each of these goes off again
        const s = (1 - Math.exp(-drag * 1.5)) / drag;
        spark(x + way.x * s + any(2), h + way.y * s - (G / drag) * (1.5 - s) + any(2), z + way.z * s + any(2), any(9), any(9), any(9), color, 1, clock + rise + 1.4 + Math.random() * 0.7, 0.18, 3, 2);
      }
    }
    for (const x of [from, speed, tint, life]) x.needsUpdate = true;
    const far = Math.hypot(eye.x - x, eye.y - h, eye.z - z);
    boom(rise + far / 340, Math.min(1, 170 / far), kind === 'crackle');
  }

  // Drones: each from its place in one picture to its place in the next.
  const swarm = new THREE.BufferGeometry();
  const [here, there, was, is, seed] = [attr(swarm, 'position', DRONES, 3), attr(swarm, 'there', DRONES, 3), attr(swarm, 'was', DRONES, 3), attr(swarm, 'tint', DRONES, 3), attr(swarm, 'seed', DRONES, 1)];
  for (let i = 0; i < DRONES; i++) seed.setX(i, Math.random());
  const uniforms = { uSince: { value: 0 }, uScale: { value: 1 }, uLit: { value: 1 }, uTall };
  const drones = add(swarm, lights(/* glsl */ `
    attribute vec3 there; attribute vec3 was; attribute vec3 tint; attribute float seed;
    uniform float uSince; uniform float uScale; uniform float uLit; uniform float uTall; varying vec3 vColor; varying float vLit;
    void main() {
      float k = smoothstep(0.0, 1.0, (uSince - seed * 1.2) / ${(FLIGHT - 1.2).toFixed(1)});
      vec3 p = mix(position, there, k);
      p.z += sin(k * 3.14159) * (seed - 0.5) * 34.0; // out of each other's way
      p += 0.12 * vec3(sin(uSince * 1.3 + seed * 40.0), cos(uSince * 1.1 + seed * 70.0), 0.0);
      vec4 v = modelViewMatrix * vec4(p, 1.0);
      // Those further off are dimmer and smaller, more than distance alone would have it.
      float near = clamp((v.z - (modelViewMatrix * vec4(0.0, 30.0, 0.0, 1.0)).z) / (22.0 * uScale), -1.0, 1.0);
      vColor = mix(was, tint, k); vLit = uLit * (1.0 - 0.55 * sin(k * 3.14159)) * (0.72 + 0.38 * near);
      gl_Position = projectionMatrix * v;
      gl_PointSize = clamp((1.75 + 0.45 * near) * uScale * projectionMatrix[1][1] * 0.5 * uTall / max(-v.z, 0.5), 2.0, 40.0);
    }`, uniforms));
  let pictures: { name: string; at: ReturnType<typeof dots> }[] = [];
  let shown = -2;
  /** Which way the picture faces and how big it is, before this flight and after it. */
  const stand = { yaw: 0, k: 1, yawWas: 0, kWas: 1 };
  /** Parked in rows on the ground, unlit. */
  const parked = Array.from({ length: DRONES }, (_, i) => ({ x: (i / DRONES - 0.5) * 60, y: -38, z: ((i % 16) - 8) * 1.5, color: '#000000' }));
  function setOff(i: number): void {
    shown = i;
    const spots = (k: number): { x: number; y: number; z?: number; color: string }[] => pictures[k]?.at ?? parked;
    const [a, b] = [spots(i < 0 ? pictures.length - 1 : i - 1), spots(i)];
    for (let k = 0; k < DRONES; k++) {
      here.setXYZ(k, a[k].x, a[k].y, a[k].z ?? 0);
      there.setXYZ(k, b[k].x, b[k].y, b[k].z ?? 0);
      color.set(a[k].color);
      was.setXYZ(k, color.r, color.g, color.b);
      color.set(b[k].color);
      is.setXYZ(k, color.r, color.g, color.b);
    }
    for (const x of [here, there, was, is]) x.needsUpdate = true;
  }

  return {
    /** The middle of it, for whoever wants to watch. */
    middle: new THREE.Vector3(),
    /** Every frame: the show that is on, `at` seconds in, over (x, z). Answers with what the drones are drawing. */
    draw(kind: ShowKind | null, at: number, x: number, z: number, camera: THREE.PerspectiveCamera, dt: number, tall: number): string {
      uTall.value = tall;
      clock += dt;
      uTime.value = clock;
      sparks.visible = kind === 'fireworks';
      drones.visible = kind === 'drones';
      if (kind === 'fireworks') {
        this.middle.set(x, 80, z);
        // Thick at midnight and at the end, in between now a few and now a volley; the last have time to fall.
        const thick = at < 25 || at > SHOW_FOR - 45;
        if (clock > due && at < SHOW_FOR - 5) {
          const side = Math.atan2(camera.position.x - x, camera.position.z - z);
          for (let i = CALM ? 1 : thick ? 2 : Math.random() < 0.2 ? 3 : 1; i > 0; i--) {
            const off = any(75);
            const deep = any(65); // some well in front of others
            shell(x + Math.cos(side) * off + Math.sin(side) * deep, z - Math.sin(side) * off + Math.cos(side) * deep, camera.position);
          }
          due = clock + (CALM ? 3 : thick ? 0.55 : 0.7 + Math.random() * 1.4);
        }
      }
      if (kind !== 'drones') {
        shown = -2;
        return '';
      }
      if (shown === -2) pictures = figures(newYear(new Date())).map((f) => ({ name: f.name, at: dots(f, DRONES) }));
      const { i, since } = pictureAt(at, pictures.length);
      if (i !== shown) {
        // Each picture is set up to face the player where they are now, no wider than an upright phone can show.
        const [dx, dz] = [camera.position.x - x, camera.position.z - z];
        const fresh = shown === -2;
        const yaw = Math.atan2(dx, dz);
        const k = Math.min(1.9, Math.max(0.5, (Math.hypot(dx, dz) * 0.53 * Math.min(1.3, camera.aspect)) / 51));
        const by = Math.atan2(Math.sin(yaw - stand.yaw), Math.cos(yaw - stand.yaw));
        Object.assign(stand, fresh ? { yaw, k, yawWas: yaw, kWas: k } : { yawWas: stand.yaw, kWas: stand.k, yaw: stand.yaw + by, k });
        setOff(i);
        // On the ground at the start: nothing to come down from.
        if (at < 6) here.array.set(there.array), was.array.fill(0);
      }
      const [yaw, k] = [stand.yawWas + (stand.yaw - stand.yawWas) * ease(since), stand.kWas + (stand.k - stand.kWas) * ease(since)];
      // Once up it stands in the sky like a thing, slowly turned one way and the other to be seen from the side.
      const turned = since < FLIGHT || i < 0 ? 0 : Math.sin(((since - FLIGHT) * 2 * Math.PI) / (PICTURE - FLIGHT)) * (CALM ? 0.2 : 0.52);
      drones.position.set(x, 40, z);
      drones.rotation.y = yaw + turned;
      drones.scale.setScalar(k);
      drones.updateMatrixWorld();
      this.middle.set(x, 40 + 30 * k, z);
      uniforms.uSince.value = since;
      uniforms.uScale.value = k;
      uniforms.uLit.value = Math.min(1, Math.max(0, (SHOW_FOR - at) / 3));
      return pictures[i]?.name ?? '';
    },
  };
}
