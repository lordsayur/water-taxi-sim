import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// What the High picture has over the others: light from the real sky all round (a small cube of it,
// which three.js blurs for rough surfaces), shade gathering in corners and under things (ambient
// occlusion from the depth), and a glow round what is brighter than the screen. The materials'
// share is RICH in client/weather.ts.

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

export function makeFilm(renderer: THREE.WebGLRenderer) {
  const options = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
  const shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const glow = new THREE.WebGLRenderTarget(4, 4, { ...options, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const size = { value: new THREE.Vector2() };
  const unproject = { value: new THREE.Matrix4() };
  const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));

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
  const develop = quad(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uMain, uShade, uGlow;
    uniform vec2 uSize;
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
      c += g * 0.018;
      vec2 e = vUv - 0.5;
      c *= 1.0 - 0.28 * dot(e, e);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // no bands in the sky
    }`, { uMain: { value: main.texture }, uShade: { value: shade.texture }, uGlow: { value: glow.texture }, uSize: size });

  // Medium: only what the renderer itself does on its way to the screen.
  const print = quad(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uMain;
    void main() {
      gl_FragColor = vec4(texture2D(uMain, vUv).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { uMain: { value: main.texture } });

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
      glow.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    },
    /** Put what is in `main` on the screen, `rich` with everything above. */
    develop(camera: THREE.PerspectiveCamera, rich: boolean): void {
      if (!rich) return pass(print, null);
      unproject.value.copy(camera.projectionMatrixInverse);
      (occlude.material as THREE.ShaderMaterial).uniforms.uZoom.value = 0.5 * camera.projectionMatrix.elements[5];
      pass(occlude, shade);
      pass(bright, glow);
      pass(develop, null);
    },
    /** Give the memory back; it is made again when next drawn into. */
    dispose: () => [main, shade, glow].forEach((t) => t.dispose()),
  };
}
