import * as THREE from 'three';
import { WAVES, WAKE, createWake, type Wake } from '../shared/waves';

// The ocean, sky and lighting, factored out of client/main.ts so both the game
// and the Storybook stories build the exact same water. Anything that renders a
// model next to the water imports from here, so relative height is never a
// duplicated guess.

export interface SceneBuild {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  waterUniforms: Record<string, THREE.IUniform>;
  /** Advance the wave/wake uniforms to `t` seconds and recentre the water on (x, z). */
  update: (t: number, focusX: number, focusZ: number) => void;
  wake: Wake;
  resize: (width: number, height: number) => void;
}

export const SUN = new THREE.Vector3(0.45, 0.55, 0.7).normalize();

// The grid step the water plane snaps to as it follows the camera. Exported so
// callers can place the plane identically.
export const CELL = 240 / 400;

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
    float power = min(speed / ${WAKE.fullSpeed.toFixed(4)}, 1.0);
    // Foam is the prop wash: a narrow disc at each source position, summed along
    // the boat's path so a straight run leaves a straight, constant-width strip
    // that lasts as long as the wake. It is computed BEFORE the wake-ring guard
    // below: that guard skips a source once the ring has swept past the point,
    // and applying it here would cut the foam trail off a couple of seconds
    // behind the boat.
    float prop = exp(-(r * r) / ${WAKE.foamWidth.toFixed(4)});
    foam += ${WAKE.foamStrength.toFixed(4)} * power * exp(-tau / ${WAKE.foamDecay.toFixed(4)}) * prop * step(0.25, tau);

    float R = 0.7 + (speed / 3.0) * tau;
    float u = (r - R) / ${WAKE.width.toFixed(4)};
    if (abs(u) > 3.0) continue;
    float A = ${WAKE.amplitude.toFixed(4)} * min(speed / ${WAKE.fullSpeed.toFixed(4)}, 1.2) * exp(-tau / ${WAKE.decay.toFixed(4)}) / sqrt(1.0 + R);
    float e = exp(-u * u);
    float ph = K * (r - R);
    h += A * e * sin(ph);
    float dhdr = A * e * (K * cos(ph) - (2.0 * u / ${WAKE.width.toFixed(4)}) * sin(ph));
    grad += dhdr * d / r;
  }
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
  // Foam coverage tracks the foam amount directly, so a fading tail is a thinner
  // but still continuous strip rather than breaking up into specks.
  float foamCover = clamp(vFoam, 0.0, 1.0);
  col = mix(col, vec3(0.8, 0.82, 0.78), 0.9 * foamCover * smoothstep(0.28, 0.88, grain));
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

/**
 * Build a scene with the game's ocean, sky and lighting on the given canvas.
 * The water plane holds a flat still surface when `wake` has no sources, so this
 * works standalone; pass a shared wake to show a boat's trail.
 */
export function buildOceanScene(
  canvas: HTMLCanvasElement,
  opts: { wake?: Wake; size?: number } = {},
): SceneBuild {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);

  const wake = opts.wake ?? createWake();
  const wakeUniform = Array.from({ length: WAKE.count }, () => new THREE.Vector4());
  const waveUniforms = waveUniform.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3]));

  const waterUniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uCamera: { value: new THREE.Vector3() },
    uSun: { value: SUN },
    uWave: { value: waveUniforms },
    uWake: { value: wakeUniform },
  };

  const size = opts.size ?? 240;
  const seg = Math.min(400, Math.round(size / CELL));
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms: waterUniforms, vertexShader: waterVert, fragmentShader: waterFrag }),
  );
  water.frustumCulled = false;
  water.renderOrder = 2;
  scene.add(water);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN } },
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

  function update(t: number, focusX: number, focusZ: number) {
    for (let i = 0; i < WAKE.count; i++) {
      const j = i * 4;
      wakeUniform[i].set(wake.sources[j], wake.sources[j + 1], wake.sources[j + 2], wake.sources[j + 3]);
    }
    waterUniforms.uTime.value = t;
    waterUniforms.uCamera.value.copy(camera.position);
    water.position.x = Math.round(focusX / CELL) * CELL;
    water.position.z = Math.round(focusZ / CELL) * CELL;
    skyDome.position.copy(camera.position);
  }

  function resize(width: number, height: number) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  return { renderer, scene, camera, waterUniforms, update, wake, resize };
}

/**
 * The game's chase orbit, as a free function so a story can drive the camera the
 * same way the frame loop does.
 */
export function orbitCamera(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  yaw: number,
  pitch: number,
  distance: number,
): void {
  const a = yaw;
  camera.position.set(
    target.x - Math.sin(a) * Math.cos(pitch) * distance,
    target.y + Math.sin(pitch) * distance,
    target.z - Math.cos(a) * Math.cos(pitch) * distance,
  );
  camera.lookAt(target);
}

export interface OrbitState {
  yaw: number;
  pitch: number;
  distance: number;
}

export interface OrbitLimits {
  minPitch?: number;
  maxPitch?: number;
  minDistance?: number;
  maxDistance?: number;
}

const ORBIT_DEFAULTS = { minPitch: 0.05, maxPitch: 1.45, minDistance: 5, maxDistance: 80 };

/**
 * Drag to orbit, wheel or pinch to zoom, double-click to reset. The same
 * interaction the game uses, so a story's camera behaves like the game's.
 * Returns the live state (mutated in place) and a dispose function.
 */
export function attachOrbit(
  el: HTMLElement,
  initial: OrbitState,
  limits: OrbitLimits = {},
): { state: OrbitState; reset: () => void; dispose: () => void } {
  const l = { ...ORBIT_DEFAULTS, ...limits };
  const state: OrbitState = { ...initial };
  const home: OrbitState = { ...initial };

  // Track active pointers so one finger orbits and two pinch. A single dragging
  // flag is not enough: on touch the second finger arrives on the same element
  // and must not be read as an orbit drag.
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist = 0;

  const distance = (): number => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function onDown(e: PointerEvent) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture(e.pointerId);
    if (pointers.size === 2) pinchDist = distance();
  }

  function release(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
  }

  function onMove(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (pointers.size === 1) {
      state.yaw -= (e.clientX - prev.x) * 0.006;
      state.pitch = Math.min(l.maxPitch, Math.max(l.minPitch, state.pitch + (e.clientY - prev.y) * 0.006));
    } else if (pointers.size === 2 && pinchDist > 0) {
      prev.x = e.clientX;
      prev.y = e.clientY;
      const d = distance();
      if (d > 0) state.distance = Math.min(l.maxDistance, Math.max(l.minDistance, state.distance * (pinchDist / d)));
      pinchDist = d;
      return;
    }
    prev.x = e.clientX;
    prev.y = e.clientY;
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    state.distance = Math.min(l.maxDistance, Math.max(l.minDistance, state.distance * Math.exp(e.deltaY * 0.001)));
  }

  function reset() {
    Object.assign(state, home);
  }

  function onDouble() {
    reset();
  }

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('dblclick', onDouble);

  return {
    state,
    reset,
    dispose() {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', release);
      el.removeEventListener('pointercancel', release);
      el.removeEventListener('lostpointercapture', release);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('dblclick', onDouble);
    },
  };
}