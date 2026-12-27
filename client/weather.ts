import * as THREE from 'three';

// How the village ages. The Blender kit ships flat colours (tools/kampong_kit.py MATS);
// this adds what the river and the sun do to them, procedurally and in world space, so no
// texture is downloaded and nothing needs UVs: lapped boards, corrugated sheets with rust,
// planks that vary, and a dark slimy band on everything that stands in the tide.

/** Distance haze shared by the water, the sky's horizon and every lit material. */
export const HAZE = new THREE.Color(0.66, 0.75, 0.8);
export const HAZE_DENSITY = 0.0019;

const NOISE = /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNor;
float wHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float wNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

// Each snippet edits `c` (linear base colour); `nudge` tilts the normal, world space.
const COATS: Record<string, string> = {
  // Painted lap-board: a shadow line under every board, chalky fading, grime from the floor up.
  WallPaint: /* glsl */ `
    float row = vWPos.y / 0.21; float e = fract(row);
    float aa = 1.0 - smoothstep(0.15, 0.6, fwidth(row));
    c *= 1.0 - 0.3 * aa * (1.0 - smoothstep(0.0, 0.14, e));
    c *= 0.93 + 0.12 * wHash(vec3(floor(row), floor(vWPos.xz / 3.0)));
    float wear = wNoise(vec3(vWPos.xz * 1.3, vWPos.y * 0.5).xzy);
    c = mix(c, vec3(dot(c, vec3(0.33))) * 1.25, 0.22 * wear);
    c *= mix(vec3(0.62, 0.57, 0.5), vec3(1.0), smoothstep(2.4, 3.3, vWPos.y + wear * 0.5));
    nudge.y -= 0.12 * aa * (e - 0.5);`,
  // Bare boards: silver-grey, each its own shade, streaked by rain.
  WallTimber: /* glsl */ `
    float row = vWPos.y / 0.18; float e = fract(row);
    float aa = 1.0 - smoothstep(0.15, 0.6, fwidth(row));
    c *= 1.0 - 0.42 * aa * (1.0 - smoothstep(0.0, 0.15, e));
    c *= 0.72 + 0.5 * wHash(vec3(floor(row), floor(vWPos.xz / 2.2)));
    float streak = wNoise(vec3(vWPos.xz * 7.0, vWPos.y * 0.4).xzy);
    c = mix(c, vec3(0.32, 0.31, 0.29), 0.45 * streak);
    c *= mix(vec3(0.6), vec3(1.0), smoothstep(2.4, 3.2, vWPos.y));`,
  // Corrugated sheet: ribs run down the slope whichever way the house is turned.
  Roof: /* glsl */ `
    vec2 fall = length(vWNor.xz) > 0.05 ? normalize(vWNor.xz) : vec2(1.0, 0.0);
    vec2 across = vec2(-fall.y, fall.x);
    float u = dot(vWPos.xz, across) / 0.2;
    float aa = 1.0 - smoothstep(0.2, 0.7, fwidth(u));
    nudge.xz += across * cos(u * 6.2832) * 0.42 * aa;
    c *= 1.0 - 0.16 * aa * (0.5 + 0.5 * sin(u * 6.2832));
    float sheet = wHash(vec3(floor(u / 5.0), floor(dot(vWPos.xz, fall) / 2.4), 1.0));
    c *= 0.86 + 0.24 * sheet;
    float rust = wNoise(vec3(vWPos.xz * 0.55, 3.0)) * 0.65 + wNoise(vec3(vWPos.xz * 2.7, 9.0)) * 0.35;
    c = mix(c, vec3(0.23, 0.085, 0.03), 0.75 * smoothstep(0.56, 0.78, rust + 0.12 * sheet));
    c = mix(c, vec3(dot(c, vec3(0.33))) * 1.5 + 0.02, 0.16 * wNoise(vec3(vWPos.xz * 0.25, 5.0)));`,
  // Planks.
  Deck: /* glsl */ `
    c *= 0.78 + 0.4 * wHash(floor(vWPos.xzx / 0.51));
    c *= 0.88 + 0.24 * wNoise(vWPos * vec3(6.0, 2.0, 6.0));`,
  // Anything standing in the tide: bleached above, black-green and barnacled at the line.
  Pile: /* glsl */ `
    float n = wNoise(vWPos * vec3(5.0, 1.6, 5.0));
    c *= 0.75 + 0.5 * n;
    float tide = vWPos.y + (n - 0.5) * 0.5;
    c = mix(vec3(0.028, 0.034, 0.016), c, smoothstep(0.35, 1.05, tide));
    c = mix(c, vec3(0.3, 0.29, 0.23), 0.55 * smoothstep(0.5, 0.75, n) * smoothstep(0.55, 0.8, tide) * (1.0 - smoothstep(0.8, 1.15, tide)));`,
  // Everything else just loses its showroom finish.
  Plain: /* glsl */ `c *= 0.86 + 0.2 * wNoise(vWPos * 2.3);`,
};
// Foliage: clumps of leaves catching the light, dark in between and underneath.
COATS.Leaf = /* glsl */ `
    float big = wNoise(vWPos * 1.1);
    float small = wNoise(vWPos * 5.5);
    c *= 0.5 + 0.55 * big + 0.42 * small;
    c = mix(c, c * vec3(1.35, 1.2, 0.6), 0.35 * smoothstep(0.55, 0.85, small));
    nudge = 0.75 * (vec3(small, wNoise(vWPos * 5.5 + 17.0), wNoise(vWPos * 5.5 + 31.0)) - 0.5);`;
COATS.Ragged = /* glsl */ `
    float fine = wNoise(vWPos * 7.0) * 0.6 + wNoise(vWPos * 15.0) * 0.4;
    float edge = abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos)));
    if (fine > edge * 1.5 + 0.3) discard;
    c *= 0.75 + 0.5 * fine;` + COATS.Leaf;
// Wooden shingles in staggered courses, each its own shade, with moss where the rain lies.
COATS.Shingle = /* glsl */ `
    vec2 fall = length(vWNor.xz) > 0.05 ? normalize(vWNor.xz) : vec2(1.0, 0.0);
    float down = dot(vWPos.xz, fall) / 0.27; float row = floor(down); float e = fract(down);
    float side = dot(vWPos.xz, vec2(-fall.y, fall.x)) / 0.24 + 0.5 * mod(row, 2.0); float s = fract(side);
    float aa = 1.0 - smoothstep(0.15, 0.6, max(fwidth(down), fwidth(side)));
    c *= mix(0.95, 0.72 + 0.46 * wHash(vec3(floor(side), row, 2.0)), aa);
    c *= 1.0 - 0.5 * aa * max(1.0 - smoothstep(0.0, 0.16, 1.0 - e), 1.0 - smoothstep(0.0, 0.07, min(s, 1.0 - s)));
    c = mix(c, vec3(0.12, 0.16, 0.06), 0.4 * smoothstep(0.6, 0.85, wNoise(vec3(vWPos.xz * 0.7, 3.0))));
    nudge.xz += fall * 0.25 * aa * (e - 0.5);`;
// A ship's timber, in her own axes (z along her): laid deck, grain along the sides, salt and weed at the waterline.
COATS.Teak = /* glsl */ `
    float laid = smoothstep(0.75, 0.9, vWNor.y);
    float u = vWPos.x / 0.34; float e = abs(fract(u) - 0.5);
    float aa = 1.0 - smoothstep(0.15, 0.6, fwidth(u));
    float butt = wHash(vec3(floor(u), 3.0, 1.0)) * 6.0;
    float plank = wHash(vec3(floor(u), floor((vWPos.z + butt) / 6.0), 7.0));
    float grain = wNoise(vec3(vWPos.xy * vec2(6.0, 11.0), vWPos.z * 0.5));
    float big = wNoise(vWPos * vec3(0.5, 0.9, 0.16));
    c *= mix(0.74 + 0.34 * grain + 0.24 * big, (0.8 + 0.3 * plank + 0.1 * grain) * (1.0 - 0.5 * aa * smoothstep(0.42, 0.47, e)), laid);
    float tide = vWPos.y + (big - 0.5) * 0.9 + (grain - 0.5) * 0.35;
    c = mix(c, vec3(0.34, 0.31, 0.25), 0.4 * grain * smoothstep(0.7, 1.0, tide) * (1.0 - smoothstep(1.1, 2.1, tide)));
    c = mix(vec3(0.035, 0.045, 0.02), c, smoothstep(0.25, 0.85, tide));`;
// Palm thatch and split-bamboo matting: strands running down the slope to either side.
COATS.Thatch = /* glsl */ `
    float strand = wNoise(vec3(vWPos.z * 13.0, vWPos.x * 1.3, vWPos.y * 1.3));
    c *= 0.62 + 0.45 * strand + 0.3 * wNoise(vWPos * vec3(1.2, 1.2, 2.6));`;
COATS.Concrete = COATS.Pile;
COATS.Beam = COATS.Deck;
COATS.WallWhite = COATS.Plain;

const ROUGH: Record<string, [roughness: number, metalness: number]> = {
  Glass: [0.12, 0.3], Gold: [0.3, 0.25], RoofTin: [0.62, 0.15], RoofBlue: [0.55, 0.15], RoofTeal: [0.55, 0.15], Metal: [0.45, 0.6], PipeBlue: [0.45, 0],
};

const coatOf = (name: string): string => (name.startsWith('Roof') && name !== 'RoofUnder' ? 'Roof' : COATS[name] ? name : 'Plain');

// Everything that lights up after dark: windows, lamps, floodlit walls.
const glowing: { m: THREE.MeshStandardMaterial; day: THREE.Color; night: THREE.Color }[] = [];
let night = 0;

/** Have `m` give off `color` at `strength` by night, and what it does now by day. */
export function lightAtNight<M extends THREE.MeshStandardMaterial>(m: M, color: THREE.ColorRepresentation, strength: number): M {
  const g = { m, day: m.emissive.clone().multiplyScalar(m.emissiveIntensity), night: new THREE.Color(color).multiplyScalar(strength) };
  m.emissiveIntensity = 1;
  glowing.push(g);
  m.emissive.lerpColors(g.day, g.night, night);
  return m;
}

/** Bring the lights up: 0 by day, 1 at night. */
export function setNight(k: number): void {
  night = k;
  for (const g of glowing) g.m.emissive.lerpColors(g.day, g.night, k);
}

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** The kit's name for a material: `WallPaint_baked.001` -> `WallPaint`. */
export const coatName = (name: string): string => name.split(/[_.]/)[0];

/** The one shared, weathered material for a kit material name and colour. */
export function weathered(name: string, color: THREE.Color): THREE.MeshStandardMaterial {
  const key = `${name}|${color.getHexString()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [roughness, metalness] = ROUGH[name] ?? [0.88, 0];
  const m = new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
  if (name === 'Glass' || name === 'Lamp') m.userData.glow = name;
  if (name === 'Gold') m.emissive.copy(color).multiplyScalar(0.22);
  if (name === 'Lamp') m.emissive.set(0xffe2a0).multiplyScalar(0.7);
  coat(m, coatOf(name));
  cache.set(key, m);
  return m;
}

/** The material to batch `m` (from `weathered`) under: one for everything that ages and
 * shines alike, whatever its colour, which goes in the vertices instead. */
export function batched(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const coatKey = coatOf(m.name);
  const key = `batch|${coatKey}|${m.userData.glow ?? ''}|${m.roughness}|${m.metalness}|${m.emissive.getHexString()}`;
  let b = cache.get(key);
  if (!b) {
    b = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive });
    if (m.userData.glow) lightAtNight(b, 0xffc271, m.userData.glow === 'Lamp' ? 2.2 : 0.75);
    coat(b, coatKey);
    cache.set(key, b);
  }
  return b;
}

/** Leaves and grass, vertex-coloured. `ragged` frays the outline of a crown, for those close by. */
export function leafy(ragged: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  coat(m, ragged ? 'Ragged' : 'Leaf');
  return m;
}

/** Vertex-coloured timber or thatch on something that moves: the pattern stays with her. */
export function aboardShip(coatKey: 'Teak' | 'Thatch'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  coat(m, coatKey, true);
  return m;
}

function coat(m: THREE.MeshStandardMaterial, coatKey: string, moves = false): void {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        mat4 whole = ${moves ? 'mat4(1.0)' : 'modelMatrix'};
        #ifdef USE_INSTANCING
          whole = modelMatrix * instanceMatrix;
        #endif
        vWPos = (whole * vec4(transformed, 1.0)).xyz;
        vWNor = mat3(whole) * objectNormal;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 nudge = vec3(0.0);\n{ vec3 c = diffuseColor.rgb;\n${COATS[coatKey]}\ndiffuseColor.rgb = max(c, 0.0); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * nudge);');
  };
  m.customProgramCacheKey = () => `coat:${coatKey}:${moves}`;
}
