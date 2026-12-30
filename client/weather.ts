import * as THREE from 'three';
import { DECK_Y } from '../shared/prefabs';
import { WIND } from '../shared/waves';

// How the village ages. The Blender kit ships flat colours (tools/kampong_kit.py MATS);
// this adds what the river and the sun do to them, procedurally and in world space, so no
// texture is downloaded and nothing needs UVs: lapped boards, corrugated sheets with rust,
// planks that vary, and a dark slimy band on everything that stands in the tide.

/** Distance haze shared by the water, the sky's horizon and every lit material. */
export const HAZE = new THREE.Color(0.62, 0.79, 0.93);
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
    c *= mix(vec3(0.62, 0.57, 0.5), vec3(1.0), smoothstep(2.4, 3.3, vWPos.y + LIFT + wear * 0.5));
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
    c *= 0.74 + 0.32 * big + 0.2 * small;
    c = mix(c, c * vec3(1.3, 1.15, 0.75), 0.3 * smoothstep(0.55, 0.85, small));
    float leaf = wNoise(vWPos * vec3(13.0, 19.0, 13.0));
    c *= 1.0 + 0.55 * (leaf - 0.5) * (1.0 - smoothstep(0.02, 0.09, fwidth(vWPos.y) + fwidth(vWPos.x)));
    #ifdef RICH
      // Sprays of leaves with the dark of the crown between them.
      float near = 1.0 - smoothstep(0.05, 0.3, fwidth(vWPos.y) + fwidth(vWPos.x));
      float spray = wNoise(vWPos * vec3(3.4, 4.6, 3.4) + 2.0 * small);
      float tip = wNoise(vWPos * vec3(8.0, 11.0, 8.0) + 7.0);
      c *= mix(0.8, 0.38 + 0.85 * smoothstep(0.25, 0.75, spray * 0.6 + tip * 0.4), near) * (0.75 + 0.35 * smoothstep(-0.6, 0.7, vWNor.y));
    #endif
    nudge = 0.4 * (vec3(small, wNoise(vWPos * 5.5 + 17.0), wNoise(vWPos * 5.5 + 31.0)) - 0.5);`;
COATS.Ragged = /* glsl */ `
    float fine = wNoise(vWPos * 7.0) * 0.6 + wNoise(vWPos * 15.0) * 0.4;
    float edge = abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos)));
    if (fine > edge * 1.5 + 0.3) discard;
    c *= 0.86 + 0.28 * fine;` + COATS.Leaf;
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
// The city's plaster: patchy paint, rain running down from every ledge, damp rising from the street. Tarmac too, seen from above.
COATS.Render = /* glsl */ `
    float big = wNoise(vWPos * vec3(0.45, 0.6, 0.45));
    float fine = wNoise(vWPos * 3.1);
    c *= 0.86 + 0.16 * big + 0.1 * fine;
    float up = smoothstep(0.5, 0.8, abs(vWNor.y));
    float run = wNoise(vec3(vWPos.xz * 2.6, vWPos.y * 0.13).xzy) * 0.65 + wNoise(vec3(vWPos.xz * 7.0, vWPos.y * 0.3).xzy) * 0.35;
    c = mix(c, c * vec3(0.6, 0.57, 0.5), (1.0 - up) * 0.5 * smoothstep(0.5, 0.8, run));
    c = mix(c, vec3(dot(c, vec3(0.33))) * 1.2, 0.3 * smoothstep(0.45, 0.8, big));
    c *= mix(mix(vec3(0.62, 0.6, 0.52), vec3(1.0), smoothstep(2.5, 3.6, vWPos.y + LIFT + fine * 0.8)), vec3(1.0), up);`;
// Dressed stone: slabs underfoot, staggered courses up a wall, weed and slime where the tide reaches.
COATS.Stone = /* glsl */ `
    float up = step(0.6, abs(vWNor.y));
    vec2 along = abs(vWNor.x) > abs(vWNor.z) ? vWPos.zy : vWPos.xy;
    vec2 q = mix(along / vec2(1.3, 0.55), vWPos.xz / 0.92, up);
    q.x += 0.5 * mod(floor(q.y), 2.0) * (1.0 - up);
    vec2 e = min(fract(q), 1.0 - fract(q)) * mix(vec2(1.3, 0.55), vec2(0.92), up);
    float aa = 1.0 - smoothstep(0.12, 0.5, max(fwidth(vWPos.x) + fwidth(vWPos.z), fwidth(vWPos.y)));
    c *= mix(1.0, 0.86 + 0.24 * wHash(vec3(floor(q), 4.0 + up)), aa);
    c *= 1.0 - 0.34 * aa * (1.0 - smoothstep(0.012, 0.04, min(e.x, e.y)));
    float big = wNoise(vWPos * 0.5);
    float fine = wNoise(vWPos * 2.7);
    c *= 0.84 + 0.18 * big + 0.12 * fine;
    c = mix(c, vec3(0.3, 0.28, 0.2), 0.32 * smoothstep(0.55, 0.85, big * 0.6 + fine * 0.4));
    c = mix(vec3(0.035, 0.042, 0.02), c, smoothstep(0.35, 1.25, vWPos.y + (fine - 0.5) * 0.8));`;
// Window glass: each pane catches the sky its own way, some with a curtain drawn.
COATS.Pane = /* glsl */ `
    vec3 id = floor(vWPos * (1.0 - abs(vWNor)) / vec3(1.3, 1.75, 1.3) + 0.25);
    float h = wHash(id);
    c *= 0.7 + 0.55 * h;
    c = mix(c, vec3(0.42, 0.56, 0.62), 0.35 * smoothstep(0.35, 0.75, wNoise(vec3(vWPos.x + vWPos.z, vWPos.y * 1.3, 2.0) * 0.55)));
    if (h > 0.72) c = mix(c, vec3(0.55, 0.5, 0.4), 0.5);`;
// Anything varnished, moulded or worn, in its own axes: only the High picture shows more than its colour.
// Wood is known by its hue, and grained along z: the way a boat's planks run.
// ponytail: paint of just that brown is grained too; upgrade path is a vertex attribute for the stuff.
COATS.Fine = /* glsl */ `
    #ifdef RICH
      float gr = c.g / max(c.r, 0.001), br = c.b / max(c.r, 0.001);
      float wood = smoothstep(0.24, 0.32, gr) * (1.0 - smoothstep(0.55, 0.62, gr)) * smoothstep(0.045, 0.075, br) * (1.0 - smoothstep(0.17, 0.25, br));
      float ring = wNoise(vWPos * vec3(9.0, 9.0, 0.7));
      float line = wNoise(vec3(vWPos.xy * 75.0, vWPos.z * 2.2) + ring * 5.0);
      float worn = wNoise(vWPos * 2.1);
      float speck = wNoise(vWPos * 34.0);
      c *= mix(0.93 + 0.07 * worn + 0.05 * speck, 0.5 + 0.38 * line + 0.42 * ring, wood);
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.16 * wood);
      richR = mix(0.16 * speck + 0.2 * (worn - 0.6), 0.12 + 0.25 * line, wood) - 0.2;
    #endif`;
// Cloth, skin and hair.
COATS.Cloth = /* glsl */ `
    #ifdef RICH
      c *= 0.9 + 0.12 * wNoise(vWPos * 14.0) + 0.06 * wNoise(vWPos * 90.0);
      richR = 0.16;
    #endif`;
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
    coat(b, coatKey, false, false, 0, 'flex');
    cache.set(key, b);
  }
  return b;
}

/** A town's surface, vertex-coloured, softly floodlit after dark; `lift` as for `coat`. */
export function town(coatKey: 'Plain' | 'Render' | 'WallPaint' | 'Stone' | 'Roof' | 'Shingle' | 'Deck' | 'Pile', strength = 0.07, lift = 0): THREE.MeshStandardMaterial {
  const m = lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: coatKey === 'Roof' ? 0.6 : 0.82 }), 0xffd9a0, strength);
  coat(m, coatKey, false, true, lift);
  return m;
}

/** Windows, that light up after dark. */
export function panes(): THREE.MeshStandardMaterial {
  const m = lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.2 }), 0xffbf6b, 0.6);
  coat(m, 'Pane');
  return m;
}

/** The greens of every tree and lawn. */
export const GREENS = ['#4f8a3a', '#5d9b42', '#6ba84a', '#478040', '#7fb553'];
export const GRASS = '#67a345';

/** A lawn, trodden down to sandy earth round each of `bare`: from (ax, az) to (bx, bz) in the world, `r` metres to either side. */
export function lawn(bare: { a: [number, number]; b: [number, number]; r: number }[]): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const f = (n: number) => n.toFixed(2);
  const key = `Lawn${bare.length}`;
  COATS[key] = /* glsl */ `
    float big = wNoise(vec3(vWPos.xz * 0.35, 1.0));
    float mid = wNoise(vec3(vWPos.xz * 1.7, 4.0));
    float blade = wNoise(vec3(vWPos.xz * vec2(11.0, 15.0), 7.0));
    c *= 0.88 + 0.16 * big + 0.1 * mid + 0.34 * (blade - 0.5) * (1.0 - smoothstep(0.03, 0.12, fwidth(vWPos.x) + fwidth(vWPos.z)));
    c = mix(c, c * vec3(1.18, 1.1, 0.9), smoothstep(0.45, 0.8, big));
    float d = 9.0; vec2 ab, ap;
    ${bare.map(({ a, b, r }) => `ab = vec2(${f(b[0] - a[0])}, ${f(b[1] - a[1])}); ap = vWPos.xz - vec2(${f(a[0])}, ${f(a[1])}); d = min(d, length(ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 0.01), 0.0, 1.0)) - ${f(r)});`).join('\n    ')}
    c = mix(c, vec3(0.6, 0.5, 0.34) * (0.9 + 0.2 * mid), 0.85 * (1.0 - smoothstep(-0.35, 0.45, d + (big - 0.5) * 1.5 + (mid - 0.5) * 0.7)));`;
  coat(m, key);
  return m;
}

/** Leaves and grass, vertex-coloured. `ragged` frays the outline of a crown, for those close by. `sway` for what stands up in the wind. */
export function leafy(ragged: boolean, sway?: Sway): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  coat(m, ragged ? 'Ragged' : 'Leaf', false, false, 0, sway);
  return m;
}

/** Vertex-coloured timber or thatch on something that moves: the pattern stays with her. */
export function aboardShip(coatKey: 'Teak' | 'Thatch'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  coat(m, coatKey, true);
  return m;
}

// The High picture (client/realism.ts): what a coat paints is also felt, as relief and as sheen.
let rich = false;
const coated: THREE.Material[] = [];
export function setRich(on: boolean): void {
  if (on === rich) return;
  rich = on;
  for (const m of coated) m.needsUpdate = true;
}
const RELIEF = /* glsl */ `
#ifdef RICH
  {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection;
    float close = 1.0 - smoothstep(0.012, 0.09, length(sx) + length(sy));
    vec3 tilt = sign(det) * (dFdx(richH) * r1 + dFdy(richH) * r2) * close / max(abs(det), 1e-9);
    normal = normalize(normal - tilt / max(1.0, length(tilt) * 1.2)); // no steeper than about forty-five degrees
  }
#endif`;

/** The wind on everything that gives: how hard it pushes, x and z, and the time. */
const blowing = { value: new THREE.Vector3() };
/** `wind` as in Air: a breath at 0.25, a storm at 1. */
export function setBreeze(t: number, wind: number): void {
  const push = wind * (0.4 + 0.6 * wind);
  blowing.value.set(WIND.x * push, WIND.z * push, t);
}
/** What gives to it. `tree`: instanced, its foot at 0, bends the more the higher and its leaves stir. `crown`: leaves standing over
 * a city street. `grass`: blades. `flex`: by the vertex's `flex`, 1 for WIRE_SWING metres; poles and the wires between them go together, as all of them
 * ask the same gusts by where they stand. */
export type Sway = 'tree' | 'crown' | 'grass' | 'flex';
export const WIRE_SWING = 0.7;
const GIVES: Record<Sway, string> = {
  tree: `vec2 foot = whole[3].xz;
    float own = dot(foot, vec2(1.7, 2.3));
    float high = max(position.y, 0.0) * 0.11;
    float out2 = length(position.xz);
    vec2 w = windAt(foot, own);
    float tips = min(out2, 3.2);
    push.xz = w * (high * high * 1.4 + 0.07 * tips * tips); // over it goes, and the ends of the leaves stream
    push += vec3(w.x, 0.7 * length(w), w.y) * 0.07 * tips * sin(uBlowing.z * 4.6 + own + dot(position, vec3(1.9, 0.8, 1.6)));`,
  crown: `vec2 at = (whole * vec4(position, 1.0)).xz;
    float leaf = smoothstep(${(DECK_Y + 2).toFixed(1)}, ${(DECK_Y + 4).toFixed(1)}, position.y);
    push.xz = windAt(at, 0.0) * leaf * (0.2 + 0.05 * sin(uBlowing.z * 4.6 + dot(position, vec3(1.9, 0.8, 1.6))));`,
  grass: `vec2 at = whole[3].xz;
    push.xz = windAt(at, dot(at, vec2(3.1, 4.7))) * position.y * position.y * 1.6;`,
  flex: `if (flex > 0.0) push.xz = windAt((whole * vec4(position, 1.0)).xz, 0.0) * flex * ${WIRE_SWING};`,
};
/** Have a vertex shader give to the wind. The gusts travel over the river, so one tree bends after the next. Shadows stay where they are:
 * ponytail: they are drawn once in a while (invalidateShadows); upgrade path is a depth material that sways and a map drawn every frame. */
export function sways(s: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, how: Sway): void {
  s.uniforms.uBlowing = blowing;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
uniform vec3 uBlowing;
${how === 'flex' ? 'attribute float flex;' : ''}
vec2 windAt(vec2 at, float own) {
  float along = dot(at, vec2(${WIND.x}, ${WIND.z})) * 0.045;
  float gust = 0.5 + 0.3 * sin(uBlowing.z * 0.53 - along) + 0.2 * sin(uBlowing.z * 1.31 + 1.0 - along * 2.3);
  return uBlowing.xy * (0.25 + 0.75 * gust + 0.2 * sin(uBlowing.z * 2.2 + own + along * 3.0));
}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    mat4 whole = modelMatrix;
    #ifdef USE_INSTANCING
      whole = modelMatrix * instanceMatrix;
    #endif
    vec3 push = vec3(0.0);
    ${GIVES[how]}
    // Out of the world's axes into its own.
    transformed += vec3(dot(whole[0].xyz, push) / dot(whole[0].xyz, whole[0].xyz), dot(whole[1].xyz, push) / dot(whole[1].xyz, whole[1].xyz), dot(whole[2].xyz, push) / dot(whole[2].xyz, whole[2].xyz));
  }`);
}

/** `lit`: what glows after dark is light falling on it, so it takes the surface's own colour. `lift`: how far below the walkways the foot of a wall is. */
export function coat(m: THREE.MeshStandardMaterial, coatKey: string, moves = false, lit = false, lift = 0, sway?: Sway): void {
  coated.push(m);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        mat4 whole = ${moves ? 'mat4(1.0)' : 'modelMatrix'};
        #if defined(USE_INSTANCING) && ${moves ? 0 : 1}
          whole = modelMatrix * instanceMatrix;
        #endif
        vWPos = (whole * vec4(${sway ? 'position' : 'transformed'}, 1.0)).xyz; // at rest: the pattern goes with it
        vWNor = mat3(whole) * objectNormal;`);
    if (sway) sways(s, sway);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${rich ? '#define RICH' : ''}\n#define LIFT ${lift.toFixed(2)}\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 nudge = vec3(0.0);
float richH = 0.0, richR = 0.0;
{ vec3 c = diffuseColor.rgb;
${COATS[coatKey]}
c = max(c, 0.0);
#ifdef RICH
  const vec3 lum = vec3(0.3, 0.6, 0.1);
  float tone = clamp(dot(c, lum) / max(dot(diffuseColor.rgb, lum), 0.001), 0.0, 1.6);
  ${moves ? 'richH = 0.004 * tone;' : `float gritty = wNoise(vWPos * 17.0);
  c *= 0.9 + 0.2 * gritty;
  richH = ${/^(Leaf|Ragged|Lawn)/.test(coatKey) ? '0.07' : '0.014'} * (tone + 0.35 * gritty);
  richR = 0.22 * (gritty - 0.5) + 0.3 * (1.0 - min(tone, 1.0));`}
  c = max(mix(vec3(dot(c, lum)), c, ${moves ? '0.97' : '1.06'}), 0.0) * 0.9;
#endif
diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + richR, 0.06, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * nudge);' + RELIEF);
    if (lit) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * 1.8;');
  };
  m.customProgramCacheKey = () => `coat:${coatKey}:${moves}:${lit}:${lift}:${rich}:${sway}`;
}
