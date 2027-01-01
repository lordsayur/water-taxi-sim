import * as THREE from 'three';
import { LIGHT_WAVES, WAVES, WAKE, createWake, packWakes, type PackedWakes, type Wake } from '../shared/waves';
import { HAZE, HAZE_DENSITY, setNight, setRich } from './weather';
import { GLARE, makeFilm, makeSkyLight, type AirUniforms } from './realism';
import { skyAt } from './daylight';
import { FOAM_SPAN, makeFoam } from './foam';
import sceneJson from './scene.manifest.json';

// The static environment (sun, hemisphere light, camera lens, water size) is
// authored in assets/blender/templates/game_scene.blend and baked to
// client/scene.manifest.json by tools/export_scene.py. The procedural water/sky
// GLSL below stays code; only these numbers are data.
interface SceneEnv {
  sun: { dir: [number, number, number]; color: [number, number, number]; intensity: number };
  hemisphere: { sky: [number, number, number]; ground: [number, number, number]; intensity: number };
  camera: { fov: number; near: number; far: number };
  water: { size: number; cell: number };
}
const SCENE = sceneJson as unknown as SceneEnv;

// The ocean, sky and lighting, factored out of client/main.ts so both the game
// and the Storybook stories build the exact same water. Anything that renders a
// model next to the water imports from here, so relative height is never a
// duplicated guess.

/** `auto` finds what the device can hold; the others stay put. `high` is the realistic picture. */
export type Graphics = 'auto' | 'high' | 'medium' | 'low';

export interface SceneBuild {
  /** Draws the waves at this share of their height. */
  setSwell: (share: number) => void;
  /** Cheaper water for slow devices: a coarser surface, no wake in its shape (the foam still shows it), simpler
   * ripples. `few` leaves out the short waves too, as `setSea` does. */
  setLightWater: (on: boolean, few: boolean) => void;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  waterUniforms: Record<string, THREE.IUniform>;
  /** Advance the wave/wake uniforms to `t` seconds and recentre the water on (x, z).
   * `wakes` are the trails to draw; this scene's own `wake` when left out. */
  update: (t: number, focusX: number, focusZ: number, wakes?: Wake[]) => void;
  wake: Wake;
  resize: (width: number, height: number) => void;
  /** Draw a frame: the water's mirror image of the scene first, then the scene. */
  render: () => void;
  /** Redraw the sun's shadow map (it is static between calls; `update` also calls this
   * whenever the focus has moved a few metres). Call after adding scenery. */
  invalidateShadows: () => void;
  /** Compile every shader the scene needs without blocking the page. Await it before the
   * first `render`, or that frame freezes while the driver compiles them all. */
  compile: () => Promise<void>;
  setGraphics: (g: Graphics) => void;
  /** Whether this device is on the lightest picture: leave out what it can do without. */
  isLight: () => boolean;
  /** The picture is changing its level and the last one stays up: nothing may be drawn on the canvas. */
  busy: () => boolean;
  /** The picture now, 0 the lightest to 3. */
  picture: () => number;
  /** Set the time of day, in hours (0 to 24): sun, moon, sky, haze and every light. */
  setHour: (hour: number) => void;
  /** The weather, each 0 to 1: rain on the water, cloud that greys and dims, fog lying on the river. */
  setAir: (air: { rain: number; cloud: number; mist: number }) => void;
  /** Lightning: how bright just now, 0 to 1. */
  setFlash: (k: number) => void;
  /** A clearer day, for whoever has climbed high enough to see far. */
  setLookout: (on: boolean) => void;
  /** Where the player's hull is this frame: the water keeps out of it, and takes the colour of
   * her neon (black for none) and her headlamp (`spot`, 0 to 1) after dark. */
  setHull: (world: THREE.Matrix4, size: { length: number; beam: number }, glow: THREE.Color, spot: number, hovers?: boolean) => void;
}

/** Objects on this layer are left out of the water's mirror image (the water itself,
 * wires, name tags): anything not worth drawing twice. */
export const NO_REFLECT = 1;

export const SUN = new THREE.Vector3(...SCENE.sun.dir).normalize();

// The water grid along one axis, from the boat outwards: bands of [reach, cell] metres, the
// cells doubling where the swell is too far off to need them. The plane follows the boat in
// steps of the coarsest cell, so every vertex keeps to fixed spots and the waves never swim.
const CELL = SCENE.water.cell;
const SNAP = CELL * 4;
const HORIZON = 1500;
const grid = (cells: number[]) => {
  const half: number[] = [0];
  for (const [i, reach] of [24, 60, 120].entries()) {
    const cell = cells[i] * CELL;
    const from = half[half.length - 1];
    const n = Math.round((reach - from) / cell);
    for (let i = 1; i <= n; i++) half.push(from + i * cell);
  }
  const [edge, OUT] = [half[half.length - 1], 9];
  for (let i = 1; i <= OUT; i++) half.push(edge + (HORIZON - edge) * (i / OUT) ** 3);
  return [...half.slice(1).reverse().map((v) => -v), ...half];
};

const waveUniform = WAVES.map(([dx, dz, q, L]) => {
  const len = Math.hypot(dx, dz) || 1;
  return [dx / len, dz / len, q, L];
});

// The hour of the day as the shaders see it, shared by the water and the sky. uSun is whatever
// lights the scene (the moon by night), uSunDisc the sun itself, uDay 1 by day and 0 by night.
const skyGLSL = /* glsl */ `
uniform vec3 uHaze;
uniform vec3 uZenith;
uniform vec3 uSunDisc;
uniform vec3 uSunTint;
uniform float uDay;
uniform float uCloud;
uniform float uFlash;
vec3 sky(vec3 d) {
  vec3 col = mix(uHaze, uZenith, pow(max(d.y, 0.0), 0.55));
  float s = max(dot(d, uSunDisc), 0.0);
  // The low sun sets its own side of the sky alight, along the horizon most.
  float low = 1.0 - smoothstep(0.04, 0.45, uSunDisc.y);
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSunDisc.xz));
  col += uSunTint * low * (0.45 * pow(s, 6.0) + 0.3 * side * side * side * exp(-max(d.y, 0.0) * 7.0));
  col += vec3(0.55, 0.62, 0.8) * uFlash * (0.4 + 0.6 * side);
  col += uSunTint * (pow(s, 900.0) * 30.0 + pow(s, 12.0) * 0.3);
  float m = max(dot(d, uSun), 0.0) * (1.0 - uDay);
  col += vec3(0.75, 0.82, 1.0) * (smoothstep(0.9994, 0.9997, m) * 1.6 + pow(m, 60.0) * 0.10) * (1.0 - uDay) * (1.0 - uCloud);
  return col;
}
`;

const gerstnerGLSL = /* glsl */ `
struct Gerstner { float dx; float dy; float dz; vec3 normal; float jacobian; };

Gerstner gerstner(vec2 p, float t) {
  float dx = 0.0; float dy = 0.0; float dz = 0.0;
  vec3 T = vec3(1.0, 0.0, 0.0);
  vec3 B = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < uWaves; i++) {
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
vec3 wakeAt(vec2 p, float t) {
  // Most of the water is nowhere near a trail.
  if (any(lessThan(p, uWakeBox.xy)) || any(greaterThan(p, uWakeBox.zw))) return vec3(0.0);
  float K = 6.28318530718 / ${WAKE.wavelength.toFixed(4)};
  float h = 0.0; vec2 grad = vec2(0.0);
  for (int i = 0; i < uWakeCount; i++) {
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
  }
  return vec3(h, grad.x, grad.y);
}
`;

const waterVert = /* glsl */ `
uniform float uTime;
uniform vec4 uWave[4];
uniform int uWaves;
uniform vec4 uWake[${WAKE.count}];
uniform int uWakeCount;
uniform vec4 uWakeBox;
uniform vec3 uCamera;
uniform mat4 uMirror;
varying vec4 vMirror;
varying vec2 vGrid;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vWakeSlope;
varying float vHeight;
${gerstnerGLSL}
${wakeGLSL}
void main() {
  vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
  vGrid = world.xz;
  Gerstner g = gerstner(vGrid, uTime);
  #ifdef LIGHT
    vec3 wk = vec3(0.0);
  #else
    vec3 wk = wakeAt(vGrid, uTime);
  #endif
  // The outer grid is far too coarse for the swell; calm it before it can alias.
  float near = 1.0 - smoothstep(95.0, 190.0, distance(vGrid, uCamera.xz));
  vec3 p = world + vec3(g.dx, g.dy + wk.x, g.dz) * near;
  vHeight = g.dy + wk.x;
  vWakeSlope = wk.yz;
  vNormal = g.normal;
  vWorld = p;
  vMirror = uMirror * vec4(p.x, 0.0, p.z, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const waterFrag = /* glsl */ `
uniform vec3 uSun;
uniform float uTime;
uniform vec4 uWave[4];
uniform int uWaves;
uniform vec3 uCamera;
uniform sampler2D uReflection;
uniform float uReflect;
uniform sampler2D uFoam;
uniform vec2 uFoamAt;
uniform mat4 uHull;
uniform float uHullOn;
uniform vec3 uGlow;
uniform float uSpot;
uniform float uDense;
uniform float uRain;
#ifdef RICH
uniform samplerCube uSkyCube;
#endif
varying vec4 vMirror;
varying vec2 vGrid;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vWakeSlope;
varying float vHeight;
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
// Which way noise() slopes, for a quarter of what four of them cost.
vec2 tilt(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash(i); float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return 6.0 * f * (1.0 - f) * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
}
// The player's hull, as lines() in client/boatModel.ts has it: x is how far p (boat frame) is
// outside her skin across the beam, y how far beyond bow or stern; both negative inside.
vec2 offHull(vec3 p) {
  float t = clamp((p.z + 4.0) / 8.0, 0.0, 1.0);
  float b = t < 0.5 ? 0.6 + 0.15 * sin(t * 3.14159) : 0.75 * (1.0 - pow((t - 0.5) * 2.0, 2.3)) + 0.025;
  float top = 0.41 - 0.05 * t + 0.56 * pow(max(0.0, (t - 0.4) / 0.6), 2.1);
  float rise = max(0.0, (t - 0.66) / 0.34);
  float keel = -0.5 - 0.05 * t + (top + 0.43) * pow(rise, 2.4);
  float chine = min(keel + 0.2 + 0.1 * rise, top - 0.05);
  float w = p.y > chine ? mix(0.74, 1.0, min(1.0, (p.y - chine) / (top - chine))) : 0.74 * max(0.0, (p.y - keel) / (chine - keel));
  return vec2(abs(p.x) - b * w, abs(p.z) - 4.0);
}
void main() {
  vec3 hp = (uHull * vec4(vWorld, 1.0)).xyz;
  vec2 off = vec2(99.0);
  if (uHullOn > 0.5 && dot(hp.xz, hp.xz) < 400.0) {
    off = offHull(hp);
    // No river inside the boat, however high it stands against her side.
    if (max(off.x, off.y) < -0.03 && hp.y < 1.3) discard;
  }
  // Flying, or leaping, she is as far off as she is high: her glow and her shade stay with her.
  float hull = length(max(off, 0.0)) + max(0.0, -hp.y - 0.8);
  #ifdef LIGHT
    Gerstner g; g.normal = normalize(vNormal); g.jacobian = 1.0;
  #else
    Gerstner g = gerstner(vGrid, uTime);
  #endif
  float dist = length(vWorld.xz - uCamera.xz);
  // Small wind ripples the mesh is too coarse for, fading out before they can shimmer.
  float rip = 1.0 - smoothstep(10.0, 90.0, dist);
  vec2 q1 = vGrid * 1.1 + vec2(uTime * 0.35, uTime * 0.22);
  vec2 q2 = vGrid * 2.7 - vec2(uTime * 0.3, -uTime * 0.42);
  vec2 ripple = tilt(q1) * 0.16 + tilt(q2) * 0.10;
  #ifdef RICH
    // Finer wind chop, in gusts.
    float gust = 0.45 + 0.9 * noise(vGrid * 0.06 + uTime * 0.05);
    for (int i = 0; i < 3; i++) {
      float k = 5.2 * exp2(float(i) * 1.1);
      vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * vGrid * k * (i == 1 ? -1.0 : 1.0) + uTime * vec2(0.9, 0.6) * (1.0 + float(i) * 0.5);
      float fine = gust * (0.16 - 0.035 * float(i)) * (1.0 - smoothstep(6.0, 70.0 / (1.0 + float(i)), dist));
      if (fine > 0.0) ripple += fine * 0.6 * tilt(q);
    }
  #endif
  vec2 slope = vec2(g.normal.x, g.normal.z) / g.normal.y;
  slope *= mix(1.0, 0.22, smoothstep(25.0, 240.0, dist));
  vec3 n = normalize(vec3(slope.x - vWakeSlope.x + ripple.x * rip, 1.0, slope.y - vWakeSlope.y + ripple.y * rip));
  vec3 v = normalize(uCamera - vWorld);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  // Seen from afar a rough surface never reaches full mirror strength.
  fres = min(fres, mix(0.95, 0.62, smoothstep(40.0, 300.0, dist)));
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  // The Brunei River: silt-brown and olive, lighter where a crest lets the sun through.
  vec3 deep = vec3(0.040, 0.036, 0.017);
  vec3 crest = vec3(0.150, 0.126, 0.058);
  vec3 body = mix(deep, crest, clamp(vHeight / 0.55 + 0.42, 0.0, 1.0));
  float level = mix(0.15, 1.0, uDay);
  body *= (0.62 + 0.55 * max(dot(n, uSun), 0.0)) * level;
  body *= 1.0 - 0.4 * exp(-hull * 2.5); // the shade under her side
  // Her neon, down in the water round her, and the spotlight's pool ahead of the bow.
  body += uGlow * exp(-hull * 1.25) * (0.55 + 0.9 * abs(n.x) + 0.5 * n.z) * mix(1.0, 0.12, uDay);
  if (uSpot > 0.0) {
    vec2 b = vec2(hp.x, hp.z - 3.4);
    float d = length(b) + 0.01;
    body += vec3(0.62, 0.56, 0.42) * uSpot * smoothstep(0.93, 0.99, b.y / d) * smoothstep(1.5, 7.0, d) * exp(-d / 26.0) * (0.7 + n.x + n.z)
      * smoothstep(0.3, 0.12, max(0.0, abs(hp.y) - 0.8) / d); // only water that the beam comes down to
  }
  #ifdef RICH
    // The same clouds overhead that light everything else, softer the rougher the water looks from here, and the sun's path.
    float blur = mix(3.2, 3.8, smoothstep(5.0, 160.0, dist));
    vec3 mirror = textureLod(uSkyCube, r, blur).rgb;
    float s = max(dot(r, uSunDisc), 0.0);
    mirror += uSunTint * (pow(s, 1400.0) * 34.0 + pow(s, 160.0) * 1.3) * step(0.0, uSunDisc.y);
    float moon = max(dot(r, uSun), 0.0) * (1.0 - uDay);
    mirror += vec3(0.75, 0.82, 1.0) * pow(moon, 500.0) * 1.5 * (1.0 - uCloud) + vec3(0.3, 0.34, 0.44) * uFlash;
    // Light let through the thin of a wave, seen against the sun.
    body += vec3(0.16, 0.13, 0.045) * level * smoothstep(0.05, 0.6, vHeight + 0.1) * pow(max(dot(v, -normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0), 2.0);
  #else
    vec3 mirror = sky(r);
  #endif
  if (uReflect > 0.0) {
    // Close to, chop breaks the image up: a crisp one reads as a hull seen through the water.
    float far = smoothstep(14.0, 50.0, dist);
    vec2 uv = vMirror.xy / vMirror.w + n.xz * mix(vec2(0.10, 0.22), vec2(0.05, 0.11), far);
    #ifdef RICH
      vec4 m = textureLod(uReflection, clamp(uv, 0.002, 0.998), mix(4.5, 0.6, far)); // rough water: a smear, not a skyline cut out
    #else
      vec4 m = texture2D(uReflection, clamp(uv, 0.002, 0.998));
    #endif
    mirror = mix(mirror, m.rgb, m.a * uReflect * mix(0.3, 1.0, far));
    fres = max(fres, 0.22 * m.a * uReflect * far); // houses darken the water under them even from above
  }
  vec3 col = mix(body, mirror, fres);
  col += vec3(0.24, 0.22, 0.17) * level * smoothstep(0.74, 0.62, g.jacobian);
  // White water: thin foam tears into lace, thick foam covers.
  vec2 fuv = (vGrid - uFoamAt) / ${FOAM_SPAN.toFixed(1)} + 0.5;
  vec2 rim = abs(fuv - 0.5);
  float foam = texture2D(uFoam, fuv).r * (1.0 - smoothstep(0.42, 0.5, max(rim.x, rim.y)));
  if (foam > 0.0) {
  float grain = noise(vGrid * 2.3 + uTime * 0.5) * 0.5 + noise(vGrid * 7.1 - uTime * 0.8) * 0.5;
  float lace = smoothstep(0.02, 0.68, foam * 1.1 - 0.72 * grain);
  col = mix(col, vec3(0.86, 0.84, 0.76) * mix(0.2, 1.0, uDay) * (0.72 + 0.35 * max(dot(n, uSun), 0.0) + 0.2 * grain) + uGlow * 0.25 * exp(-hull), 0.9 * lace);
  }
  // Rain: drops landing, a moment each.
  vec2 spot = vGrid * 4.0;
  float ring = length(fract(spot) - 0.5);
  float drop = step(0.93, hash(floor(spot) + floor(uTime * 9.0) * 0.37)) * smoothstep(0.2, 0.12, abs(ring - 0.16) + 0.08) * (1.0 - smoothstep(8.0, 45.0, dist));
  col += vec3(0.20, 0.21, 0.20) * drop * uRain * mix(0.25, 1.0, uDay);
  float fog = 1.0 - exp(-pow(dist * uDense, 2.0));
  col = mix(col, uHaze, fog);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; // as far as can be: only where nothing else is
}
`;

const skyFrag = /* glsl */ `
uniform float uFloor;
uniform float uVeil;
uniform vec3 uSun;
uniform float uTime;
varying vec3 vDir;
${skyGLSL}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + 13.1; a *= 0.5; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = sky(d);
  if (d.y > 0.0) {
    // Stars: one point in some of the cells of a cube grid on the sky.
    vec3 q = d * 150.0;
    vec3 cell = floor(q);
    float pick = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55);
    float star = step(0.975, pick) * smoothstep(0.3, 0.0, length(fract(q) - 0.5));
    col += vec3(0.85, 0.9, 1.0) * star * (0.4 + 0.6 * fract(pick * 91.0)) * (1.0 - uDay) * (1.0 - uCloud) * smoothstep(0.03, 0.3, d.y);
    // Equatorial cumulus: a flat-based layer seen in perspective, lit from the sun's side.
    vec2 p = d.xz / (d.y + 0.16) * 1.15 + uTime * 0.0025;
    float n = fbm(p);
    float cover = mix(smoothstep(0.47 - 0.3 * uCloud, 0.72 - 0.2 * uCloud, n), 1.0, smoothstep(0.5, 1.0, uCloud) * 0.92);
    float lit = clamp((n - fbm(p + normalize(uSun.xz) * 0.16)) * 3.2 + 0.62, 0.0, 1.0);
    vec3 cloud = mix(vec3(0.50, 0.56, 0.64), vec3(1.12, 1.08, 1.0), lit);
    // Clouds take the light there is: warm at the ends of the day, nearly gone at night.
    cloud = mix(uHaze * 0.9 + uZenith * 0.35, cloud * mix(vec3(1.0), uSunTint * 1.05, 0.55 * (1.0 - smoothstep(0.1, 0.5, uSunDisc.y))), uDay);
    cloud *= 1.0 - 0.55 * uCloud;
    cloud += vec3(0.7, 0.75, 0.9) * uFlash * n;
    col = mix(col, cloud, cover * 0.92 * smoothstep(0.015, 0.16, d.y));
  }
  // Fog where it is not worked out from the depth.
  if (uVeil > 0.0) col = mix(col, uHaze, uVeil * exp(-max(d.y, 0.0) * 4.0));
  // As a light: the sun has its own, and from below comes what the river and the ground send back.
  if (uFloor > 0.5) col = mix(min(col, vec3(1.6)), (vec3(0.17, 0.15, 0.09) + uHaze * 0.1) * mix(0.06, 1.0, uDay), smoothstep(0.02, -0.12, d.y));
  gl_FragColor = vec4(col, 1.0);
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
  opts: { wake?: Wake } = {},
): SceneBuild {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Phones start lighter: their screens are dense and their GPUs small.
  const phone = matchMedia('(pointer: coarse)').matches;
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check makes the page wait for each compile
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // the village does not move: see invalidateShadows

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, HAZE_DENSITY);
  const camera = new THREE.PerspectiveCamera(SCENE.camera.fov, 1, SCENE.camera.near, SCENE.camera.far);

  const wake = opts.wake ?? createWake();
  const wakeUniform = Array.from({ length: WAKE.count }, () => new THREE.Vector4());
  const waveUniforms = waveUniform.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3]));

  const daylight = {
    uSun: { value: SUN.clone() },
    uSunDisc: { value: SUN.clone() },
    uSunTint: { value: new THREE.Color() },
    uHaze: { value: HAZE.clone() },
    uZenith: { value: new THREE.Color() },
    uDay: { value: 1 },
    uCloud: { value: 0 },
    uFlash: { value: 0 },
  };
  const foam = makeFoam(renderer, phone ? 512 : 1024);
  const waterUniforms: Record<string, THREE.IUniform> = {
    ...daylight,
    uFoam: { value: foam.texture },
    uFoamAt: { value: foam.centre },
    uHull: { value: new THREE.Matrix4() },
    uHullOn: { value: 0 },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uSpot: { value: 0 },
    uDense: { value: HAZE_DENSITY },
    uRain: { value: 0 },
    uTime: { value: 0 },
    uCamera: { value: new THREE.Vector3() },
    uWave: { value: waveUniforms },
    uWaves: { value: WAVES.length },
    uWake: { value: wakeUniform },
    uWakeCount: { value: 0 },
    uWakeBox: { value: new THREE.Vector4() },
    uMirror: { value: new THREE.Matrix4() },
    uReflection: { value: null },
    uReflect: { value: 0 },
  };

  const sheet = (cells: number[]) => {
    const g = grid(cells);
    const plane = new THREE.PlaneGeometry(1, 1, g.length - 1, g.length - 1).rotateX(-Math.PI / 2);
    const at = plane.attributes.position;
    for (let i = 0; i < at.count; i++) at.setXYZ(i, g[i % g.length], 0, g[Math.floor(i / g.length)]);
    return plane;
  };
  const water = new THREE.Mesh(
    sheet([1, 2, 4]),
    new THREE.ShaderMaterial({ uniforms: waterUniforms, vertexShader: waterVert, fragmentShader: waterFrag }),
  );
  water.frustumCulled = false;
  water.renderOrder = 2;
  water.layers.set(NO_REFLECT);
  camera.layers.enable(NO_REFLECT);
  scene.add(water);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: { ...daylight, uTime: waterUniforms.uTime, uFloor: { value: 0 }, uVeil: { value: 0 } },
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  skyDome.renderOrder = 3; // last: its clouds are dear, and most of them are behind something
  skyDome.frustumCulled = false;
  skyDome.layers.set(NO_REFLECT); // the water shader knows the sky already
  scene.add(skyDome);

  const hemi = new THREE.HemisphereLight(
    new THREE.Color(...SCENE.hemisphere.sky),
    new THREE.Color(...SCENE.hemisphere.ground),
    SCENE.hemisphere.intensity,
  );
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(new THREE.Color(...SCENE.sun.color), SCENE.sun.intensity);
  const light = SUN.clone(); // the way to whatever lights the scene
  sunLight.position.copy(light).multiplyScalar(160);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  const reachShadow = 85; // metres each side of the boat that get shadows
  Object.assign(sunLight.shadow.camera, { left: -reachShadow, right: reachShadow, top: reachShadow, bottom: -reachShadow, near: 10, far: 330 });
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight, sunLight.target);
  const shadowAt = new THREE.Vector2(Infinity, Infinity);
  const invalidateShadows = () => {
    renderer.shadowMap.needsUpdate = true;
  };

  // Planar reflection: the scene drawn from under the water into a small target. The
  // wave normals break it up, so half resolution is plenty.
  const mirrorCam = new THREE.PerspectiveCamera();
  mirrorCam.zoom = 0.4; // only THREE.LOD reads this: broken up by the waves, everything can be its far version from closer by
  const mirrorRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  waterUniforms.uReflection.value = mirrorRT.texture;
  // Nothing from under the water belongs in it. The camera's near side is laid along the surface (Lengyel's oblique
  // frustum) rather than set as a clipping plane, which would need other shaders: three.js then looks up the shader of
  // every material twice a frame, a quarter of all the work there was.
  const [surface, cut, corner] = [new THREE.Plane(), new THREE.Vector4(), new THREE.Vector4()];
  const clipAtSurface = () => {
    surface.set(up.set(0, 1, 0), 0.05).applyMatrix4(mirrorCam.matrixWorldInverse);
    const p = mirrorCam.projectionMatrix.elements;
    cut.set(surface.normal.x, surface.normal.y, surface.normal.z, surface.constant);
    corner.set((Math.sign(cut.x) + p[8]) / p[0], (Math.sign(cut.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    cut.multiplyScalar(2 / cut.dot(corner));
    [p[2], p[6], p[10], p[14]] = [cut.x, cut.y, cut.z + 1, cut.w];
  };
  const [eye, look, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const TO_UV = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const air: AirUniforms = {
    uMist: { value: 0 }, uSunAt: { value: new THREE.Vector3() }, uAspect: { value: 1 }, uEye: { value: new THREE.Vector3() },
    uBack: { value: new THREE.Matrix4() }, uShadow: { value: null }, uShadowAt: { value: sunLight.shadow.matrix },
  };
  const film = makeFilm(renderer, { ...daylight, ...air, uTime: waterUniforms.uTime });
  // The sun in one's eyes on the lighter pictures, which go straight to the screen: laid over it, whatever stands in front.
  const dazzle = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...daylight, ...air },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; ${GLARE} void main() { gl_FragColor = vec4(min(glare(vUv), 1.0) * 0.85, 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false,
  }));
  dazzle.frustumCulled = false;
  dazzle.renderOrder = 3.5; // under the writing
  dazzle.layers.set(NO_REFLECT);
  scene.add(dazzle);
  const skyLight = makeSkyLight(renderer, skyDome.material);
  waterUniforms.uSkyCube = { value: skyLight.texture };
  const pixels = new THREE.Vector2();
  /** Materials, lights and lens for the realistic picture, or back. */
  const dress = () => {
    const on = quality === 3;
    if (on === !!scene.environment) return;
    setRich(on);
    if (on) water.material.defines.RICH = 1;
    else delete water.material.defines.RICH;
    water.material.needsUpdate = true;
    scene.environment = on ? skyLight.texture : null;
    scene.environmentIntensity = 0.5;
    sunLight.shadow.mapSize.setScalar(on ? (phone ? 2048 : 4096) : phone ? 1024 : 2048);
    mirrorRT.dispose();
    mirrorRT.texture.generateMipmaps = on;
    mirrorRT.texture.minFilter = on ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    sunLight.shadow.map?.dispose();
    sunLight.shadow.map = null;
    lit = NaN;
    setHour(hourSet);
  };
  // 3: realistic; 2: everything else; 1: no reflections (and on a phone fewer pixels); 0: fewer pixels still
  let quality = phone ? 1 : 3;
  let graphics: Graphics = 'auto';
  let tried = !phone; // whether a phone has had its go at full quality
  // Fewer pixels when frames come late, at any level, before anything else is given up: `step` into SHARP. `stuck`: it
  // did not help, the processor is what is slow. `barred`: more pixels were tried again and were too many.
  const SHARP = [1, 0.85, 0.72, 0.6];
  const sharp = { step: 0, before: 0, late: 0, good: 0, stuck: false, barred: false };
  const sharpen = () => renderer.setPixelRatio(Math.min(devicePixelRatio, (phone ? [1, 1.5, 2, 2] : [1.25, 2, 2, 2])[quality]) * SHARP[sharp.step]);
  /** After 45 frames of `mean` ms: whether the pixels had something left to give. */
  const adapt = (mean: number): boolean => {
    const s = sharp;
    if (s.before) { // fewer pixels were tried just now
      const helped = mean < s.before * 0.94;
      s.before = 0;
      if (!helped) {
        Object.assign(s, { step: s.step - 1, stuck: true });
        sharpen();
        return false;
      }
    }
    s.late = mean > 18.5 ? s.late + 1 : 0;
    if (s.late === 1) return true; // once is a hiccup
    if (s.late) {
      if (s.good < 0) s.barred = true;
      s.good = 0;
      if (s.stuck || s.step === (graphics === 'auto' ? 2 : 3)) return false; // auto has lighter pictures to go to
      s.before = mean;
      s.step++;
      sharpen();
    } else if (s.step && !s.barred && ++s.good > 12) {
      s.good = -3; // on trial for three rounds
      s.step--;
      sharpen();
    }
    return true;
  };
  /** `hold`: the pixels wait, as changing them wipes the picture that is up. */
  const use = (q: number, hold = false) => {
    quality = q;
    slow.n = slow.sum = 0;
    Object.assign(sharp, { step: 0, before: 0, late: 0, good: 0, stuck: false, barred: false });
    if (!hold) sharpen();
    if (q < 2) film.dispose();
    dress();
    thin();
  };
  let lookout = false;
  const setLookout = (on: boolean) => {
    if (on === lookout) return;
    lookout = on;
    thin();
  };
  /** Fog as ordinary haze, for the pictures that cannot do better: how dense at its thickest. */
  const FLAT = 0.0075;
  let mist = 0;
  const thicken = () => {
    const flat = quality < 2;
    const dense = HAZE_DENSITY * (1 + waterUniforms.uRain.value) * (lookout ? 0.75 : quality ? 1 : 1.6) * [1, 1, 0.7, 0.5][quality] + (flat ? FLAT * mist * (lookout ? 0.6 : 1) : 0);
    waterUniforms.uDense.value = dense;
    (scene.fog as THREE.FogExp2).density = dense;
    skyDome.material.uniforms.uVeil.value = flat ? mist : 0;
    // High has a little of it on the finest day, more when the sun is low: that is what the shafts of light are seen in.
    air.uMist.value = quality === 3 ? Math.max(mist * 1.25, 0.035 + 0.09 * glare) : flat ? 0 : mist;
  };
  /** The lightest picture: a thicker haze with nothing drawn beyond it, and the coarse versions of things from closer by. */
  const thin = () => {
    const light = quality === 0;
    thicken();
    camera.far = light && !lookout ? 520 : SCENE.camera.far; // the sky is at 500
    camera.updateProjectionMatrix();
    scene.traverse((o) => {
      if (!(o instanceof THREE.LOD)) return;
      const { pad = 0, from = (o.userData.from = o.levels.map((q) => q.distance)) } = o.userData as { pad?: number; from?: number[] };
      o.levels.forEach((l, i) => { l.distance = i && light ? pad + (from[i] - pad) * 0.45 : from[i]; });
    });
  };
  const [slow, clock] = [{ n: 0, sum: 0 }, { last: 0 }];

  function drawMirror() {
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    camera.getWorldDirection(look);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.y = -eye.y;
    mirrorCam.position.copy(eye);
    mirrorCam.up.set(-up.x, up.y, -up.z);
    mirrorCam.lookAt(eye.x + look.x, eye.y - look.y, eye.z + look.z);
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCam.updateMatrixWorld();
    (waterUniforms.uMirror.value as THREE.Matrix4).copy(TO_UV).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    if (eye.y < -0.1) clipAtSurface();
    renderer.setRenderTarget(mirrorRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    const { needsUpdate } = renderer.shadowMap;
    if (sunLight.shadow.map) renderer.shadowMap.needsUpdate = false; // the shadows are of the real versions
    renderer.render(scene, mirrorCam);
    renderer.shadowMap.needsUpdate = needsUpdate;
    renderer.setRenderTarget(null);
  }

  function render() {
    // Auto: step down when the device cannot keep up, judged over 45 frames, and fewer pixels are not enough (`adapt`). A phone that
    // runs the light picture smoothly gets one go at the full one, and keeps it only if
    // that is smooth too; it never goes back up after that, so it cannot flicker.
    const now = performance.now();
    const dt = now - clock.last;
    clock.last = now;
    if (dt < 500 && !dressing) { // longer is a page that was away
      slow.sum += dt;
      if (++slow.n === 45) {
        const mean = slow.sum / 45;
        slow.n = slow.sum = 0;
        const fine = adapt(mean);
        if (graphics === 'auto' && !fine && quality > 0 && mean > (phone && quality >= 2 ? 20 : 27)) {
          tried = true;
          go(quality - 1);
        } else if (graphics === 'auto' && !tried && !sharp.step && mean < 19) {
          tried = true;
          void goFull();
        }
      }
    }
    const awake = dt < 500 ? dt / 1000 : 0;
    if (dressing) return; // the last picture stays up while the new one's shaders are made
    // Where everything is, worked out once for both passes, and not for the boats and people nobody sees.
    scene.matrixWorldAutoUpdate = false;
    for (const o of scene.children) if (o.visible) o.updateMatrixWorld();
    faceSun(awake);
    waterUniforms.uReflect.value = quality >= 2 ? 1 : 0;
    if (quality >= 2) drawMirror();
    if (quality >= 2) {
      film.resize(...renderer.getDrawingBufferSize(pixels).toArray());
      renderer.setRenderTarget(film.main);
    }
    renderer.render(scene, camera);
    scene.matrixWorldAutoUpdate = true;
    air.uShadow.value = sunLight.shadow.map?.depthTexture ?? null; // made by the drawing just done, if it was not there
    if (quality >= 2) film.develop(camera, quality === 3);
    renderer.toneMappingExposure = 1; // the pictures of the models are taken with the same renderer
  }

  /** How dazzling the sun is for whoever faces it, and what the eye has closed down to for it. */
  let [glare, iris] = [0, 1];
  const sunAt = new THREE.Vector3();
  function faceSun(dt: number) {
    camera.updateMatrixWorld();
    camera.getWorldDirection(look);
    const facing = look.dot(daylight.uSunDisc.value);
    sunAt.copy(daylight.uSunDisc.value).multiplyScalar(1000).add(camera.position).project(camera);
    const hard = facing > 0 ? glare * THREE.MathUtils.smoothstep(facing, 0.35, 0.85) : 0;
    air.uSunAt.value.set(sunAt.x / 2 + 0.5, sunAt.y / 2 + 0.5, hard);
    dazzle.visible = quality < 2 && hard > 0.02;
    // Everything against the light goes dark, and with the sun behind one it is all a little brighter.
    const want = 1 - 0.4 * glare * THREE.MathUtils.smoothstep(facing, 0.4, 0.95) + 0.1 * glare * THREE.MathUtils.smoothstep(-facing, 0.2, 0.9);
    iris += (want - iris) * (1 - Math.exp(-dt * 2.2));
    renderer.toneMappingExposure = iris;
    hemi.intensity = hemiLevel * (1 + 2.5 * daylight.uFlash.value) + 0.8 * daylight.uFlash.value;
    if (quality < 2) return;
    air.uAspect.value = camera.aspect;
    air.uEye.value.copy(camera.position);
    air.uBack.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  }

  let [started, dressing] = [false, 0];
  async function compile() {
    started = true;
    thin(); // now that everything is in the scene
    if (quality >= 2) renderer.setRenderTarget(film.main);
    const made = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await made;
  }

  async function compileMirror() {
    // Whatever is not drawn straight to the screen leaves tone mapping for later, so it has its own shaders: the mirror
    // image, and all of medium and high, which are drawn for `film` so that both passes use the same ones.
    renderer.setRenderTarget(mirrorRT);
    const mirror = renderer.compileAsync(scene, mirrorCam);
    renderer.setRenderTarget(null);
    await mirror;
  }

  /** To another picture; to or from the realistic one, or one with a mirror, every material changes. */
  function go(q: number) {
    const all = started && ((q === 3) !== (quality === 3) || (q >= 2) !== (quality >= 2));
    use(q, all || dressing > 0);
    if (!all) return;
    const mine = ++dressing;
    void compile().finally(() => { if (dressing !== mine) return; dressing = 0; sharpen(); });
  }

  async function goFull() {
    const asked = graphics;
    await compileMirror(); // while the lighter picture carries on
    if (graphics === asked) use(2);
  }

  function setGraphics(g: Graphics) {
    graphics = g;
    tried = !phone;
    const q = g === 'low' ? 0 : g === 'medium' ? 2 : g === 'high' || !phone ? 3 : 1;
    if (started && q === 2 && quality < 2) void goFull();
    else go(q);
  }

  const packed: PackedWakes = { sources: new Float32Array(WAKE.count * 4), count: 0, box: [0, 0, 0, 0] };
  function update(t: number, focusX: number, focusZ: number, wakes: Wake[] = [wake]) {
    foam.update(wakes, t, focusX, focusZ);
    packWakes(packed, wakes, t, focusX, focusZ);
    for (let i = 0; i < packed.count; i++) wakeUniform[i].fromArray(packed.sources, i * 4);
    waterUniforms.uWakeCount.value = packed.count;
    if (packed.count) waterUniforms.uWakeBox.value.set(...packed.box);
    waterUniforms.uTime.value = t;
    waterUniforms.uCamera.value.copy(camera.position);
    water.position.x = Math.round(focusX / SNAP) * SNAP;
    water.position.z = Math.round(focusZ / SNAP) * SNAP;
    skyDome.position.copy(camera.position);
    if (Math.hypot(focusX - shadowAt.x, focusZ - shadowAt.y) > (quality ? 8 : 24)) {
      shadowAt.set(focusX, focusZ);
      sunLight.target.position.set(focusX, 0, focusZ);
      sunLight.position.copy(light).multiplyScalar(160).add(sunLight.target.position);
      invalidateShadows();
    }
  }

  let hourSet = 10;
  let [lit, litWet] = [NaN, 0]; // the hour and the cloud the sky's light was last drawn for
  let hemiLevel = 1;
  function setAir(now: { rain: number; cloud: number; mist: number }) {
    waterUniforms.uRain.value = now.rain;
    mist = now.mist;
    const cloud = Math.round(now.cloud * 20) / 20; // in steps: each one redraws the shadows
    if (cloud === daylight.uCloud.value) return thicken();
    daylight.uCloud.value = cloud;
    setHour(hourSet);
  }
  const setFlash = (k: number) => { daylight.uFlash.value = k; };

  function setHour(hour: number) {
    hourSet = hour;
    const s = skyAt(hour);
    // Rain cloud: grey, dim and close.
    const wet = daylight.uCloud.value;
    glare = s.glare * (1 - wet);
    const grey = new THREE.Color(0.4, 0.45, 0.49).multiplyScalar(0.06 + 0.94 * s.day);
    s.haze.lerp(grey, 0.85 * wet);
    s.zenith.lerp(grey, 0.8 * wet);
    if (quality === 3) { // deeper: the eye of a camera, not of a painter
      s.haze.multiply(new THREE.Color(0.74, 0.86, 0.97));
      s.zenith.multiply(new THREE.Color(0.5, 0.62, 0.8));
    }
    s.sunTint.multiplyScalar(1 - wet);
    s.lightLevel *= 1 - 0.75 * wet;
    s.hemiLevel *= 1 - 0.2 * wet;
    thicken();
    daylight.uSunDisc.value.copy(s.sun);
    daylight.uSun.value.copy(s.light);
    daylight.uSunTint.value.copy(s.sunTint);
    daylight.uHaze.value.copy(s.haze);
    daylight.uZenith.value.copy(s.zenith);
    daylight.uDay.value = s.day;
    (scene.fog as THREE.FogExp2).color.copy(s.haze);
    light.copy(s.light);
    sunLight.color.copy(s.lightColor);
    sunLight.intensity = s.lightLevel;
    const real = quality === 3;
    if (real) sunLight.intensity *= 1.45;
    sunLight.shadow.intensity = real ? 1 : 1 - 0.3 * s.day; // the sky lights the shade
    hemi.color.copy(s.hemiSky);
    hemi.groundColor.copy(s.hemiGround);
    hemiLevel = s.hemiLevel * (real ? 0.75 - 0.67 * s.day : 1); // by day the sky itself lights the realistic picture
    if (real && !(Math.abs(hour - lit) < 0.1 && Math.abs(wet - litWet) < 0.08)) {
      [lit, litWet] = [hour, wet];
      skyLight.draw();
    }
    setNight(1 - s.day);
    shadowAt.set(Infinity, Infinity); // the shadows have moved: redraw them on the next update
  }
  use(quality);
  setHour(10);

  function setHull(world: THREE.Matrix4, size: { length: number; beam: number }, glow: THREE.Color, spot: number, hovers = false) {
    (waterUniforms.uHull.value as THREE.Matrix4).copy(world).invert().premultiply(new THREE.Matrix4().makeScale(1 / size.beam, 1, 1 / size.length)); // to the standard hull
    waterUniforms.uHullOn.value = !hovers && world.elements[5] > 0.5 ? 1 : 0; // on her side the river has her; a hoverboard has it under her
    waterUniforms.uGlow.value.copy(glow);
    waterUniforms.uSpot.value = spot * (1 - daylight.uDay.value);
  }

  function resize(width: number, height: number) {
    renderer.setSize(width, height, false);
    const k = 0.5 * Math.min(devicePixelRatio, 1.5);
    mirrorRT.setSize(Math.max(4, Math.round(width * k)), Math.max(4, Math.round(height * k)));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  /** The waves drawn, as `setSea` (shared/waves.ts) has them. */
  const setSwell = (share: number) => waveUniforms.forEach((w, i) => { w.z = waveUniform[i][2] * share; });
  let spare = false;
  function setLightWater(on: boolean, few: boolean) {
    waterUniforms.uWaves.value = on && few ? LIGHT_WAVES : WAVES.length;
    if (on === spare) return;
    spare = on;
    if (on) water.material.defines.LIGHT = 1;
    else delete water.material.defines.LIGHT;
    water.material.needsUpdate = true;
    water.geometry.dispose();
    water.geometry = sheet(on ? [2, 2, 4] : [1, 2, 4]);
  }
  return { setSwell, setLightWater, renderer, scene, camera, waterUniforms, update, wake, resize, render, invalidateShadows, compile, setGraphics, setLookout, isLight: () => quality === 0, busy: () => dressing > 0, picture: () => quality, setHour, setAir, setFlash, setHull };
}

const LOWEST = 0.05;
/** As far up as the chase view looks. */
export const SKYWARD = -1.1;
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
  const up = Math.max(0, LOWEST - pitch); // no lower than this over the water: beyond it the view tilts up to the sky
  pitch += up;
  camera.position.set(
    target.x - Math.sin(a) * Math.cos(pitch) * distance,
    target.y + Math.sin(pitch) * distance,
    target.z - Math.cos(a) * Math.cos(pitch) * distance,
  );
  camera.lookAt(target);
  camera.rotateX(up);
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

const ORBIT_DEFAULTS = { minPitch: SKYWARD, maxPitch: 1.45, minDistance: 5, maxDistance: 80 };

export interface FlyState {
  yaw: number;
  pitch: number;
}

/**
 * A free first-person fly camera: WASD (and Q/E) to move, mouse-look while
 * pointer-locked, Shift to sprint. Used by the game-scene story to fly around
 * and inspect the authored environment, rather than the game's chase orbit.
 * `update` is called each frame with the elapsed seconds and moves/aims the
 * camera. Returns the live state (mutated in place) and a dispose function.
 */
export function attachFly(
  el: HTMLElement,
  initial: FlyState = { yaw: 0, pitch: 0 },
): { state: FlyState; update: (camera: THREE.PerspectiveCamera, dt: number) => void; dispose: () => void } {
  const state: FlyState = { ...initial };
  const held = new Set<string>();
  let locked = false;

  const onKeyDown = (e: KeyboardEvent) => held.add(e.code);
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);
  const onMouseMove = (e: MouseEvent) => {
    if (!locked) return;
    state.yaw -= e.movementX * 0.0022;
    state.pitch = Math.min(1.5, Math.max(-1.5, state.pitch - e.movementY * 0.0022));
  };
  const onLockChange = () => { locked = document.pointerLockElement === el; };
  const onClick = () => { el.requestPointerLock?.(); };

  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', onLockChange);
  el.addEventListener('click', onClick);

  return {
    state,
    update(camera: THREE.PerspectiveCamera, dt: number) {
      // Camera basis from yaw/pitch; move along it.
      const cy = Math.cos(state.yaw);
      const sy = Math.sin(state.yaw);
      const cp = Math.cos(state.pitch);
      const sp = Math.sin(state.pitch);
      const forward = new THREE.Vector3(-sy * cp, sp, -cy * cp);
      const right = new THREE.Vector3(cy, 0, -sy);
      const speed = (held.has('ShiftLeft') || held.has('ShiftRight') ? 60 : 18) * dt;
      const move = new THREE.Vector3();
      if (held.has('KeyW') || held.has('ArrowUp')) move.add(forward);
      if (held.has('KeyS') || held.has('ArrowDown')) move.sub(forward);
      if (held.has('KeyD') || held.has('ArrowRight')) move.add(right);
      if (held.has('KeyA') || held.has('ArrowLeft')) move.sub(right);
      if (held.has('KeyE')) move.y += 1;
      if (held.has('KeyQ')) move.y -= 1;
      if (move.lengthSq() > 0) camera.position.addScaledVector(move.normalize(), speed);
      camera.lookAt(camera.position.clone().add(forward));
    },
    dispose() {
      removeEventListener('keydown', onKeyDown);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
      el.removeEventListener('click', onClick);
    },
  };
}

/**
 * Drag to orbit, wheel or pinch to zoom, double-click to reset. The same
 * interaction the game uses, so a story's camera behaves like the game's.
 * Returns the live state (mutated in place), where a reset goes and the limits (both may be
 * changed, for another way of looking) and a dispose function.
 */
export function attachOrbit(
  el: HTMLElement,
  initial: OrbitState,
  limits: OrbitLimits = {},
  /** While this says so, dragging and zooming do nothing. */
  locked: () => boolean = () => false,
): { state: OrbitState; home: OrbitState; limits: Required<OrbitLimits>; reset: () => void; dispose: () => void } {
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
    if (locked()) {
      // Followed all the same, so the view does not leap once it is free.
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) pinchDist = distance();
      return;
    }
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
    if (locked()) return;
    state.distance = Math.min(l.maxDistance, Math.max(l.minDistance, state.distance * Math.exp(e.deltaY * 0.001)));
  }

  function reset() {
    Object.assign(state, home);
  }

  function onDouble() {
    if (!locked()) reset();
  }

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  // iPhones now and then lose a finger's pointerup; left in the list, it would turn every later drag into a pinch.
  const lifted = (e: TouchEvent) => {
    if (!e.targetTouches.length) pointers.clear(), (pinchDist = 0);
  };
  for (const ev of ['touchend', 'touchcancel'] as const) el.addEventListener(ev, lifted);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('dblclick', onDouble);

  return {
    state,
    home,
    limits: l,
    reset,
    dispose() {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', release);
      el.removeEventListener('pointercancel', release);
      el.removeEventListener('lostpointercapture', release);
      for (const ev of ['touchend', 'touchcancel'] as const) el.removeEventListener(ev, lifted);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('dblclick', onDouble);
    },
  };
}