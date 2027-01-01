import * as THREE from 'three';
import type { Pose, Sway } from '../shared/ragdoll';
import { CLOTH, Solid, type V } from './solid';

// The people of the river, built in code so shirts, headwear and pose are parameters and
// the walk is a real stride: a boatman, men in baju melayu with songkok, women in baju
// kurung and tudung, tourists, paddlers, and the child who dances on a racing bow. Feet at y = 0 (standing) or hips at y = 0 (sitting),
// facing +z, about 1.7 m tall.

export type Look = 'boatman' | 'man' | 'woman' | 'tourist' | 'paddler' | 'dancer';
export interface Person {
  root: THREE.Group;
  /** Metres walked so far; null stands still. `run` 0 to 1 leans into it, with longer strides. */
  stride: (metres: number | null, run?: number) => void;
  /** Both arms up, waving for help at time `t`. */
  wave: (t: number) => void;
  /** Astride a saddle, both hands on the bars; on her feet on a board, knees bent, hips where they were; or sitting as before. */
  mount: (how: 'seat' | 'saddle' | 'board') => void;
  /** Both hands on a fishing rod held out in front, turned `lean` (-1 left to 1 right) and drawn back by `pull`, 0 to 1. */
  hold: (lean: number, pull: number) => void;
  /** What turns at the hips: whatever is worn goes in here. */
  trunk: THREE.Group;
  /** Shaken: on a seat the trunk and arms swing and the legs stay; standing, it is added to the pose. */
  sway: (s: Sway) => void;
  /** On their feet and unsure of them, at time `t`: arms out and beating, `k` 0 to 1. After `stride`. */
  teeter: (k: number, t: number) => void;
  /** Both arms out in front, under something carried. After `stride`. */
  carry: () => void;
  /** Limp, as thrown, `k` 1, easing to standing straight at 0. The root stands HIP below the hips, turned `yaw`. */
  limp: (pose: Pose, k: number, yaw: number) => void;
  /** One who `climbs`: bent arms, wrists at these places in the trunk's axes; null for the arms he has otherwise. */
  grip: (wrists: [THREE.Vector3, THREE.Vector3] | null) => void;
  /** The dancer only: `beat` counts the beats so far; `energy` 0 stands easy, 1 is all out. */
  dance: (beat: number, energy: number) => void;
}

/** A foam life vest over a torso whose hips are at `y`: two front panels, a back, straps and buckles. */
function vest(s: Solid, y: number, color: string): void {
  for (const x of [-0.088, 0.088]) {
    s.pad([x, y + 0.24, 0.112], [0.15, 0.36, 0.075], 0.032, color);
    s.pad([x, y + 0.33, 0.152], [0.1, 0.03, 0.006], 0.002, '#e9ecdc');
    s.tube([[x, y + 0.4, 0.105], [x * 1.12, y + 0.478, 0.02], [x, y + 0.4, -0.1]], [[0.036, 0.016], [0.036, 0.016], [0.036, 0.016]], color, 6);
  }
  s.pad([0, y + 0.24, -0.118], [0.33, 0.36, 0.065], 0.03, color);
  s.pad([0, y + 0.33, -0.152], [0.26, 0.03, 0.006], 0.002, '#e9ecdc');
  for (const h of [0.14, 0.23]) {
    s.pad([0, y + h, 0.151], [0.3, 0.022, 0.008], 0.003, '#23262b');
    s.pad([0, y + h, 0.157], [0.05, 0.034, 0.012], 0.004, '#111316');
    for (const x of [-1, 1]) s.pad([x * 0.176, y + h, 0], [0.012, 0.024, 0.2], 0.004, '#23262b');
  }
}

/** A life vest, worn over the torso of a sitting figure. */
export function vestMesh(): THREE.Mesh {
  if (!worn) {
    const s = new Solid();
    vest(s, 0.08, '#ef6a1f');
    worn = s.mesh(CLOTH);
  }
  return worn.clone(); // all of one shape
}
let worn: THREE.Mesh | undefined;

const SKINS = ['#c48a62', '#b07650', '#d39b74'];
export const HIP = 0.82;
const DOWN = new THREE.Vector3(0, -1, 0);
const KNEE = -0.39;

/** The head on its neck, hips at y = 0: face, ears, and hair unless something covers it. */
function head(s: Solid, skin: THREE.Color, hair: string | null): void {
  const at = (y: number, z: number): V => [0, y, z];
  s.tube([at(0.47, -0.012), at(0.56, 0), at(0.62, 0.006)], [0.056, 0.05, 0.052], skin, 12);
  // Chin to crown: narrow jaw, full cheeks, the back of the skull behind the neck.
  s.tube(
    [at(0.592, 0.036), at(0.612, 0.028), at(0.645, 0.014), at(0.685, 0.006), at(0.73, 0), at(0.77, -0.004), at(0.796, -0.008), at(0.81, -0.01)],
    [[0.03, 0.026], [0.056, 0.058], [0.076, 0.084], [0.088, 0.098], [0.093, 0.105], [0.088, 0.1], [0.068, 0.078], [0.045, 0.05]], skin, 18, 0.4);
  const lip = skin.clone().lerp(new THREE.Color('#8a3b34'), 0.5);
  const shade = skin.clone().multiplyScalar(0.86);
  // Nose, lips, ears, eyes and brows.
  s.tube([[0, 0.722, 0.099], [0, 0.7, 0.112], [0, 0.682, 0.119]], [0.008, 0.0105, 0.014], skin, 8);
  for (const x of [-0.011, 0.011]) s.ball([x, 0.679, 0.108], 0.0085, shade, [1, 0.8, 1], 6);
  // A slight smile: the corners sit higher than the middle.
  const smile = (y: number, r: number) => s.tube([[-0.027, y + 0.0065, 0.0835], [-0.013, y + 0.001, 0.0935], [0, y, 0.0965], [0.013, y + 0.001, 0.0935], [0.027, y + 0.0065, 0.0835]], [r * 0.4, r, r, r, r * 0.4], lip, 6);
  smile(0.6515, 0.0036);
  smile(0.6455, 0.0046);
  for (const e of [-1, 1]) {
    s.ball([e * 0.092, 0.7, -0.008], 0.03, skin, [0.32, 1, 0.62], 8);
    s.ball([e * 0.097, 0.7, -0.004], 0.017, shade, [0.32, 1, 0.62], 6);
    s.ball([e * 0.036, 0.718, 0.0895], 0.0155, '#f1ece2', [1, 0.62, 0.62], 10);
    s.ball([e * 0.035, 0.718, 0.0985], 0.0078, '#2a1a12', [1, 1, 0.45], 8);
    s.tube([[e * 0.018, 0.744, 0.1], [e * 0.038, 0.7495, 0.0965], [e * 0.057, 0.742, 0.0845]], [0.004, 0.0052, 0.003], '#1c1410', 5);
    s.tube([[e * 0.021, 0.725, 0.0985], [e * 0.036, 0.7285, 0.0985], [e * 0.051, 0.7235, 0.0895]], [0.0022, 0.003, 0.0018], '#1c1410', 4);
  }
  if (!hair) return;
  s.ball([0, 0.752, -0.021], 0.105, hair, [0.96, 0.92, 1.02], 16);
  s.tube([at(0.63, -0.066), at(0.7, -0.074)], [[0.05, 0.026], [0.074, 0.044]], hair, 10);
  for (const e of [-1, 1]) s.pad([e * 0.088, 0.725, 0.026], [0.012, 0.055, 0.024], 0.005, hair);
}

/** A hand at the end of an arm: palm, four fingers a little curled, and a thumb. `way` is the
 * way the fingers point, `flat` the way the knuckles run (thumb first), `curl` 0 open to 1 a fist. */
function hand(s: Solid, at: V, way: V, flat: V, curl: number, skin: THREE.Color): void {
  const d = new THREE.Vector3(...way).normalize();
  const f = new THREE.Vector3(...flat);
  f.addScaledVector(d, -f.dot(d)).normalize();
  const n = new THREE.Vector3().crossVectors(d, f); // the palm side
  const p = (out: number, over: number, down: number): V =>
    new THREE.Vector3(...at).addScaledVector(d, out).addScaledVector(f, over).addScaledVector(n, down).toArray() as V;
  for (const o of [-0.016, 0.016]) s.tube([p(-0.012, o * 0.7, 0), p(0.03, o, 0), p(0.066, o, 0.002)], [0.019, 0.0195, 0.016], skin, 7);
  for (let i = 0; i < 4; i++) {
    const [o, l] = [0.027 - i * 0.018, [0.06, 0.068, 0.063, 0.05][i]];
    s.tube([p(0.066, o, 0.002), p(0.066 + l * (0.55 - 0.3 * curl), o, 0.006 + 0.028 * curl), p(0.066 + l * (1 - 1.05 * curl), o, 0.012 + 0.046 * curl)], [0.0098, 0.009, 0.0072], skin, 5);
  }
  s.tube([p(0.012, 0.028, 0.004), p(0.042, 0.046, 0.012), p(0.07, 0.042 - 0.02 * curl, 0.02 + 0.02 * curl)], [0.0125, 0.0108, 0.008], skin, 5);
}

/** Dark glasses, on the head of `head`. */
function shades(s: Solid): void {
  for (const x of [-0.036, 0.036]) s.ball([x, 0.717, 0.102], 0.024, '#15181c', [1, 0.8, 0.34], 10);
  s.tube([[-0.092, 0.722, 0.02], [-0.06, 0.724, 0.094], [0, 0.724, 0.111], [0.06, 0.724, 0.094], [0.092, 0.722, 0.02]], [0.003, 0.0035, 0.0035, 0.0035, 0.003], '#15181c', 5);
}

const [UPPER, FORE] = [0.26, 0.24];
/** An arm in two parts, hung from the shoulder on side `x`; returns what puts its wrist somewhere. */
function jointed(limb: (parent: THREE.Object3D, at: V, make: (s: Solid) => void) => THREE.Group, body: THREE.Object3D, x: number, cloth: THREE.Color, cuff: THREE.Color, skin: THREE.Color, bare = false): (wrist: THREE.Vector3) => void {
  const shoulder = new THREE.Vector3(x * 0.182, 0.405, 0);
  const upper = limb(body, shoulder.toArray(), (s) => {
    s.tube([[0, 0, 0], [0, -0.12, 0], [0, bare ? -0.165 : -UPPER, 0]], [0.062, 0.057, bare ? 0.056 : 0.052], cloth, 12);
    if (bare) s.tube([[0, -0.14, 0], [0, -UPPER, 0]], [0.042, 0.038], skin, 10);
  });
  const fore = limb(body, [0, 0, 0], (s) => {
    if (bare) {
      s.ball([0, 0, 0], 0.038, skin, [1, 1, 1], 10);
      s.tube([[0, 0, 0], [0, -0.1, 0], [0, -FORE, 0]], [0.038, 0.037, 0.025], skin, 10);
      return hand(s, [0, -FORE, 0], [0, -1, 0], [0, 0, 1], 0.6, skin);
    }
    s.ball([0, 0, 0], 0.052, cloth, [1, 1, 1], 10);
    s.tube([[0, 0, 0], [0, -0.1, 0], [0, -0.2, 0]], [0.052, 0.05, 0.047], cloth, 12);
    s.tube([[0, -0.185, 0], [0, -0.203, 0]], [0.0505, 0.0495], cuff, 12);
    s.tube([[0, -0.18, 0], [0, -FORE, 0]], [0.029, 0.025], skin, 8);
    hand(s, [0, -FORE, 0], [0, -1, 0], [0, 0, 1], 0.3, skin);
  });
  const down = new THREE.Vector3(0, -1, 0);
  const [d, out, elbow] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return (wrist) => {
    d.subVectors(wrist, shoulder);
    const l = Math.min(d.length(), UPPER + FORE - 0.004);
    d.normalize();
    const along = (UPPER ** 2 + l * l - FORE ** 2) / (2 * l);
    // The elbow hangs down and out.
    out.set(x * 0.7, -1, -0.3).addScaledVector(d, -out.dot(d)).normalize();
    elbow.copy(d).multiplyScalar(along).addScaledVector(out, Math.sqrt(Math.max(0, UPPER ** 2 - along ** 2)));
    fore.position.copy(shoulder).add(elbow);
    fore.quaternion.setFromUnitVectors(down, d.multiplyScalar(l).sub(elbow).normalize());
    upper.quaternion.setFromUnitVectors(down, elbow.normalize());
  };
}

/** The dance, eight beats to a move: where the hand on side `x` is, hips at the origin. */
const MOVES: ((beat: number, x: number) => V)[] = [
  // Fists rolling round each other before the chest.
  (b, x) => { const a = b * Math.PI + (x > 0 ? Math.PI : 0); return [x * 0.05, 0.27 + 0.085 * Math.sin(a), 0.3 + 0.085 * Math.cos(a)]; },
  // One arm swept out wide, the other hand to the chest, and change.
  (b, x) => { const k = 0.5 + 0.5 * x * Math.tanh(3 * Math.sin((b * Math.PI) / 2)); return [x * (0.05 + 0.55 * k), 0.29 + 0.15 * k, 0.25 - 0.08 * k]; },
  // From the lips and away over the water, each hand in turn.
  (b, x) => { const k = Math.sin((b * Math.PI) / 2) * x; return k > 0 ? [x * (0.04 + 0.12 * k), 0.56 - 0.12 * k, 0.19 + 0.29 * k] : [x * 0.27, 0.02, 0.12]; },
  // Both arms low, stroking the river from side to side.
  (b, x) => { const k = Math.sin((b * Math.PI) / 2); return [x * 0.17 + 0.22 * k, 0.12 + 0.05 * Math.cos(b * Math.PI), 0.34]; },
];
function handAt(beat: number, energy: number, x: number): THREE.Vector3 {
  const n = Math.floor(beat / 8);
  const move = (i: number) => new THREE.Vector3(...MOVES[((i % 4) + 4) % 4](beat, x));
  const into = THREE.MathUtils.smoothstep(beat - n * 8, 0, 1);
  return new THREE.Vector3(x * 0.25, -0.07, 0.05).lerp(move(n - 1).lerp(move(n), into), energy);
}

interface PersonOptions {
  sit?: boolean;
  seed?: number;
  /** Left off for a paddler, whose arms move with the paddle. */
  arms?: boolean;
  /** Has a second pair of arms, which bend, for `grip`. */
  climbs?: boolean;
}

export function buildPerson(look: Look, shirt: THREE.ColorRepresentation, opts: PersonOptions = {}): Person {
  const { sit = false, seed = 0, arms: armed = true } = opts;
  const skin = new THREE.Color(SKINS[seed % SKINS.length]);
  const hair = ['#17110d', '#201713', '#2b1d15'][seed % 3];
  const cloth = new THREE.Color(shirt);
  const child = look === 'dancer';
  const malay = look === 'man' || child; // baju melayu and sampin
  const dark = cloth.clone().multiplyScalar(0.72);
  const pale = cloth.clone().lerp(new THREE.Color('#fff3d8'), 0.55);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = sit ? 0.08 : HIP;
  root.add(body);
  // Sitting, the legs stay on the seat while the rest leans.
  const seat = sit ? new THREE.Group() : body;
  if (sit) {
    seat.position.y = body.position.y;
    root.add(seat);
  }

  const torso = new Solid();
  const skull = child ? new Solid() : torso; // a child's head is bigger for the body, and turns
  const up = (rings: [y: number, across: number, deep: number, z?: number][], color: THREE.ColorRepresentation, sides = 18) =>
    torso.tube(rings.map(([y, , , z = 0]): V => [0, y, z]), rings.map(([, a, b]): [number, number] => [a, b]), color, sides, 0.12);
  if (look === 'woman') {
    // Baju kurung: one loose fall from shoulder to knee, over a long kain.
    if (sit) up([[-0.06, 0.205, 0.16], [0.05, 0.2, 0.15], [0.17, 0.168, 0.125], [0.3, 0.17, 0.12], [0.38, 0.178, 0.108], [0.425, 0.165, 0.096], [0.46, 0.12, 0.082], [0.5, 0.06, 0.055]], cloth);
    else {
      up([[-0.72, 0.18, 0.145], [-0.5, 0.19, 0.145], [-0.25, 0.19, 0.14]], dark);
      up([[-0.36, 0.232, 0.175], [-0.335, 0.234, 0.177], [-0.1, 0.205, 0.155], [0.1, 0.172, 0.126], [0.3, 0.17, 0.12], [0.38, 0.178, 0.108], [0.425, 0.165, 0.096], [0.46, 0.12, 0.082], [0.5, 0.06, 0.055]], cloth);
      up([[-0.352, 0.236, 0.179], [-0.32, 0.2355, 0.1785]], pale); // a woven hem
    }
    head(torso, skin, null);
    // The tudung: close round the face, pinned under the chin, falling over shoulders and chest.
    torso.ball([0, 0.724, -0.024], 0.128, dark, [0.92, 1.08, 0.96], 20);
    torso.tube([[0, 0.605, -0.004], [0, 0.56, 0.004], [0, 0.49, 0.008], [0, 0.4, 0.014], [0, 0.31, 0.024]], [[0.088, 0.088], [0.086, 0.086], [0.15, 0.112], [0.192, 0.133], [0.15, 0.125]], dark, 18);
    torso.tube([[-0.06, 0.6, 0.083], [0.02, 0.545, 0.106], [0.12, 0.45, 0.112]], [0.016, 0.02, 0.012], cloth.clone().multiplyScalar(0.84), 7);
    torso.ball([0.028, 0.558, 0.118], 0.009, '#e6c34c', [1, 1, 0.7], 8);
  } else {
    const hem = malay ? -0.17 : -0.09;
    up([[hem, 0.172, 0.12], [0, 0.166, 0.116], [0.12, 0.162, 0.11], [0.27, 0.183, 0.12], [0.37, 0.194, 0.112], [0.425, 0.178, 0.1], [0.46, 0.125, 0.084], [0.488, 0.074, 0.066]], cloth);
    head(skull, skin, look === 'man' && !(seed % 3) ? '#4d4844' : hair);
    // The seat of the trousers.
    const seatOf = malay ? dark : look === 'tourist' ? '#c9b68a' : look === 'paddler' ? '#1e2126' : '#465474';
    up([[-0.09, 0.15, 0.115], [0.02, 0.16, 0.113]], seatOf, 14);
    if (malay) {
      // Sampin: folded songket round the hips, with its gold bands; stand collar and buttons.
      up([[sit ? -0.1 : -0.32, 0.2, 0.15], [sit ? -0.02 : -0.16, 0.194, 0.143], [0.03, 0.18, 0.13], [0.055, 0.175, 0.126]], '#5a2438');
      for (const y of sit ? [0.015] : [-0.3, -0.2, -0.02]) up([[y - 0.007, 0.2005 - (y + 0.3) * 0.055, 0.1505 - (y + 0.3) * 0.054], [y + 0.007, 0.1995 - (y + 0.3) * 0.055, 0.1495 - (y + 0.3) * 0.054]], '#c9a243');
      const w = child ? 1.25 : 1;
      up([[0.475, 0.082 * w, 0.074 * w], [0.49, 0.066 * w, 0.064 * w], [0.522, 0.062 * w, 0.062 * w]], dark, 18);
      torso.pad([0, 0.39, 0.108], [0.034, 0.17, 0.014], 0.005, dark, [-0.14, 0, 0]);
      for (const y of [0.33, 0.385, 0.44]) torso.ball([0, y, 0.123 - (y - 0.33) * 0.22], 0.0075, '#e6c34c', [1, 1, 0.6], 6);
      if (child) {
        // Tanjak: a songket headcloth folded up to a peak on one side; and the dark glasses.
        skull.tube([[0, 0.765, -0.006], [0, 0.785, -0.007], [0, 0.826, -0.01], [0, 0.838, -0.01]], [[0.101, 0.115], [0.103, 0.117], [0.097, 0.111], [0.08, 0.095]], '#1b1a20', 24, 0.15);
        skull.tube([[0, 0.768, -0.006], [0, 0.782, -0.007]], [[0.1035, 0.1175], [0.1045, 0.1185]], '#d3a740', 24, 0.15);
        skull.tube([[0.02, 0.8, 0.085], [0.045, 0.87, 0.06], [0.075, 0.94, 0.02]], [[0.075, 0.02], [0.05, 0.016], [0.006, 0.006]], '#1b1a20', 12);
        skull.tube([[-0.05, 0.8, 0.1], [0.01, 0.875, 0.078], [0.075, 0.945, 0.02]], [0.006, 0.006, 0.004], '#d3a740', 6);
        shades(skull);
      } else torso.tube([[0, 0.77, -0.006], [0, 0.785, -0.007], [0, 0.852, -0.012], [0, 0.862, -0.012]], [[0.1005, 0.114], [0.101, 0.115], [0.092, 0.108], [0.084, 0.1]], '#131317', 24, 0.15);
    } else if (look === 'tourist') {
      torso.lathe([0, 0.772, -0.008], [[0.235, -0.012], [0.225, -0.004], [0.116, 0.012], [0.112, 0.07], [0.092, 0.104], [0.01, 0.113]], '#e6d3a0', 24, true, [1, 1, 1.08]); // straw hat
      torso.lathe([0, 0.772, -0.008], [[0.01, 0.006], [0.23, -0.014]], '#c9b480', 24, true, [1, 1, 1.08]);
      torso.lathe([0, 0.784, -0.008], [[0.1165, 0], [0.115, 0.026]], '#a23a34', 24, true, [1, 1, 1.08]);
      shades(torso);
      torso.pad([0.01, 0.2, 0.148], [0.115, 0.078, 0.05], 0.012, '#202227'); // camera
      torso.rod([0.01, 0.198, 0.165], [0.01, 0.198, 0.205], 0.03, 0.028, '#101114', 14);
      torso.rod([0.01, 0.198, 0.203], [0.01, 0.198, 0.208], 0.021, 0.021, '#4a6a86', 12);
      for (const e of [-1, 1]) torso.tube([[0.01 + e * 0.055, 0.225, 0.14], [e * 0.088, 0.4, 0.114], [e * 0.066, 0.478, 0.03], [e * 0.03, 0.49, -0.06]], [0.006, 0.006, 0.006, 0.006], '#5b3a28', 5);
      torso.pad([0, 0.25, -0.175], [0.25, 0.34, 0.13], 0.045, seed % 2 ? '#2f6f8f' : '#6b7d3a'); // day pack
      torso.pad([0, 0.17, -0.243], [0.17, 0.14, 0.04], 0.018, seed % 2 ? '#27596f' : '#56652e');
      up([[0.472, 0.092, 0.081], [0.497, 0.07, 0.065]], pale, 18);
    } else {
      up([[0.472, 0.092, 0.081], [0.496, 0.07, 0.065]], look === 'boatman' ? '#c9c4b8' : dark, 14); // neckband
      if (look === 'boatman') {
        vest(torso, 0, '#e2662a');
        // A cap: crown, button, and a curved peak.
        torso.ball([0, 0.77, -0.008], 0.11, '#24436b', [0.94, 0.78, 1.02], 18);
        torso.ball([0, 0.856, -0.008], 0.009, '#1b3454', [1, 0.6, 1], 6);
        torso.tube([[0, 0.779, 0.074], [0, 0.777, 0.13], [0, 0.765, 0.17]], [[0.083, 0.008], [0.076, 0.007], [0.045, 0.006]], '#1b3454', 12);
      } else {
        // A racing vest with a sash of the team's colour, and a cloth tied round the head.
        torso.tube([[-0.12, 0.42, 0.086], [0, 0.26, 0.122], [0.13, 0.08, 0.09]], [[0.03, 0.006], [0.03, 0.006], [0.03, 0.006]], pale, 7);
        torso.tube([[0, 0.755, -0.004], [0, 0.785, -0.008]], [[0.0985, 0.112], [0.097, 0.11]], pale, 18);
        torso.pad([0.02, 0.755, -0.125], [0.03, 0.06, 0.012], 0.005, pale, [0.3, 0, 0.4]);
      }
    }
  }
  body.add(torso.mesh(CLOTH));
  const nod = new THREE.Group();
  if (child) {
    const m = skull.mesh(CLOTH);
    m.scale.set(1.3 / 0.86, 1.3, 1.3);
    m.position.y = -0.5 * 1.3;
    nod.position.y = 0.455;
    nod.add(m);
    body.add(nod);
    body.scale.x = 0.86; // narrow shoulders
    root.scale.setScalar(0.74); // about 1.3 m tall
  }

  const limb = (parent: THREE.Object3D, at: V, make: (s: Solid) => void): THREE.Group => {
    const g = new THREE.Group();
    const s = new Solid();
    make(s);
    g.add(s.mesh(CLOTH));
    g.position.set(...at);
    parent.add(g);
    return g;
  };
  // Trousers, or for a visitor shorts, sandals and bare shins.
  const bare = look === 'tourist' || look === 'paddler';
  const trousers = malay || look === 'woman' ? dark : new THREE.Color(look === 'tourist' ? '#c9b68a' : look === 'paddler' ? '#1e2126' : '#465474');
  const shoe = child ? skin : look === 'man' ? '#1d1a18' : look === 'woman' ? '#6b4a3a' : look === 'tourist' ? '#7a5a3c' : '#2b2420';
  const foot = (s: Solid, y: number, z: number) => {
    if (bare || look === 'boatman') { // sandals
      s.tube([[0, y + 0.028, z - 0.045], [0, y + 0.024, z + 0.05], [0, y + 0.014, z + 0.125]], [[0.031, 0.026], [0.037, 0.021], [0.03, 0.013]], skin, 8);
      s.tube([[-0.036, y + 0.02, z + 0.055], [0, y + 0.05, z + 0.05], [0.036, y + 0.02, z + 0.055]], [0.009, 0.009, 0.009], shoe, 5);
    } else s.tube([[0, y + 0.034, z - 0.045], [0, y + 0.03, z + 0.045], [0, y + 0.018, z + 0.13]], [[0.038, 0.036], [0.042, 0.03], [0.032, 0.017]], shoe, 10);
    s.pad([0, y, z + 0.04], [0.085, 0.018, 0.23], 0.008, look === 'man' ? '#0e0d0c' : '#3a2c24');
  };
  /** One leg to stand on, in two pieces. */
  const upright = (host: THREE.Object3D, x: number): { leg: THREE.Group; shin: THREE.Group } => {
    const leg = limb(host, [x * 0.086, 0, 0], (s) => {
      s.tube([[0, 0.01, 0], [0, -0.2, 0.004], [0, KNEE + (bare ? 0.03 : 0), 0.002]], [0.084, 0.074, bare ? 0.069 : 0.06], trousers, 12);
      if (bare) s.tube([[0, KNEE + 0.06, 0.002], [0, KNEE, 0.004]], [0.052, 0.049], skin, 10);
    });
    const shin = limb(leg, [0, KNEE, 0], (s) => {
      if (bare) s.tube([[0, 0.005, 0.004], [0, -0.12, -0.01], [0, -0.34, 0]], [0.049, 0.049, 0.03], skin, 10);
      else s.tube([[0, 0.005, 0.002], [0, -0.16, -0.004], [0, -0.355, 0]], [0.06, 0.056, 0.054], trousers, 12);
      foot(s, -0.421, 0.01);
    });
    return { leg, shin };
  };
  const shins: THREE.Group[] = [];
  /** The legs of one who sits, for when they stand on a board. Made when first asked for. */
  let standing: THREE.Group | null = null;
  const legs = [-1, 1].map((x) => {
    if (sit) return limb(seat, [x * 0.088, 0, 0], (s) => {
      // A bent leg in one skin; a long skirt lies over both.
      const knee: V = [0, 0.012, 0.37];
      if (look === 'woman') s.tube([[0, 0, 0], [0, 0.02, 0.2], [0, 0.012, 0.36], [0, -0.06, 0.41], [0, -0.24, 0.42]], [0.098, 0.096, 0.09, 0.088, 0.084], cloth, 12);
      else if (bare) {
        s.tube([[0, 0, 0], [0, 0.015, 0.18], [0, 0.015, 0.33]], [0.086, 0.079, 0.071], trousers, 12);
        s.tube([[0, 0.013, 0.3], knee, [0, -0.045, 0.405], [0, -0.14, 0.41], [0, -0.27, 0.42]], [0.057, 0.056, 0.053, 0.05, 0.034], skin, 10);
      } else s.tube([[0, 0, 0], [0, 0.015, 0.18], knee, [0, -0.045, 0.408], [0, -0.15, 0.412], [0, -0.285, 0.42]], [0.086, 0.077, 0.067, 0.063, 0.058, 0.054], trousers, 12);
      foot(s, -0.325, 0.44);
    });
    const { leg, shin } = upright(body, x);
    shins.push(shin);
    return leg;
  });
  const loose = look === 'woman' || look === 'man';
  const arms = !armed || child ? [] : [-1, 1].map((x) =>
    limb(body, [x * 0.182, 0.405, 0], (s) => {
      const tiller = look === 'boatman' && sit && x > 0;
      const wrist: V = sit ? [x * -0.045, -0.335, 0.235] : [x * 0.052, -0.475, 0.045];
      const elbow: V = sit ? [x * 0.035, -0.255, 0.02] : [x * 0.045, -0.255, -0.012];
      const mid = (k: number): V => [elbow[0] + (wrist[0] - elbow[0]) * k, elbow[1] + (wrist[1] - elbow[1]) * k, elbow[2] + (wrist[2] - elbow[2]) * k];
      const upper: V = [x * 0.022, -0.12, 0.002];
      if (loose) {
        s.tube([[0, 0, 0], upper, elbow, mid(0.5), mid(0.94)], [0.062, 0.058, 0.055, 0.054, 0.05], cloth, 12);
        s.tube([mid(0.89), mid(0.95)], [0.0535, 0.0525], look === 'woman' ? pale : dark, 12);
      } else {
        s.tube([[0, 0.002, 0], upper, [x * 0.034, -0.165, 0.002]], look === 'paddler' ? [0.058, 0.052, 0.049] : [0.062, 0.058, 0.057], cloth, 12);
        s.tube([[x * 0.03, -0.14, 0.002], elbow, mid(0.35), wrist], [0.042, 0.037, 0.038, 0.025], skin, 10);
        if (look === 'boatman' && x < 0) s.tube([mid(0.82), mid(0.92)], [0.0295, 0.0285], '#1a1c20', 10); // a watch
      }
      const way: V = [wrist[0] - elbow[0], wrist[1] - elbow[1] - (sit && !tiller ? 0.06 : 0), wrist[2] - elbow[2]];
      hand(s, wrist, way, sit ? [-x, 0, 0] : [0, 0, 1], tiller ? 0.95 : sit ? 0.18 : 0.35, skin);
    }),
  );
  if (look === 'boatman' && sit && armed) {
    arms[1].rotation.x = 0.95; // one hand back on the tiller
    arms[1].rotation.z = -0.25;
  }
  let rest = arms.map((a) => a.rotation.clone());
  const seated = rest;
  /** How far the trunk leans of itself. */
  let lean = 0;
  const reach = child ? [-1, 1].map((x) => jointed(limb, body, x, cloth, new THREE.Color('#d3a740'), skin)) : [];
  const grips = new THREE.Group();
  body.add(grips);
  grips.visible = false;
  const holds = opts.climbs ? [-1, 1].map((x) => jointed(limb, grips, x, cloth, cloth, skin, true)) : [];
  root.traverse((o) => { o.castShadow = false; });

  return {
    root,
    stride(metres, run = 0) {
      if (sit) return;
      const k = ((metres ?? 0) / 0.72) * Math.PI;
      const reach = metres === null ? 0 : (look === 'woman' ? 0.3 : 0.5) * (1 + 0.6 * run);
      const swing = Math.sin(k) * reach;
      legs[0].rotation.set(swing, 0, 0);
      legs[1].rotation.set(-swing, 0, 0);
      // The leg coming forward bends to clear the ground.
      shins[0].rotation.set(metres === null ? 0 : 0.1 + Math.max(0, -Math.cos(k)) * reach * 1.9, 0, 0);
      shins[1].rotation.set(metres === null ? 0 : 0.1 + Math.max(0, Math.cos(k)) * reach * 1.9, 0, 0);
      if (armed) {
        arms[0].rotation.set(-swing * 0.8, 0, 0);
        arms[1].rotation.set(swing * 0.8, 0, 0);
      }
      body.rotation.set(metres === null ? 0 : 0.2 * run, -swing * 0.12, 0);
      body.position.y = HIP + (metres === null ? 0 : Math.abs(Math.cos(k)) * (0.03 + 0.04 * run) - 0.015);
    },
    mount(how) {
      const [on, board] = [how === 'saddle', how === 'board'];
      lean = on ? 0.24 : board ? 0.12 : 0;
      body.rotation.x = lean;
      legs.forEach((l, i) => l.rotation.set(on ? 0.42 : 0, on ? (i ? 0.42 : -0.42) : 0, 0));
      if (board && !standing) {
        standing = new THREE.Group();
        standing.position.y = body.position.y;
        // One foot ahead of the other, turned out, knees giving.
        for (const x of [-1, 1]) {
          const { leg, shin } = upright(standing, x);
          leg.rotation.set(x < 0 ? -0.72 : 0.12, 0, x * 0.1);
          shin.rotation.x = x < 0 ? 0.5 : 0.52;
        }
        standing.traverse((o) => { o.castShadow = false; });
        root.add(standing);
      }
      if (standing) standing.visible = board;
      seat.visible = !board || !sit;
      rest = on ? arms.map((_, i) => new THREE.Euler(i ? -0.95 : -0.72, 0, (i ? 1 : -1) * 0.42)) : board ? arms.map((_, i) => new THREE.Euler(i ? 0.25 : -0.1, 0, (i ? 1 : -1) * 0.75)) : seated;
      arms.forEach((a, i) => a.rotation.copy(rest[i]));
    },
    wave(t) {
      arms.forEach((a, i) => { a.rotation.set(-2.7 + 0.45 * Math.sin(t * 7 + i * 2), 0, 0); });
    },
    trunk: body,
    sway({ trunk: [x, z], arms: [ax, az] }) {
      if (!sit) {
        body.rotation.x += x * 0.6;
        body.rotation.z += z * 0.6;
        return;
      }
      body.rotation.set(x + lean, 0, z);
      const out = Math.hypot(ax, az) * 0.6; // thrown wide to keep the balance
      arms.forEach((a, i) => { a.rotation.set(rest[i].x - x * 0.5 - ax * 0.5 - out, 0, rest[i].z + az * 0.5 + (i ? 1 : -1) * out); });
    },
    teeter(k, t) {
      arms.forEach((a, i) => {
        a.rotation.x += 0.5 * k * Math.sin(t * 11 + i * 2.6);
        a.rotation.z = (i ? 1 : -1) * k * (1.25 + 0.35 * Math.sin(t * 9 + i));
      });
    },
    carry() {
      arms.forEach((a, i) => a.rotation.set(-1.15, 0, (i ? -1 : 1) * 0.12));
    },
    limp({ across, up, arms: a, thighs, shins: s }, k, yaw) {
      const y = new THREE.Vector3(...up);
      const z = new THREE.Vector3(...across).cross(y).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
      const straight = new THREE.Quaternion();
      const hang = (g: THREE.Object3D | undefined, way: V, from: THREE.Quaternion) => {
        const turn = new THREE.Quaternion().setFromUnitVectors(DOWN, new THREE.Vector3(...way).applyQuaternion(from.clone().invert()));
        g?.quaternion.copy(straight).slerp(turn, k);
        return from.clone().multiply(turn);
      };
      for (const i of [0, 1]) {
        hang(arms[i], a[i], q);
        hang(shins[i], s[i], hang(legs[i], thighs[i], q));
      }
      body.position.set(0, HIP, 0);
      body.quaternion.copy(straight).slerp(q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw)), k);
    },
    hold(lean, pull) {
      body.rotation.set(-0.1 * pull, -0.35 * lean, 0);
      arms.forEach((a, i) => { a.rotation.set(-0.98 - 0.25 * pull - (i ? 0 : 0.22), 0, (i ? -1 : 1) * 0.34); });
    },
    grip(wrists) {
      grips.visible = !!wrists;
      for (const a of arms) a.visible = !wrists;
      if (wrists) holds.forEach((to, i) => to(wrists[i]));
    },
    dance(beat, energy) {
      if (!child) return;
      const sway = Math.sin((beat * Math.PI) / 2) * energy;
      reach.forEach((to, i) => to(handAt(beat, energy, i ? 1 : -1)));
      // The knees give on every beat and the feet stay where they are.
      const bend = (0.2 + 0.16 * Math.abs(Math.sin((beat * Math.PI) / 2))) * energy;
      for (const l of legs) l.rotation.x = -bend;
      for (const l of shins) l.rotation.x = bend;
      body.position.set(0, HIP + KNEE * (1 - Math.cos(bend)), KNEE * Math.sin(bend));
      body.rotation.set(0, 0.16 * sway, 0.045 * sway);
      nod.rotation.set(0.07 * Math.sin(beat * Math.PI) * energy, 0.22 * sway, -0.08 * sway);
    },
  };
}
