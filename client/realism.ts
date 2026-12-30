import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// What the High picture has over the others: light from the real sky all round (a small cube of it,
// which three.js blurs for rough surfaces), shade gathering in corners and under things (ambient
// occlusion from the depth), and a glow round what is brighter than the screen. The materials'
// share is RICH in client/weather.ts.
//
// Fog and glare are here too. High marches through the fog, through its drifts and the shafts the houses' shadows cut
// in it (`march`); Medium works the same layer out in one sum (`layer`); the lighter pictures have no depth to do it with, so there
// it is the ordinary haze, thicker (client/ocean.ts). The low sun in one's eyes is GLARE, behind whatever hides it
// where there is a depth to ask, and always in the open on the lighter ones.

/** What `makeFilm` has to be told each frame, besides the sky's own uniforms. */
export interface AirUniforms {
  /** How thick the fog lies, 0 to 1. */
  uMist: { value: number };
  /** The sun on the screen, 0 to 1 across and up, and how hard it dazzles. */
  uSunAt: { value: THREE.Vector3 };
  uAspect: { value: number };
  uEye: { value: THREE.Vector3 };
  /** From the screen back to the world. */
  uBack: { value: THREE.Matrix4 };
  uShadow: { value: THREE.Texture | null };
  uShadowAt: { value: THREE.Matrix4 };
}

/** Light scattered in the eye, over everything: a wide veil, and white round the sun itself. */
export const GLARE = /* glsl */ `
uniform vec3 uSunAt;
uniform vec3 uSunTint;
uniform float uAspect;
vec3 glare(vec2 uv) {
  vec2 q = (uv - uSunAt.xy) * vec2(uAspect, 1.0);
  float r = length(q);
  float ray = 0.75 + 0.25 * sin(atan(q.y, q.x) * 14.0 + 1.0) * sin(atan(q.y, q.x) * 9.0);
  return mix(uSunTint, vec3(1.0, 0.84, 0.58), 0.3) * uSunAt.z * (0.26 * exp(-r * 1.9) + 0.5 * ray * exp(-r * 7.0) + 1.4 * exp(-r * r * 160.0));
}`;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The sky as it lights the scene. `dome` is drawn into it by itself, without the sun: that has a light of its own. */
export function makeSkyLight(renderer: THREE.WebGLRenderer, dome: THREE.ShaderMaterial) {
  const target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const scene = new THREE.Scene();
  const material = dome.clone();
  material.uniforms = { ...dome.uniforms, uFloor: { value: 1 } };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material));
  const camera = new THREE.CubeCamera(0.1, 100, target);
  return { texture: target.texture, draw: () => camera.update(renderer, scene) };
}

// The fog lies on the river, half as thick every eight metres up.
const FOG = /* glsl */ `
uniform highp sampler2D uDepth;
uniform mat4 uBack;
uniform vec3 uEye, uHaze, uSunDisc;
uniform float uMist, uTime, uCloud;
const float HIGH = 11.0;
const float THICK = 0.017;
vec3 wayTo(vec2 uv) {
  vec4 p = uBack * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w - uEye;
}
// How much of it there is from here to \`far\` metres along d.
float layer(vec3 from, vec3 d, float far) {
  float fall = d.y * far / HIGH;
  return uMist * THICK * far * exp(-max(from.y, 0.0) / HIGH) * (abs(fall) < 0.01 ? 1.0 : (1.0 - exp(-fall)) / fall);
}
// Sunlight in it goes mostly straight on, so it is blinding against the sun and dim with the sun behind.
vec3 sunIn(vec3 d) {
  float c = dot(d, uSunDisc);
  return uSunTint * 0.075 * 0.51 / pow(1.49 - 1.4 * c, 1.5) * (1.0 - 0.9 * uCloud);
}`;

export function makeFilm(renderer: THREE.WebGLRenderer, sky: Record<string, THREE.IUniform> & AirUniforms) {
  const options = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
  const shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const glow = new THREE.WebGLRenderTarget(4, 4, { ...options, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const size = { value: new THREE.Vector2() };
  const unproject = { value: new THREE.Matrix4() };
  const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, vertexShader = VERT) =>
    new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false }));

  // Alchemy ambient occlusion: how much of the ground near by stands above each point's own tangent plane.
  // ponytail: one radius, half the pixels, blurred without minding edges; upgrade path is three's GTAOPass.
  const occlude = quad(/* glsl */ `
    uniform highp sampler2D uDepth;
    uniform vec2 uSize;
    uniform mat4 uUnproject;
    uniform float uZoom;
    // By whole pixel: this pass has half of them, so its own middle lies on the edge between two, and with
    // sampling the rounding there made some rows of flat ground read as walls (black lines across the lawn).
    vec3 at(ivec2 c) {
      c = clamp(c, ivec2(0), ivec2(uSize) - 1);
      vec4 p = uUnproject * vec4(vec3((vec2(c) + 0.5) / uSize, texelFetch(uDepth, c, 0).r) * 2.0 - 1.0, 1.0);
      return p.xyz / p.w;
    }
    void main() {
      ivec2 c = clamp(ivec2(gl_FragCoord.xy) * 2, ivec2(1), ivec2(uSize) - 2);
      vec3 p = at(c);
      float far = -p.z;
      if (far > 130.0) { gl_FragColor = vec4(1.0); return; }
      ivec2 o = ivec2(1, 0);
      vec3 l = p - at(c - o.xy), r = at(c + o.xy) - p, d = p - at(c - o.yx), u = at(c + o.yx) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
      float reach = mix(0.55, 2.2, smoothstep(8.0, 70.0, far));
      float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float span = min(reach * uZoom / far, 0.16) * uSize.y; // pixels
      float sum = 0.0;
      for (int i = 0; i < 14; i++) {
        float t = (float(i) + 0.5) / 14.0;
        float a = turn + float(i) * 2.39996;
        vec3 v = at(c + ivec2(round(vec2(cos(a), sin(a)) * span * t))) - p;
        float dd = dot(v, v);
        sum += max(0.0, dot(v, n) - 0.012 - 0.0025 * far) / (dd + 0.02) * smoothstep(reach * reach * 2.0, 0.0, dd);
      }
      float ao = max(0.0, 1.0 - sum * reach * 0.24);
      gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(50.0, 130.0, far))), 1.0);
    }`, { uDepth: { value: main.depthTexture }, uSize: size, uUnproject: unproject, uZoom: { value: 1 } });
  const bright = quad(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uMain;
    void main() {
      vec3 c = clamp(texture2D(uMain, vUv).rgb, 0.0, 7.0);
      float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * max(0.0, l - 1.15) / max(l, 0.001), 1.0);
    }`, { uMain: { value: main.texture } });
  const lit = { ...sky, uDepth: { value: main.depthTexture } };
  // The share of the sun's face that nothing hides, asked of the depth once for each corner of the screen, not each pixel.
  const SEEN = /* glsl */ `
    varying vec2 vUv;
    varying float vSeen;
    uniform highp sampler2D uDepth;
    uniform vec3 uSunAt;
    uniform float uAspect;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
      vSeen = 0.0;
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.4;
        vec2 at = uSunAt.xy + vec2(cos(a) / uAspect, sin(a)) * 0.022 * sqrt((float(i) + 0.5) / 12.0);
        vSeen += step(0.99999, textureLod(uDepth, clamp(at, 0.004, 0.996), 0.0).r) / 12.0;
      }
      vSeen = 0.12 + 0.88 * vSeen;
    }`;
  const air = new THREE.WebGLRenderTarget(4, 4, options);
  const march = quad(/* glsl */ `
    varying vec2 vUv;
    uniform vec3 uSunTint;
    ${FOG}
    uniform highp sampler2DShadow uShadow;
    uniform mat4 uShadowAt;
    float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float sunlit(vec3 p) {
      vec3 s = (uShadowAt * vec4(p, 1.0)).xyz;
      if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
      return texture(uShadow, vec3(s.xy, s.z - 0.002));
    }
    void main() {
      vec3 way = wayTo(vUv);
      float far = min(length(way), 900.0);
      vec3 d = normalize(way);
      vec3 sun = sunIn(d);
      float span = min(far, 170.0);
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float through = 1.0, was = 0.0;
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 16; i++) {
        float k = (float(i) + dither) / 15.5;
        float t = span * k * sqrt(k); // more of them close by
        vec3 p = uEye + d * t;
        float drift = 0.45 + 1.1 * noise(p * vec3(0.045, 0.11, 0.045) + vec3(-uTime * 0.09, uTime * 0.02, -uTime * 0.03));
        float some = uMist * THICK * exp(-max(p.y, 0.0) / HIGH) * drift * (t - was);
        float here = 1.0 - exp(-some);
        sum += through * here * (uHaze * 0.92 + sun * sunlit(p));
        through *= 1.0 - here;
        was = t;
      }
      // What is further off is all one.
      float rest = 1.0 - exp(-layer(uEye + d * span, d, max(far - span, 0.0)));
      sum += through * rest * (uHaze * 0.92 + sun);
      gl_FragColor = vec4(sum, through * (1.0 - rest));
    }`, lit);
  const develop = quad(/* glsl */ `
    varying vec2 vUv;
    varying float vSeen;
    uniform sampler2D uMain, uShade, uGlow, uAir;
    uniform highp sampler2D uDepth;
    uniform vec2 uSize;
    ${GLARE}
    void main() {
      vec3 c = texture2D(uMain, vUv).rgb;
      vec2 px = 2.0 / uSize;
      float ao = 0.0;
      for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) ao += texture2D(uShade, vUv + (vec2(float(x), float(y)) - 1.5) * px).r;
      ao /= 16.0;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(ao), vec3(1.0), 0.45 * smoothstep(0.35, 1.2, l)); // sunlight finds its way into corners, skylight does not
      vec3 g = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        float lod = 1.5 + float(i) * 1.2;
        vec2 o = exp2(lod) * 2.0 / uSize;
        g += textureLod(uGlow, vUv + o * vec2(0.5, 0.25), lod).rgb + textureLod(uGlow, vUv + o * vec2(-0.25, 0.5), lod).rgb + textureLod(uGlow, vUv + o * vec2(-0.5, -0.25), lod).rgb + textureLod(uGlow, vUv + o * vec2(0.25, -0.5), lod).rgb;
      }
      // The fog has half the pixels: each takes it from those around that are about as far off, so it does not bleed over edges.
      float mine = 1.0 / (1.00001 - texture2D(uDepth, vUv).r);
      vec4 fog = vec4(0.0);
      float all = 0.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
        vec2 at = vUv + vec2(float(x), float(y)) * px;
        float other = 1.0 / (1.00001 - texture2D(uDepth, at).r);
        float w = 0.001 + max(0.0, 1.0 - 4.0 * abs(mine - other) / max(mine, other));
        fog += w * texture2D(uAir, at);
        all += w;
      }
      fog /= all;
      c = c * fog.a + fog.rgb;
      c += g * 0.018 * (0.4 + 0.6 * fog.a);
      if (uSunAt.z > 0.0) c += glare(vUv) * vSeen;
      vec2 e = vUv - 0.5;
      c *= 1.0 - 0.28 * dot(e, e);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // no bands in the sky
    }`, { ...lit, uMain: { value: main.texture }, uShade: { value: shade.texture }, uGlow: { value: glow.texture }, uAir: { value: air.texture }, uSize: size }, SEEN);

  // Medium: the fog as one even layer and the glare, then only what the renderer itself does on its way to the screen.
  const print = quad(/* glsl */ `
    varying vec2 vUv;
    varying float vSeen;
    uniform sampler2D uMain;
    ${GLARE}
    ${FOG}
    void main() {
      vec3 c = texture2D(uMain, vUv).rgb;
      if (uMist > 0.0) {
        vec3 way = wayTo(vUv);
        float far = length(way);
        vec3 d = way / far;
        c = mix(uHaze * 0.92 + sunIn(d), c, exp(-layer(uEye, d, min(far, 900.0))));
      }
      if (uSunAt.z > 0.0) c += glare(vUv) * vSeen;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { ...lit, uMain: { value: main.texture } }, SEEN);

  const pass = (q: FullScreenQuad, to: THREE.WebGLRenderTarget | null) => {
    renderer.setRenderTarget(to);
    q.render(renderer);
  };
  return {
    /** What the scene has to be drawn into. */
    main,
    resize(w: number, h: number): void {
      if (size.value.x === w && size.value.y === h) return;
      size.value.set(w, h);
      main.samples = renderer.getPixelRatio() >= 1.5 ? 2 : 4; // the pixels of a dense screen are smooth enough
      main.setSize(w, h);
      shade.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      air.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      glow.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    },
    /** Put what is in `main` on the screen, `rich` with everything above. */
    develop(camera: THREE.PerspectiveCamera, rich: boolean): void {
      if (!rich) return pass(print, null);
      unproject.value.copy(camera.projectionMatrixInverse);
      (occlude.material as THREE.ShaderMaterial).uniforms.uZoom.value = 0.5 * camera.projectionMatrix.elements[5];
      pass(occlude, shade);
      pass(bright, glow);
      pass(march, air);
      pass(develop, null);
    },
    /** Give the memory back; it is made again when next drawn into. */
    dispose: () => [main, shade, glow, air].forEach((t) => t.dispose()),
  };
}
