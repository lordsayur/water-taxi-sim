import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import boatUrl from './assets/boat.glb?url';
import {
  WAVES,
  WAKE,
  createWake,
  emitWake,
  waterAt,
  type Wake,
} from '../shared/waves';
import {
  BOAT,
  createBoat,
  floaterSpec,
  horizontalSpeed,
  pushAside,
  stepBody,
  stepBoat,
  type Body,
  type FloaterSpec,
} from '../shared/boat';
import { DEBRIS_COUNT, DEBRIS_TYPES, type DebrisType } from '../shared/debris';
import { DOCKS, berthPoint, dockedAt } from '../shared/docks';
import { createGame, stepGame, type Customer, type GameEvent, type GameState } from '../shared/game';

const STEP = 1 / 120;
const SUN = new THREE.Vector3(0.45, 0.55, 0.7).normalize();

const waveUniform = WAVES.map(([dx, dz, q, L]) => {
  const len = Math.hypot(dx, dz) || 1;
  return [dx / len, dz / len, q, L];
});

const skyGLSL = /* glsl */ `
vec3 sky(vec3 d) {
  vec3 horizon = vec3(0.62, 0.66, 0.66);
  vec3 zenith = vec3(0.14, 0.32, 0.66);
  vec3 col = mix(horizon, zenith, pow(max(d.y, 0.0), 0.45));
  float s = max(dot(d, uSun), 0.0);
  col += vec3(1.0, 0.9, 0.75) * (pow(s, 900.0) * 30.0 + pow(s, 12.0) * 0.3);
  return col;
}
`;

const gerstnerGLSL = /* glsl */ `
struct Gerstner { float dx; float dy; float dz; vec3 normal; float jacobian; };

Gerstner gerstner(vec2 p, float t) {
  float dx = 0.0; float dy = 0.0; float dz = 0.0;
  vec3 T = vec3(1.0, 0.0, 0.0);
  vec3 B = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < 4; i++) {
    vec3 w = uWave[i].xyz;
    float L = uWave[i].w;
    float dX = w.x; float dZ = w.y; float Q = w.z;
    float k = 6.28318530718 / L;
    float a = Q / k;
    float c = sqrt(9.81 / k);
    float f = k * (dX * p.x + dZ * p.y - c * t);
    float co = cos(f); float si = sin(f);
    dx += dX * a * co;
    dy += a * si;
    dz += dZ * a * co;
    T += vec3(-dX * dX * Q * si, dX * Q * co, -dX * dZ * Q * si);
    B += vec3(-dX * dZ * Q * si, dZ * Q * co, -dZ * dZ * Q * si);
  }
  Gerstner g;
  g.dx = dx; g.dy = dy; g.dz = dz;
  g.normal = normalize(cross(B, T));
  g.jacobian = T.x * B.z - T.z * B.x;
  return g;
}

// User-supplied wake feedback is factored out; see uWake loop in the shader.
`;

const wakeGLSL = /* glsl */ `
vec3 wakeAt(vec2 p, float t, out float foam) {
  float K = 6.28318530718 / ${WAKE.wavelength.toFixed(4)};
  float h = 0.0; vec2 grad = vec2(0.0); foam = 0.0;
  for (int i = 0; i < ${WAKE.count}; i++) {
    vec4 src = uWake[i];
    float speed = src.w;
    if (speed < 0.001) continue;
    float tau = t - src.z;
    if (tau < 0.0) continue;
    vec2 d = p - src.xy;
    float r = length(d);
    if (r < 1e-5) continue;
    float R = 0.7 + (speed / 3.0) * tau;
    float u = (r - R) / ${WAKE.width.toFixed(4)};
    if (abs(u) > 3.0) continue;
    float A = ${WAKE.amplitude.toFixed(4)} * min(speed / ${WAKE.fullSpeed.toFixed(4)}, 1.2) * exp(-tau / ${WAKE.decay.toFixed(4)}) / sqrt(1.0 + R);
    float e = exp(-u * u);
    float ph = K * (r - R);
    h += A * e * sin(ph);
    float dhdr = A * e * (K * cos(ph) - (2.0 * u / ${WAKE.width.toFixed(4)}) * sin(ph));
    grad += dhdr * d / r;
    float power = min(speed / ${WAKE.fullSpeed.toFixed(4)}, 1.0);
    foam += power * exp(-tau / 1.8) * exp(-(r * r) / pow(0.5 + 0.35 * tau, 2.0)) * step(0.25, tau);
  }
  foam += 0.45 * smoothstep(0.05, 0.12, h);
  return vec3(h, grad.x, grad.y);
}
`;

const waterVert = /* glsl */ `
uniform float uTime;
uniform vec4 uWave[4];
uniform vec4 uWake[${WAKE.count}];
varying vec2 vGrid;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vWakeSlope;
varying float vHeight;
varying float vFoam;
${gerstnerGLSL}
${wakeGLSL}
void main() {
  vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
  vGrid = world.xz;
  Gerstner g = gerstner(vGrid, uTime);
  float foam;
  vec3 wk = wakeAt(vGrid, uTime, foam);
  vec3 p = world + vec3(g.dx, g.dy + wk.x, g.dz);
  vHeight = g.dy + wk.x;
  vFoam = foam;
  vWakeSlope = wk.yz;
  vNormal = g.normal;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const waterFrag = /* glsl */ `
uniform vec3 uSun;
uniform float uTime;
uniform vec4 uWave[4];
uniform vec3 uCamera;
varying vec2 vGrid;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vWakeSlope;
varying float vHeight;
varying float vFoam;
${gerstnerGLSL}
${skyGLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash(i); float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
void main() {
  Gerstner g = gerstner(vGrid, uTime);
  vec3 n = normalize(vec3(g.normal.x / g.normal.y - vWakeSlope.x, 1.0, g.normal.z / g.normal.y - vWakeSlope.y));
  vec3 v = normalize(uCamera - vWorld);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  vec3 deep = vec3(0.018, 0.035, 0.022);
  vec3 crest = vec3(0.08, 0.10, 0.045);
  vec3 body = mix(deep, crest, clamp(vHeight / 0.5 + 0.5, 0.0, 1.0));
  body *= 0.5 + 0.5 * max(dot(n, uSun), 0.0);
  vec3 col = mix(body, sky(r), fres);
  col += vec3(0.3, 0.3, 0.27) * smoothstep(0.74, 0.62, g.jacobian);
  float grain = noise(vGrid * 2.3 + uTime * 0.5) * 0.5 + noise(vGrid * 7.1 - uTime * 0.8) * 0.5;
  col = mix(col, vec3(0.7, 0.72, 0.66), 0.85 * smoothstep(1.0 - vFoam, 1.2 - vFoam, grain));
  float dist = length(vWorld.xz - uCamera.xz);
  float fog = 1.0 - exp(-pow(dist * 0.009, 2.0));
  vec3 toCam = normalize(vWorld - uCamera);
  col = mix(col, sky(normalize(vec3(-toCam.x, 0.0, -toCam.z))), fog);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const skyFrag = /* glsl */ `
uniform vec3 uSun;
varying vec3 vDir;
${skyGLSL}
void main() {
  gl_FragColor = vec4(sky(normalize(vDir)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const canvas = document.getElementById('app') as HTMLCanvasElement;
canvas.style.touchAction = 'none';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);

const wake: Wake = createWake();
const wakeUniform = Array.from({ length: WAKE.count }, () => new THREE.Vector4());
const waveUniforms = waveUniform.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3]));

const waterUniforms: Record<string, THREE.IUniform> = {
  uTime: { value: 0 },
  uCamera: { value: new THREE.Vector3() },
  uSun: { value: SUN },
  uWave: { value: waveUniforms },
  uWake: { value: wakeUniform },
};

const CELL = 240 / 400;
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240, 400, 400).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({ uniforms: waterUniforms, vertexShader: waterVert, fragmentShader: waterFrag }),
);
water.frustumCulled = false;
scene.add(water);

const skyUniforms: Record<string, THREE.IUniform> = { uSun: { value: SUN } };
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(500, 32, 16),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: skyVert,
    fragmentShader: skyFrag,
    side: THREE.BackSide,
    depthWrite: false,
  }),
);
scene.add(skyDome);

scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x2a3a2a, 1.2));
const sunLight = new THREE.DirectionalLight(0xffffff, 2.5);
sunLight.position.copy(SUN).multiplyScalar(50);
scene.add(sunLight);

const boat = createBoat([0, 0, 0]);
const boatGroup = new THREE.Group();

// Depth-only material for the hull's WaterMask: writes depth, no colour, so water
// fragments behind the opening fail the depth test (plan 6.5 A).
const waterMaskMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

// boat.glb source: an OBJ in 3ds-Max axes (Y-up on import), 270 units long on +X
// with the bow at +X and a built-in outboard at the stern. Scale to 8 m, yaw so the
// bow faces +z (three.js forward), then recentre on the hull and sit the hull keel
// at -0.55 m. Anchor on the hull, not the whole scene: the outboard hangs below the
// keel and overhangs the stern, so the scene bounds would leave the hull floating
// high and pushed off-centre. The WaterMask node is the cockpit cap generated from
// the hull rim. The Engine node is the outboard, split out of the hull and pivoted
// on its swivel axis so steering turns it.
let engine: THREE.Object3D | null = null;
let engineAngle = 0;
new GLTFLoader().load(boatUrl, (gltf) => {
  const model = gltf.scene;
  model.scale.setScalar(8 / new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).x);
  model.rotation.y = -Math.PI / 2;
  model.updateMatrixWorld(true);
  const hullBox = new THREE.Box3();
  model.traverse((o) => {
    if (o.name === 'BoatHull') hullBox.setFromObject(o);
    if (o.name === 'Engine') engine = o;
  });
  const box = hullBox.isEmpty() ? new THREE.Box3().setFromObject(model) : hullBox;
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -0.55 - box.min.y, -center.z);
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.name === 'WaterMask') {
      o.material = waterMaskMat;
      o.renderOrder = 1;
    } else {
      o.renderOrder = 0;
      const m = o.material as THREE.MeshStandardMaterial;
      m.roughness = 0.7;
      m.metalness = 0.1;
    }
  });
  boatGroup.add(model);
  if (!engine) console.warn('boat.glb has no Engine node; re-run scripts/split-engine.mjs to restore steering');
});

water.renderOrder = 2;
scene.add(boatGroup);

// Every custom model exported from the Ravenfield pack, keyed by basename
// ("house_a", "pier_ramp", ...). import.meta.glob keeps this in sync with
// tools/export_models.py without a hand-maintained list.
const modelUrls = import.meta.glob('./assets/models/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const models = new Map<string, THREE.Object3D>();
const gltfLoader = new GLTFLoader();

function modelName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.glb'.length);
}

async function loadModels(): Promise<void> {
  await Promise.all(
    Object.entries(modelUrls).map(async ([path, url]) => {
      const gltf = await gltfLoader.loadAsync(url);
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.renderOrder = 0;
          // The pack ships unlit-ish Diffuse materials; a touch of roughness
          // keeps them from blowing out under the game sun.
          const m = o.material as THREE.MeshStandardMaterial;
          if (m.isMeshStandardMaterial) {
            m.roughness = Math.max(m.roughness, 0.8);
            m.metalness = 0;
          }
        }
      });
      models.set(modelName(path), gltf.scene);
    }),
  );
  buildVillage();
  buildDocks();
}

function instance(name: string): THREE.Object3D | null {
  const src = models.get(name);
  return src ? src.clone(true) : null;
}

// The custom pack's buildings, scaled to sit beside an 8 m boat. Each entry is
// [model, x, z, yawDegrees]. Y is left at the model keel so stilts meet water.
const VILLAGE_SCALE = 0.45;
const VILLAGE: [string, number, number, number][] = [
  ['house_a', 26, 30, -20],
  ['house_b', 48, 10, 35],
  ['house_c', -32, 44, 15],
  ['house_f', -50, 18, -40],
  ['house_g', 64, 44, 80],
  ['pondok', 36, 52, 10],
  ['restaurant', -24, -36, 160],
  ['school', 78, -20, -120],
  ['tambing', 12, 66, 25],
  ['tower', -62, -44, 200],
  ['billboard', 42, -48, 180],
];

function buildVillage(): void {
  for (const [name, x, z, yaw] of VILLAGE) {
    const obj = instance(name);
    if (!obj) continue;
    obj.position.set(x, 0, z);
    obj.rotation.y = THREE.MathUtils.degToRad(yaw);
    obj.scale.setScalar(VILLAGE_SCALE);
    scene.add(obj);
  }
}

// The pier kit, assembled: the split Pier.blend parts, positioned as authored
// (source Blender world -> three.js is (x, y, z) -> (x, z, -y)). The pillars are
// ~9.75 m tall, so the deck is dropped to ~1.2 m above the waterline and the
// rest of each stilt sits below the surface, which reads as a jetty.
const PIER_DECK_TOP = 10.05;
const PIER_DECK_Y = 1.2;
const PIER_PARTS: [string, [number, number, number]][] = [
  ['pier_pillar_a', [0, 0, -1.5]],
  ['pier_pillar_b', [0, 0, 1.5]],
  ['pier_ramp', [0, 9.75, 0]],
  ['pier_rail', [-1.37, 10.05, 0]],
  ['pier_shield', [-1.265, 10.37, 0.495]],
];

function pierAssembly(): THREE.Group {
  const g = new THREE.Group();
  for (const [name, [px, py, pz]] of PIER_PARTS) {
    const part = instance(name);
    if (!part) continue;
    part.position.set(px, py, pz);
    g.add(part);
  }
  return g;
}

function buildDocks(): void {
  for (const dock of DOCKS) {
    const group = new THREE.Group();
    // Tile the 6 m pier along the dock's length so it spans dock.size[2].
    const span = Math.ceil(dock.size[2] / 6);
    const spacing = dock.size[2] / span;
    for (let i = 0; i < span; i++) {
      const seg = pierAssembly();
      seg.position.z = (i - (span - 1) / 2) * spacing;
      group.add(seg);
    }
    group.position.set(dock.pos[0], PIER_DECK_Y - PIER_DECK_TOP, dock.pos[2]);
    group.rotation.y = dock.yaw;
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.renderOrder = 0;
    });
    scene.add(group);
  }
}

interface Debris {
  type: DebrisType;
  spec: FloaterSpec;
  body: Body;
  mesh: THREE.Mesh;
}
const debris: Debris[] = [];
for (let i = 0; i < DEBRIS_COUNT; i++) {
  const type = DEBRIS_TYPES[i % DEBRIS_TYPES.length];
  const geo =
    type.shape === 'cylinder'
      ? new THREE.CylinderGeometry(type.dims[0] / 2, type.dims[0] / 2, type.dims[2], 10).rotateX(Math.PI / 2)
      : type.shape === 'sphere'
        ? new THREE.SphereGeometry(type.dims[0] / 2, 10, 8)
        : new THREE.BoxGeometry(type.dims[0], type.dims[1], type.dims[2]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: type.color, roughness: 0.9 }));
  mesh.renderOrder = 0;
  scene.add(mesh);
  debris.push({
    type,
    spec: floaterSpec(type.dims, type.density),
    body: createBoat([(Math.random() - 0.5) * 50, 0, 6 + Math.random() * 70], Math.random() * Math.PI * 2),
    mesh,
  });
}

// Passengers: a capsule per customer. Waiting ones stand on their dock pier;
// aboard ones are parented to the boat so they heave with the hull for free.
void loadModels();
const SEATED: [number, number, number][] = [
  [0.35, 0.95, 0.6],
  [-0.35, 0.95, 0.6],
  [0.35, 0.95, -0.6],
  [-0.35, 0.95, -0.6],
];
const WAITING_COLOR = 0x2f7fd0;
const ABOARD_COLOR = 0x30b56a;
const passengerGeo = new THREE.CapsuleGeometry(0.22, 1.1, 4, 8).translate(0, 0.85, 0);
const passengers = new Map<number, THREE.Mesh>();

function passengerMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    passengerGeo,
    new THREE.MeshStandardMaterial({ color: WAITING_COLOR, roughness: 0.8 }),
  );
  mesh.renderOrder = 0;
  return mesh;
}

// One reusable destination marker: a translucent beacon at the target berth.
const marker = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.35, 8, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
);
marker.visible = false;
marker.renderOrder = 1;
scene.add(marker);

const UP = new THREE.Vector3(0, 1, 0);
const waitingLocal = new THREE.Vector3();
function placeWaiting(mesh: THREE.Mesh, customer: Customer) {
  const dock = DOCKS[customer.from];
  waitingLocal.set(1.2, 0.6, ((customer.id % 5) - 2) * 1.5).applyAxisAngle(UP, dock.yaw);
  mesh.position.set(dock.pos[0] + waitingLocal.x, dock.pos[1] + 0.6, dock.pos[2] + waitingLocal.z);
}

function recycleFar() {
  for (const d of debris) {
    const dx = d.body.pos[0] - boat.pos[0];
    const dz = d.body.pos[2] - boat.pos[2];
    if (Math.hypot(dx, dz) <= 90) continue;
    const yaw = Math.random() * Math.PI * 2;
    d.body.pos = [
      boat.pos[0] + (Math.random() - 0.5) * 60,
      d.spec.offset,
      boat.pos[2] + 40 + Math.random() * 40,
    ];
    d.body.vel = [0, 0, 0];
    d.body.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    d.body.omega = [0, 0, 0];
  }
}

const held = new Set<string>();
addEventListener('keydown', (e) => held.add(e.code));
addEventListener('keyup', (e) => held.delete(e.code));

// Touch devices get two sliders instead of a keyboard: a vertical throttle on
// the left and a horizontal steer on the right, each normalised to [-1, 1] and
// blended into the throttle/steer the frame loop already computes.
const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
const touchInput = { throttle: 0, steer: 0 };
const DEADZONE = 0.12;
if (isTouch) {
  document.body.classList.add('touch');

  // Generic one-axis slider: thumb travels along `axis`, sets `value` to the
  // normalised position in [-1, 1]. Returns without event handlers if absent.
  const slider = (id: string, axis: 'x' | 'y'): void => {
    const track = document.getElementById(id);
    if (!track) return;
    const knob = track.querySelector<HTMLElement>('.knob')!;
    let pointer: number | null = null;

    const update = (e: PointerEvent) => {
      const rect = track.getBoundingClientRect();
      const half = axis === 'x' ? rect.width / 2 : rect.height / 2;
      const knobHalf = axis === 'x' ? knob.offsetWidth / 2 : knob.offsetHeight / 2;
      const max = half - knobHalf;
      const center = axis === 'x' ? rect.left + half : rect.top + half;
      let d = (axis === 'x' ? e.clientX - center : e.clientY - center);
      d = Math.max(-max, Math.min(max, d));
      let v = d / max;
      if (Math.abs(v) < DEADZONE) v = 0;
      // Vertical: screen y is down, so throttle up is negative y.
      touchInput[id === 'throttle' ? 'throttle' : 'steer'] = axis === 'x' ? v : -v;
      knob.style.transform = axis === 'x' ? `translateX(${d}px)` : `translateY(${d}px)`;
    };
    const release = () => {
      pointer = null;
      knob.style.transform = '';
      if (id === 'throttle') touchInput.throttle = 0;
      else touchInput.steer = 0;
    };

    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pointer = e.pointerId;
      track.setPointerCapture(e.pointerId);
      update(e);
    });
    track.addEventListener('pointermove', (e) => {
      if (e.pointerId === pointer) update(e);
    });
    track.addEventListener('pointerup', release);
    track.addEventListener('pointercancel', release);
    track.addEventListener('lostpointercapture', release);
    track.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  slider('throttle', 'y');
  slider('steer', 'x');
}

const game: GameState = createGame(DOCKS, 0);
const hud = {
  score: document.getElementById('hud-score'),
  delivered: document.getElementById('hud-delivered'),
  time: document.getElementById('hud-time'),
  objective: document.getElementById('hud-objective'),
  prompt: document.getElementById('hud-prompt'),
};
let lastHud = '';

function passengerIdSet(list: Customer[]): Set<number> {
  return new Set(list.map((c) => c.id));
}

function syncPassengers() {
  const waitingIds = passengerIdSet(game.waiting);
  const aboardIds = passengerIdSet(game.aboard);
  for (const [id, mesh] of passengers) {
    if (!waitingIds.has(id) && !aboardIds.has(id)) {
      mesh.removeFromParent();
      passengers.delete(id);
    }
  }
  for (const c of game.waiting) {
    let mesh = passengers.get(c.id);
    if (!mesh) {
      mesh = passengerMesh();
      passengers.set(c.id, mesh);
    }
    if (mesh.parent !== scene) scene.add(mesh);
    (mesh.material as THREE.MeshStandardMaterial).color.setHex(WAITING_COLOR);
    placeWaiting(mesh, c);
    mesh.visible = true;
  }
  let seat = 0;
  for (const c of game.aboard) {
    let mesh = passengers.get(c.id);
    if (!mesh) {
      mesh = passengerMesh();
      passengers.set(c.id, mesh);
    }
    if (mesh.parent !== boatGroup) boatGroup.add(mesh);
    (mesh.material as THREE.MeshStandardMaterial).color.setHex(ABOARD_COLOR);
    const [sx, sy, sz] = SEATED[Math.min(seat, SEATED.length - 1)];
    mesh.position.set(sx, sy, sz);
    mesh.rotation.y = 0;
    seat++;
  }

  const target = game.aboard[0];
  if (target) {
    const b = berthPoint(DOCKS[target.to]);
    marker.position.set(b[0], 4, b[2]);
    marker.visible = true;
  } else {
    marker.visible = false;
  }
}

function updateHud(prompt: string) {
  if (!hud.score) return;
  const objective = game.aboard.length
    ? `Deliver to ${[...new Set(game.aboard.map((c) => DOCKS[c.to].name))].join(', ')}`
    : game.waiting.length
      ? `Pick up at ${DOCKS[game.waiting[0].from].name}`
      : 'Cruise';
  const key = `${game.score}|${game.delivered}|${Math.floor(game.elapsed)}|${objective}|${prompt}`;
  if (key === lastHud) return;
  lastHud = key;
  hud.score!.textContent = String(game.score);
  hud.delivered!.textContent = String(game.delivered);
  hud.time!.textContent = `${Math.floor(game.elapsed)}s`;
  hud.objective!.textContent = objective;
  hud.prompt!.textContent = prompt;
}

let prompt = '';
function applyEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'pickup') prompt = `${DOCKS[e.customer.from].name}: passenger boarded`;
    else prompt = `Delivered +${e.fare}`;
  }
  if (!events.length) return;
  const shown = prompt;
  setTimeout(() => {
    if (prompt === shown) prompt = '';
  }, 1500);
}

const orbit = { yaw: 0, pitch: 0.33, distance: 15 };
let camHeading = 0;
// Track active pointers so one finger orbits and two pinch to zoom. A single
// `dragging` flag is not enough: on touch the second finger arrives on the same
// canvas and must not be read as an orbit drag.
const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 2) pinchDist = pointerDistance();
});
function pointerDistance(): number {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function endPointer(e: PointerEvent) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  if (pointers.size === 1) {
    orbit.yaw -= (e.clientX - prev.x) * 0.006;
    orbit.pitch = Math.min(1.45, Math.max(0.05, orbit.pitch + (e.clientY - prev.y) * 0.006));
  } else if (pointers.size === 2 && pinchDist > 0) {
    prev.x = e.clientX;
    prev.y = e.clientY;
    const d = pointerDistance();
    if (d > 0) orbit.distance = Math.min(80, Math.max(5, orbit.distance * (pinchDist / d)));
    pinchDist = d;
    return;
  }
  prev.x = e.clientX;
  prev.y = e.clientY;
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    orbit.distance = Math.min(80, Math.max(5, orbit.distance * Math.exp(e.deltaY * 0.001)));
  },
  { passive: false },
);
canvas.addEventListener('dblclick', () => {
  orbit.yaw = 0;
  orbit.pitch = 0.33;
  orbit.distance = 15;
});

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let t = 0;
let acc = 0;
let last = performance.now() / 1000;

const boatWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 1);
const debrisWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 0);

function frame() {
  const now = performance.now() / 1000;
  const dt = Math.min(now - last, 0.1);
  acc = Math.min(acc + dt, 0.5);
  last = now;

  const keyThrottle = held.has('KeyW') || held.has('ArrowUp') ? 1 : held.has('KeyS') || held.has('ArrowDown') ? BOAT.reverse : 0;
  const keySteer = held.has('KeyA') || held.has('ArrowLeft') ? -1 : held.has('KeyD') || held.has('ArrowRight') ? 1 : 0;
  // Keyboard wins when used; otherwise the touch sliders drive. Reverse is
  // capped at BOAT.reverse, matching the keyboard's S key.
  const throttle = keyThrottle !== 0 ? keyThrottle : touchInput.throttle > 0 ? touchInput.throttle : touchInput.throttle * -BOAT.reverse;
  const steer = keySteer !== 0 ? keySteer : touchInput.steer;

  while (acc >= STEP) {
    stepBoat(boat, STEP, t, { throttle, steer }, boatWater);
    emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), t);
    for (const d of debris) {
      stepBody(d.spec, d.body, STEP, t, debrisWater);
      pushAside(boat, d.body, Math.max(d.type.dims[0], d.type.dims[2]) / 2);
    }
    applyEvents(stepGame(game, dockedAt(boat), DOCKS, t, STEP));
    t += STEP;
    acc -= STEP;
  }

  for (let i = 0; i < WAKE.count; i++) {
    const j = i * 4;
    wakeUniform[i].set(wake.sources[j], wake.sources[j + 1], wake.sources[j + 2], wake.sources[j + 3]);
  }
  waterUniforms.uTime.value = t;
  waterUniforms.uCamera.value.copy(camera.position);
  water.position.x = Math.round(boat.pos[0] / CELL) * CELL;
  water.position.z = Math.round(boat.pos[2] / CELL) * CELL;

  boatGroup.position.set(boat.pos[0], boat.pos[1], boat.pos[2]);
  boatGroup.quaternion.set(boat.q[0], boat.q[1], boat.q[2], boat.q[3]);
  if (engine) {
    engineAngle += (steer * BOAT.maxSteer - engineAngle) * (1 - Math.exp(-dt * 12));
    engine.rotation.y = engineAngle;
  }
  for (const d of debris) {
    d.mesh.position.set(d.body.pos[0], d.body.pos[1], d.body.pos[2]);
    d.mesh.quaternion.set(d.body.q[0], d.body.q[1], d.body.q[2], d.body.q[3]);
  }
  recycleFar();
  syncPassengers();
  updateHud(prompt);

  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(boatGroup.quaternion);
  const heading = Math.atan2(fwd.x, fwd.z);
  const wrap = Math.atan2(Math.sin(heading - camHeading), Math.cos(heading - camHeading));
  camHeading += wrap * (1 - Math.exp(-dt * 2.5));

  const a = camHeading + orbit.yaw;
  const target = new THREE.Vector3(boat.pos[0], boat.pos[1] + 1, boat.pos[2]);
  camera.position.set(
    target.x - Math.sin(a) * Math.cos(orbit.pitch) * orbit.distance,
    target.y + Math.sin(orbit.pitch) * orbit.distance,
    target.z - Math.cos(a) * Math.cos(orbit.pitch) * orbit.distance,
  );
  camera.lookAt(target);
  skyDome.position.copy(camera.position);

  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
