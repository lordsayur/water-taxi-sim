import * as THREE from 'three';
import { HULLS, newStyle, type Look } from '../shared/rig';
import { beam, beamsOn, decal, lettering, lines, ART_H, ART_W } from './boatModel';
import { flagMesh } from './flag';
import { Solid, type V } from './solid';

// The boats on duty: the river police and the fire brigade (theirs, and the boat the player is lent as one
// of them) and the assistance launch. All are the fibreglass speedboat with a hard top, a wheel stand, livery and lamps.

const [NAVY, WHITE, RED, BLUE, AMBER, ORANGE] = ['#173a8c', '#f4f6f8', '#ff2b2b', '#2f6bff', '#ff8a14', '#f2600c'];
/** What the river police sail: theirs, and the player's while on duty. */
export const POLICE: Omit<Look, 'wear'> = {
  boat: 'speed', engine: 'outboard150', roof: 'none',
  style: { ...newStyle(), name: '', paint: { strake: WHITE, stripe: '#f2c41d', band: NAVY, inside: '#cfd6da', seat: '#4a5563', wood: '#dfe4e8', cowl: WHITE } },
};

/** What the fire brigade sails. */
export const BOMBA: Omit<Look, 'wear'> = {
  boat: 'speed', engine: 'outboard150', roof: 'none',
  style: { ...newStyle(), name: '', paint: { strake: '#c4161c', stripe: '#ffd21f', band: '#c4161c', inside: '#cfd6da', seat: '#4a5563', wood: '#f4f6f8', cowl: '#c4161c' } },
};

/** What the river assistance sails.
 * ponytail: the launch that comes for the player is drawn on this hull but sails as a plank boat, 6 % longer; give Tow.v that shape if it ever shows. */
export const RESCUE: Omit<Look, 'wear'> = {
  boat: 'speed', engine: 'outboard150', roof: 'none',
  style: { ...newStyle(), name: '', paint: { strake: '#f2600c', stripe: '#f4f6f8', band: '#23272c', inside: '#cfd6da', seat: '#4a5563', wood: '#dfe4e8', cowl: '#1b1e23' } },
};

/** Works her lamps, every frame, faster with the siren going, or puts them out; answers with the colour now on the water. */
export type Beacon = (siren: boolean, lit?: boolean) => string;

const CALM = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const HALO = typeof document === 'undefined' ? null : (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, a] of [[0, 1], [0.15, 0.65], [0.45, 0.16], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
/** A lens that shines: its bright glass, and the glare about it. */
function lens(at: V, size: V, color: string, glare: number): THREE.Group {
  const g = new THREE.Group();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  halo.scale.setScalar(glare);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35) }));
  g.add(glass, halo);
  g.position.set(...at);
  return g;
}

const ROOF = 1.86;
/** What both have, on the standard hull: `trim` is her colour, `glass` her two lamps unlit. */
function hardTop(trim: string, glass: [string, string]): Solid {
  const s = new Solid();
  // The hard top: moulded, on four raked legs from the gunwales, over the helm and the wheel stand.
  s.pad([0, ROOF, -1.05], [1.56, 0.1, 3.5], 0.05, WHITE);
  s.pad([0, ROOF - 0.035, -1.05], [1.6, 0.045, 3.54], 0.02, trim);
  for (const side of [-1, 1]) {
    for (const [z0, z1] of [[-2.75, -2.45], [1.05, 0.45]]) {
      const l = lines((z0 + 4) / 8);
      s.tube([[side * (l.b - 0.04), l.top - 0.02, z0], [side * 0.7, ROOF - 0.05, z1]], [0.034, 0.03], '#c9d0d6', 8);
    }
    s.tube([[side * 0.7, ROOF + 0.1, -2.5], [side * 0.7, ROOF + 0.1, 0.4]], [0.014, 0.014], '#c9d0d6', 6); // grab rails
    for (const z of [-2.5, -1.05, 0.4]) s.rod([side * 0.7, ROOF, z], [side * 0.7, ROOF + 0.1, z], 0.012, 0.012, '#c9d0d6', 5);
    s.box([side * 0.79, ROOF - 0.12, -1.05], [0.025, 0.23, 2.5], trim); // the name boards
  }
  // Wheel stand amidships, with its screen.
  s.pad([0, 0.17, 1], [0.56, 0.72, 0.42], 0.05, WHITE);
  s.box([0, 0.2, 0.785], [0.44, 0.34, 0.02], '#23272c');
  s.box([-0.1, 0.27, 0.77], [0.17, 0.12, 0.012], '#2f8f8a');
  s.quad([-0.28, 0.52, 1.14], [0.28, 0.52, 1.14], [0.23, 0.85, 0.98], [-0.23, 0.85, 0.98], '#7fa6b4', true);
  s.bar([-0.23, 0.85, 0.98], [0.23, 0.85, 0.98], 0.025, 0.025, '#c9d0d6');
  s.add(new THREE.TorusGeometry(0.13, 0.014, 6, 18), '#15181b', new THREE.Matrix4().makeRotationX(-0.4).setPosition(0.08, 0.33, 0.7), true);
  // Lamp bar, siren horn, search light.
  s.pad([0, ROOF + 0.1, 0.1], [1.24, 0.07, 0.26], 0.03, '#17191d');
  for (const [x, c] of [[-0.36, glass[0]], [0.36, glass[1]]] as const) s.pad([x, ROOF + 0.2, 0.1], [0.46, 0.15, 0.2], 0.04, c);
  s.pad([0, ROOF + 0.19, 0.1], [0.2, 0.13, 0.2], 0.03, '#dfe4e8');
  s.rod([0, ROOF + 0.1, 0.36], [0, ROOF + 0.1, 0.52], 0.035, 0.1, '#23272c', 12);
  s.rod([0.45, ROOF + 0.05, 0.5], [0.45, ROOF + 0.16, 0.5], 0.03, 0.03, '#23272c', 8);
  s.rod([0.45, ROOF + 0.22, 0.42], [0.45, ROOF + 0.21, 0.6], 0.07, 0.1, WHITE, 12);
  s.rod([0.45, ROOF + 0.21, 0.6], [0.45, ROOF + 0.21, 0.606], 0.085, 0.085, '#fff3cf', 12);
  // The mast aft, for the radar, and whip aerials.
  for (const side of [-1, 1]) s.tube([[side * 0.42, ROOF, -2.5], [side * 0.3, ROOF + 0.42, -2.62], [0, ROOF + 0.46, -2.64]], [0.028, 0.026, 0.026], '#c9d0d6', 8);
  s.rod([0, ROOF + 0.44, -2.64], [0, ROOF + 0.58, -2.64], 0.09, 0.08, WHITE, 12);
  for (const side of [-1, 1]) s.rod([side * 0.62, ROOF, -2.3], [side * 0.66, ROOF + 1.5, -2.75], 0.012, 0.004, '#23272c', 5);
  return s;
}
/** A small flag from `at` aft, narrowing. */
const pennant = ([x, y, z]: V, deep: number, long: number, color: string): THREE.Mesh =>
  flagMesh(7, 4, (i, j) => [x + 0.01 * Math.sin(i), y - (j / 4) * deep * (1 - 0.55 * (i / 7)), z - (i / 7) * long], () => color);
/** The police boat's own: fenders, her pennant, a life ring. */
function policeGear(): THREE.Mesh {
  const s = hardTop(NAVY, ['#5a1418', '#16285e']);
  for (const side of [-1, 1]) {
    // Fat fenders for going alongside.
    for (const t of [0.2, 0.72]) {
      const l = lines(t);
      s.tube([[side * (l.b + 0.07), l.top - 0.04, l.z], [side * (l.b + 0.06), l.top - 0.32, l.z]], [0.06, 0.06], '#23272c', 9);
      s.rod([side * l.b, l.top + 0.02, l.z], [side * (l.b + 0.07), l.top, l.z], 0.01, 0.01, WHITE, 4);
    }
  }
  // Life ring on the port legs.
  for (let i = 0; i < 8; i++) s.add(new THREE.TorusGeometry(0.2, 0.05, 7, 4, Math.PI / 4).rotateZ((i * Math.PI) / 4), i % 2 ? WHITE : '#e0542a', new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-0.86, 1.28, -2.35), true);
  return s.mesh().add(pennant([0.655, ROOF + 1.3, -2.7], 0.28, 0.5, NAVY));
}

/** The launch's: a fat orange collar all round, a towing hoop aft, a water gun and rescue gear. */
function rescueGear(): THREE.Mesh {
  const s = hardTop(ORANGE, ['#7a3a08', '#7a3a08']);
  const n = 16;
  for (const side of [-1, 1]) {
    const at = (t: number): V => { const l = lines(t); return [side * (l.b + 0.05), l.top - 0.05, l.z]; };
    s.tube(Array.from({ length: n + 1 }, (_, i) => at(0.015 + (0.97 * i) / n)), Array.from({ length: n + 1 }, (_, i) => 0.15 - 0.05 * Math.max(0, i / n - 0.7) / 0.3), ORANGE, 12);
    for (const t of [0.12, 0.34, 0.56, 0.76]) s.tube([at(t - 0.012), at(t + 0.012)], [0.157, 0.157], '#23272c', 12, 0); // straps
    for (const t of [0.23, 0.45, 0.66]) { const [x, y, z] = at(t); s.pad([x + side * 0.1, y + 0.1, z], [0.05, 0.035, 0.5], 0.015, WHITE, [0, 0, -side * 0.8]); } // reflective bands
    // The hoop the tow rope is made fast to, braced forward.
    const l = lines(0.02);
    s.tube([[side * (l.b - 0.08), l.top, -3.8], [side * (l.b - 0.1), 1, -3.88], [side * 0.3, 1.12, -3.9], [0, 1.12, -3.9]], [0.035, 0.035, 0.035, 0.035], '#ffc21a', 8);
    s.rod([side * (l.b - 0.09), 0.9, -3.87], [side * (l.b - 0.06), l.top, -3.05], 0.022, 0.022, '#ffc21a', 6);
    // Work lamps looking aft over the tow.
    s.box([side * 0.5, ROOF + 0.12, -2.66], [0.2, 0.13, 0.08], '#23272c');
    s.box([side * 0.5, ROOF + 0.12, -2.705], [0.16, 0.09, 0.01], '#fff3cf');
    for (let i = 0; i < 8; i++) s.add(new THREE.TorusGeometry(0.2, 0.05, 7, 4, Math.PI / 4).rotateZ((i * Math.PI) / 4), i % 2 ? WHITE : ORANGE, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(side * 0.86, 1.28, -2.35), true);
  }
  s.rod([-0.09, 1.12, -3.9], [0.09, 1.12, -3.9], 0.07, 0.07, '#23272c', 12); // the bitt
  // Water gun on the foredeck.
  const f = lines(0.84);
  s.rod([0, f.top, f.z], [0, f.top + 0.3, f.z], 0.07, 0.05, '#c8201c', 10);
  s.rod([0, f.top + 0.32, f.z - 0.14], [0, f.top + 0.46, f.z + 0.5], 0.05, 0.03, '#c8201c', 10);
  s.rod([0, f.top + 0.45, f.z + 0.46], [0, f.top + 0.47, f.z + 0.56], 0.032, 0.045, '#e2b22c', 10);
  // Stretcher on the roof, first aid box and a coil of tow rope below it.
  s.pad([-0.3, ROOF + 0.12, -1.2], [0.42, 0.09, 1.7], 0.04, ORANGE);
  for (const z of [-1.8, -1.2, -0.6]) s.box([-0.3, ROOF + 0.17, z], [0.44, 0.015, 0.07], '#23272c');
  s.pad([0.1, 0.02, -1.9], [0.42, 0.34, 0.3], 0.03, WHITE);
  s.box([0.1, 0.02, -2.055], [0.18, 0.055, 0.01], '#2f9e5f');
  s.box([0.1, 0.02, -2.055], [0.055, 0.18, 0.011], '#2f9e5f');
  for (let i = 0; i < 4; i++) s.add(new THREE.TorusGeometry(0.19 - i * 0.012, 0.03, 6, 16), '#e8dcae', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -0.14 + i * 0.05, -0.3), true);
  return s.mesh();
}

/** A water gun on its swivel, muzzle towards +z; `k` is its size. Turn the group to aim it. */
const MUZZLE = 0.86;
function waterGun(at: V, k: number): THREE.Group {
  const s = new Solid();
  const [PIPE, BRASS] = ['#c4161c', '#d9a62e'];
  s.rod([0, -0.34 * k, 0], [0, -0.06 * k, 0], 0.085 * k, 0.07 * k, '#5a6066', 12);
  s.rod([0, -0.08 * k, 0], [0, 0.02 * k, 0], 0.13 * k, 0.13 * k, BRASS, 14); // the swivel
  for (const e of [-1, 1]) s.tube([[0, 0, -0.02 * k], [e * 0.15 * k, 0.09 * k, 0], [e * 0.13 * k, 0.2 * k, 0.1 * k], [0, 0.22 * k, 0.2 * k]], [0.05 * k, 0.05 * k, 0.05 * k, 0.06 * k], PIPE, 9);
  s.rod([0, 0.22 * k, 0.16 * k], [0, 0.22 * k, 0.66 * k], 0.075 * k, 0.05 * k, PIPE, 12);
  s.rod([0, 0.22 * k, 0.64 * k], [0, 0.22 * k, MUZZLE * k], 0.055 * k, 0.085 * k, BRASS, 14);
  s.rod([0, 0.22 * k, MUZZLE * k], [0, 0.22 * k, (MUZZLE + 0.004) * k], 0.065 * k, 0.065 * k, '#17191d', 12);
  s.add(new THREE.TorusGeometry(0.11 * k, 0.014 * k, 6, 16), '#17191d', new THREE.Matrix4().setPosition(0, 0.12 * k, -0.2 * k), true); // the wheel that lifts it
  s.rod([0, 0.12 * k, -0.2 * k], [0, 0.12 * k, 0], 0.018 * k, 0.018 * k, BRASS, 6);
  const g = new THREE.Group();
  g.add(s.mesh());
  g.position.set(...at);
  return g;
}

/** The fire boat's: pump and gauges, hoses on reels and flaked down ready, a ladder, helmets, foam and extinguishers. */
function fireGear(): THREE.Mesh {
  const [FIRE, YELLOW, HOSE, BRASS, STEEL] = ['#c4161c', '#ffd21f', '#e9dfc2', '#d9a62e', '#aeb6bc'];
  const s = hardTop(FIRE, ['#5a1418', '#5a1418']);
  const n = 16;
  for (const side of [-1, 1]) {
    // A thick black fender all round, for pushing against a burning boat.
    const at = (t: number): V => { const l = lines(t); return [side * (l.b + 0.035), l.top - 0.03, l.z]; };
    s.tube(Array.from({ length: n + 1 }, (_, i) => at(0.015 + (0.97 * i) / n)), Array(n + 1).fill(0.075), '#1c1e21', 10);
    // Hose reels on the quarters, wound full.
    const [rx, ry, rz] = [side * 0.47, 0.36, -2.15];
    for (const e of [-1, 1]) s.rod([rx + e * 0.13, ry, rz], [rx + e * 0.15, ry, rz], 0.27, 0.27, FIRE, 18);
    for (const [r, w] of [[0.21, 0.24], [0.17, 0.25]]) s.rod([rx - w / 2, ry, rz], [rx + w / 2, ry, rz], r, r, HOSE, 18);
    for (let i = 0; i < 5; i++) s.add(new THREE.TorusGeometry(0.215, 0.022, 6, 20), i % 2 ? '#d8ccaa' : HOSE, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(rx - 0.09 + i * 0.045, ry, rz), true);
    s.rod([rx, ry - 0.45, rz], [rx, ry, rz], 0.03, 0.03, STEEL, 6);
    // Extinguishers by the wheel stand, in brackets.
    s.rod([side * 0.46, -0.1, 1.35], [side * 0.46, 0.32, 1.35], 0.075, 0.075, FIRE, 12);
    s.rod([side * 0.46, 0.32, 1.35], [side * 0.46, 0.38, 1.35], 0.03, 0.03, '#17191d', 8);
    s.tube([[side * 0.46, 0.37, 1.35], [side * 0.56, 0.3, 1.38], [side * 0.55, 0.1, 1.4]], [0.012, 0.012, 0.018], '#17191d', 6);
    // Work lamps and grab hoops aft.
    s.box([side * 0.5, ROOF + 0.12, -2.66], [0.2, 0.13, 0.08], '#23272c');
    s.box([side * 0.5, ROOF + 0.12, -2.705], [0.16, 0.09, 0.01], '#fff3cf');
    // Helmets on hooks under the roof's edge.
    for (const [i, z] of [-1.7, -1.2, -0.7].entries()) {
      s.ball([side * 0.66, ROOF - 0.26, z], 0.105, i === 1 ? '#f4f6f8' : YELLOW, [1, 0.85, 1.2], 12);
      s.lathe([side * 0.66, ROOF - 0.31, z], [[0.09, 0.02], [0.155, 0]], i === 1 ? '#f4f6f8' : YELLOW, 14, true, [0.85, 1, 1.15]);
    }
  }
  // The pump amidships: a red box with brass outlets, valves and three gauges.
  s.pad([0, 0.12, -0.35], [0.62, 0.62, 0.7], 0.04, FIRE);
  s.box([0, 0.3, -0.72], [0.5, 0.2, 0.02], '#d5dbdf');
  for (const x of [-0.16, 0, 0.16]) {
    s.rod([x, 0.33, -0.73], [x, 0.33, -0.745], 0.058, 0.058, '#f7f7f3', 14);
    s.bar([x, 0.33, -0.748], [x + 0.025, 0.362, -0.748], 0.008, 0.006, '#c4161c');
    s.rod([x, 0.12, -0.7], [x, 0.12, -0.84], 0.05, 0.062, BRASS, 12);
    s.add(new THREE.TorusGeometry(0.045, 0.01, 5, 12), YELLOW, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.47, -0.55), true);
  }
  // Delivery hoses from it: one forward to the bow gun, the other up the leg to the roof's.
  s.tube([[0.2, 0.02, 0.02], [0.24, -0.12, 0.7], [0.3, -0.12, 1.5], [0.18, 0.1, 2.05], [0, 0.42, 2.3], [0, 0.5, 2.55]], Array(6).fill(0.045), HOSE, 9);
  s.tube([[-0.3, 0.2, -0.3], [-0.6, 0.3, 0.3], [-0.72, 0.9, 0.62], [-0.66, 1.6, 0.5], [-0.4, ROOF + 0.09, 0.35], [-0.12, ROOF + 0.1, -0.35]], Array(6).fill(0.04), HOSE, 9);
  // One flaked down on deck with its branch pipe, ready to hand.
  for (let i = 0; i < 7; i++) s.tube([[-0.34, -0.15 + i * 0.012, 0.35 + i * 0.05], [0.1, -0.15 + i * 0.012, 0.37 + i * 0.05]], [[0.045, 0.02], [0.045, 0.02]], i % 2 ? '#d8ccaa' : HOSE, 8);
  s.rod([0.1, -0.05, 0.7], [0.36, -0.05, 0.86], 0.03, 0.045, BRASS, 10);
  // Foam in drums, a ladder and pike poles on the roof, a jackstaff with her pennant.
  for (const x of [-0.17, 0.17]) s.rod([x, -0.12, -1.35], [x, 0.3, -1.35], 0.15, 0.15, '#2f7fd0', 14);
  for (const x of [0.28, 0.58]) s.bar([x, ROOF + 0.12, -2.35], [x, ROOF + 0.12, 0.05], 0.045, 0.06, STEEL);
  for (let i = 0; i < 9; i++) s.bar([0.28, ROOF + 0.12, -2.25 + i * 0.27], [0.58, ROOF + 0.12, -2.25 + i * 0.27], 0.03, 0.03, STEEL);
  for (const x of [-0.56, -0.48]) {
    s.rod([x, ROOF + 0.09, -2.4], [x, ROOF + 0.09, 0], 0.018, 0.018, '#c98a4b', 6);
    s.rod([x, ROOF + 0.09, 0], [x, ROOF + 0.09, 0.14], 0.022, 0.004, STEEL, 6);
  }
  const f = lines(0.985);
  s.rod([0, f.top, f.z], [0, f.top + 0.75, f.z - 0.02], 0.016, 0.01, STEEL, 6);
  s.box([0, lines(0.84).top + 0.02, lines(0.84).z], [0.5, 0.05, 0.5], '#5a6066'); // the bow gun's bed
  return s.mesh().add(pennant([0, f.top + 0.74, f.z - 0.03], 0.24, 0.39, FIRE));
}

/** Her sides: white for the word, and yellow and red slanting away from it to either end. */
function fireLivery(x: CanvasRenderingContext2D): void {
  const narrow = 6;
  x.fillStyle = '#c4161c';
  x.fillRect(0, 0, ART_W, ART_H);
  x.scale(1 / narrow, 1);
  const w = ART_W * narrow;
  x.fillStyle = '#ffd21f';
  for (let i = 0; i < 40; i++) {
    const [at, s] = [i * 170, i * 170 < w / 2 ? 1 : -1];
    if (at > w * 0.3 && at < w * 0.7) continue;
    x.beginPath();
    for (const [a, b] of [[0, ART_H], [85, ART_H], [85 + s * 190, 0], [s * 190, 0]]) x.lineTo(at + a, b);
    x.fill();
  }
  x.fillStyle = WHITE;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `900 ${ART_H * 1.02}px system-ui, sans-serif`;
  x.fillText('B O M B A', w / 2, ART_H * 0.54);
}

/** Down her sides: chequers at bow and stern, and the word itself, large, amidships. */
function livery(x: CanvasRenderingContext2D): void {
  const [rows, size] = [2, ART_H / 2];
  // The strip is some twenty times as long as it is high and the canvas four, so all is drawn narrow.
  const narrow = 6;
  const w = size / narrow;
  x.fillStyle = WHITE;
  x.fillRect(0, 0, ART_W, ART_H);
  for (let j = 0; j < rows; j++) for (let i = 0; i * w < ART_W; i++) {
    const mid = (i + 0.5) * w;
    if (mid > ART_W * 0.34 && mid < ART_W * 0.66) continue;
    x.fillStyle = (i + j) % 2 ? NAVY : WHITE;
    x.fillRect(i * w, j * size, w + 0.5, size + 0.5);
  }
  x.fillStyle = NAVY;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `900 ${ART_H * 1.02}px system-ui, sans-serif`;
  x.scale(1 / narrow, 1);
  x.fillText('P O L I S', (ART_W / 2) * narrow, ART_H * 0.54);
}

/** The launch's sides: slanting stripes at both ends and what she is for. */
function rescueLivery(x: CanvasRenderingContext2D): void {
  const narrow = 6;
  x.fillStyle = ORANGE;
  x.fillRect(0, 0, ART_W, ART_H);
  x.scale(1 / narrow, 1);
  x.fillStyle = WHITE;
  for (let i = 0; i < 34; i++) {
    const at = i * 180;
    if (at > ART_W * narrow * 0.3 && at < ART_W * narrow * 0.7) continue;
    x.beginPath();
    x.moveTo(at, ART_H);
    x.lineTo(at + 90, ART_H);
    x.lineTo(at + 90 + ART_H * 0.7, 0);
    x.lineTo(at + ART_H * 0.7, 0);
    x.fill();
  }
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `900 ${ART_H * 1.02}px system-ui, sans-serif`;
  x.fillText('RESCUE', (ART_W / 2) * narrow, ART_H * 0.54);
}

/** Turn a speedboat into a police boat. */
export const onDuty = (root: THREE.Group): Beacon => fitOut(root, policeGear(), decal(0.05, 0.87, 0.02, 0.5, true, livery, 0.012), 'POLIS MARIN', 'POLIS', NAVY, [RED, BLUE]);
/** And into the assistance launch, who comes for boats in trouble. */
export const assistance = (root: THREE.Group): Beacon => fitOut(root, rescueGear(), decal(0.05, 0.87, 0.22, 0.72, true, rescueLivery, 0.012), 'RIVER ASSISTANCE', 'RESCUE', ORANGE, [AMBER, AMBER]);

/** And into the fire boat. Her guns turn: see `playHoses`. */
export function bomba(root: THREE.Group): { beacon: Beacon; guns: THREE.Group[] } {
  const beacon = fitOut(root, fireGear(), decal(0.05, 0.87, 0.06, 0.62, true, fireLivery, 0.012), 'BOMBA DAN PENYELAMAT', 'BOMBA', '#c4161c', [RED, RED]);
  const fore = lines(0.84);
  const guns = [waterGun([0, fore.top + 0.36, fore.z], 0.95), waterGun([-0.12, ROOF + 0.38, -0.4], 1.15)];
  root.children[root.children.length - 1].add(...guns);
  return { beacon, guns };
}
const [muzzle, aimed] = [new THREE.Vector3(), new THREE.Vector3()];
/** Turn her guns on a point in the world, and say where the water leaves each. */
export function playHoses(guns: THREE.Group[], [x, y, z]: V): V[] {
  return guns.map((g, i) => {
    g.updateWorldMatrix(true, false);
    const away = g.getWorldPosition(muzzle).distanceTo(aimed.set(x, y, z));
    g.parent!.worldToLocal(aimed).sub(g.position);
    g.rotation.set(-0.3 - away * 0.012, Math.atan2(aimed.x, aimed.z), 0, 'YXZ');
    g.updateWorldMatrix(false, false);
    const k = i ? 1.15 : 0.95;
    return muzzle.set(0, 0.22 * k, MUZZLE * k).applyMatrix4(g.matrixWorld).toArray();
  });
}

function fitOut(root: THREE.Group, gear: THREE.Object3D, sides: THREE.Object3D, name: string, short: string, trim: string, colors: [string, string]): Beacon {
  const { beam: wide, length } = HULLS[POLICE.boat].shape;
  const g = new THREE.Group();
  g.scale.set(wide, 1, length);
  root.add(g);
  g.add(gear, sides);
  for (const side of [-1, 1]) {
    const n = lettering(name, 2.3, 0.2, '#ffffff');
    n.position.set(side * 0.806, ROOF - 0.12, -1.05);
    n.rotation.y = (side * Math.PI) / 2;
    g.add(n);
  }
  // On the roof, for whoever looks down from behind her.
  const top = lettering(short, 1.3, short.length > 5 ? 0.38 : 0.5, trim);
  top.rotation.set(-Math.PI / 2, 0, Math.PI);
  top.position.set(0, ROOF + 0.056, -0.85);
  g.add(top);
  const radar = new THREE.Group();
  radar.position.set(0, ROOF + 0.61, -2.64);
  radar.add(new Solid().pad([0, 0, 0], [0.86, 0.08, 0.1], 0.03, WHITE).pad([0, 0, 0.052], [0.7, 0.045, 0.01], 0.004, trim).mesh());
  const [port, starboard] = [lens([-0.36, ROOF + 0.2, 0.1], [0.47, 0.16, 0.21], colors[0], 2.2), lens([0.36, ROOF + 0.2, 0.1], [0.47, 0.16, 0.21], colors[1], 2.2)];
  // After dark two beams sweep round the river.
  const sweep = new THREE.Group();
  sweep.position.set(0, ROOF + 0.24, 0.1);
  const rays = colors.map((color, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.y = i * Math.PI;
    pivot.add(beam([0, 0, 0.1], 1.5, 11, 0.01, color));
    sweep.add(pivot);
    return pivot;
  });
  g.add(radar, port, starboard, sweep);
  return (siren, lit = true) => {
    const ms = performance.now();
    radar.rotation.y = ms / 420;
    // Turn and turn about; with the siren, two quick flashes a side. Never more than about four
    // small flashes a second, and the glow on the water only changes sides: this must hurt nobody.
    const k = (ms / (siren ? 960 : 1500)) % 1;
    const half = (k * 2) % 1;
    const on = siren && !CALM ? half < 0.32 || (half > 0.5 && half < 0.82) : half < 0.7;
    port.visible = lit && on && k < 0.5;
    starboard.visible = lit && on && k >= 0.5;
    sweep.rotation.y = ms / (siren ? 260 : 620);
    for (const r of rays) r.visible = lit && beamsOn();
    return lit ? colors[k < 0.5 ? 0 : 1] : '#000000';
  };
}
