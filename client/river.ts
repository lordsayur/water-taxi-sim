import * as THREE from 'three';
import { GRID, LANE, type Course } from '../shared/race';
import { RAMP, RAMPS, deckAt, type Ramp } from '../shared/ramps';
import { PONTOON, SERVICES, type Service } from '../shared/harbour';
import type { Vessel } from '../shared/traffic';
import { SHIP, TAXI_NAMES } from '../shared/traffic';
import { WIND, shipLie, type Lie } from '../shared/waves';
import { DECK_Y } from '../shared/prefabs';
import { WORLD_CENTER } from '../shared/islands';
import { HULLS } from '../shared/rig';
import { aboard, helmOf, LAMP, LIVERIES, SEATS, beam, boatGeometry, buildBoat, facing, fitOf, lettering, signwriting, waterMask, type Boat, type BoatPaint, type Fit } from './boatModel';
import { BOMBA, POLICE, assistance, bomba, onDuty, type Beacon } from './patrol';
import { Cloth } from './cloth';
import { buildPerson } from './people';
import { PAINT, Solid, baked, place, type V } from './solid';
import { lightAtNight } from './weather';

// What shares the river with the player: the other boats, the cruise ship, the hoops to steer
// through, and the pontoons where a boat is fuelled, mended and fitted out.

export type CraftKind = 'taxi' | 'fisher' | 'police' | 'bomba' | 'launch' | 'racer' | 'regatta' | 'jetski';
export interface Craft {
  root: THREE.Group;
  /** Works her blue or orange lamps, if she has any. */
  beacon: Beacon | null;
  /** The fire boat's water guns (playHoses). */
  guns?: THREE.Group[];
  /** All of her but what is fitted on, to blacken. */
  hull?: THREE.Mesh;
  /** Paddles, for a rowed boat (see Boat.stroke). */
  stroke?: Boat['stroke'];
}

const WHITE: Partial<BoatPaint> = { strake: '#f2f4f5', stripe: '#f2f4f5', inside: '#cfd6da', seat: '#9aa5ad' };
const LOOKS: Record<CraftKind, { fit: Partial<Fit>; paint?: Partial<BoatPaint> }> = {
  taxi: { fit: { canopy: 'awning' } },
  fisher: { fit: { engine: 'longtail' } },
  police: { fit: fitOf(POLICE.boat, POLICE.engine, POLICE.roof), paint: POLICE.style.paint },
  bomba: { fit: fitOf(BOMBA.boat, BOMBA.engine, BOMBA.roof), paint: BOMBA.style.paint },
  // ponytail: drawn on the speedboat's hull but sails as a plank boat, 6 % longer; give Tow.v that shape if it ever shows.
  launch: { fit: fitOf('speed', 'outboard150', 'none'), paint: { strake: '#f2600c', stripe: '#f4f6f8', band: '#23272c', inside: '#cfd6da', seat: '#4a5563', wood: '#dfe4e8', cowl: '#1b1e23' } },
  racer: { fit: { engine: 'outboard90', extras: 'none' } },
  regatta: { fit: fitOf('regatta', 'outboard60', 'none'), paint: { ...HULLS.regatta.paint, strake: '#b3261e', band: '#f0c22e' } },
  jetski: { fit: fitOf('jetski', 'outboard60', 'none') },
};
const SKI_PAINTS: Partial<BoatPaint>[] = [{ strake: '#e23b2a', band: '#15171b', stripe: '#ffd23f' }, { strake: '#ffd23f', band: '#1c3f94', stripe: '#ffffff' }, { strake: '#35b36a', band: '#0f3f2a', stripe: '#f4f5f6' }];

/** A crewed boat, all but its lamp in one mesh. */
export function buildCraft(kind: CraftKind, i: number): Craft {
  const { fit, paint } = LOOKS[kind];
  if (kind === 'regatta') { // her crew moves, so she is not one mesh
    const { root, stroke } = buildBoat({ ...fit, paint, name: '' });
    const mask = waterMask();
    mask.scale.set(HULLS.regatta.shape.beam, 1, HULLS.regatta.shape.length);
    root.add(mask);
    return { root, beacon: null, stroke };
  }
  if (kind === 'jetski') {
    const root = new THREE.Group();
    const [ski, rider] = [new THREE.Mesh(boatGeometry({ ...HULLS.jetski.paint, ...SKI_PAINTS[i % 3] }, fit), PAINT), buildPerson('boatman', ['#e8e4da', '#3b6ea5', '#b5483a'][i % 3], { sit: true, seed: i })];
    rider.root.position.set(...helmOf('jetski'));
    rider.mount(true);
    root.add(ski, rider.root);
    return { root, beacon: null };
  }
  const whole = new THREE.Group();
  whole.add(new THREE.Mesh(boatGeometry(paint ?? LIVERIES[(i + 1) % LIVERIES.length], fit), PAINT));
  const helm = buildPerson('boatman', ['#e8e4da', '#3b6ea5', '#b5483a'][i % 3], { sit: true, seed: i }).root;
  helm.position.set(...helmOf(fit.hull ?? 'plank'));
  whole.add(helm);
  if (kind === 'fisher') {
    const man = buildPerson('tourist', ['#5d7f58', '#a56a3a', '#4c6a8a'][i % 3], { sit: true, seed: i }).root;
    man.position.set(...SEATS[1]);
    man.rotation.y = facing(SEATS[1]);
    const s = new Solid();
    const tip: V = [3.5, 2.1, 3];
    s.rod([-0.2, 0.42, 0.5], tip, 0.022, 0.008, '#3a2a1a', 5);
    s.rod(tip, [3.9, -0.4, 3.3], 0.006, 0.006, '#e8e8e8', 3);
    s.ball([3.88, 0.03, 3.28], 0.07, '#e23b2a', [1, 1, 1], 6);
    s.box([0, 0.3, -2.1], [0.5, 0.35, 0.4], '#e9eef2'); // ice box, on the platform
    whole.add(man, s.mesh());
  }
  const root = new THREE.Group();
  const hull = new THREE.Mesh(baked(whole), PAINT);
  hull.receiveShadow = true;
  whole.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  const mask = waterMask();
  const { beam: wide, length } = HULLS[fit.hull ?? 'plank'].shape;
  mask.scale.set(wide, 1, length);
  root.add(hull, mask, beam(aboard(LAMP, fit.hull ?? 'plank'), 1.5, 9, 0.075));
  if (kind === 'taxi') { // his name down her sides, in the river's own lettering
    const sides = signwriting(TAXI_NAMES[i], '#f4f1e6');
    sides.scale.set(wide, 1, length);
    root.add(sides);
  }
  if (kind === 'bomba') return { root, hull, ...bomba(root) };
  return { root, hull, beacon: kind === 'police' ? onDuty(root) : kind === 'launch' ? assistance(root) : null };
}

const up = new THREE.Vector3(0, 1, 0);
const [tilt, spin] = [new THREE.Quaternion(), new THREE.Quaternion()];
/** Sit a boat on the water at its place on the river. */
export function float(root: THREE.Object3D, v: Pick<Vessel, 'body' | 'yaw'>, s: { height: number; nx: number; ny: number; nz: number }, lift = 0): void {
  v.body.pos[1] = s.height * 0.85;
  root.position.set(v.body.pos[0], v.body.pos[1] + lift, v.body.pos[2]);
  root.quaternion.copy(tilt.setFromUnitVectors(up, new THREE.Vector3(s.nx * 0.7, s.ny, s.nz * 0.7).normalize())).multiply(spin.setFromAxisAngle(up, v.yaw));
}

/** Lay a big ship on the water at (x, z): she heaves, pitches, rolls and heels to the wind. */
export function lay(root: THREE.Object3D, x: number, z: number, yaw: number, size: { length: number; beam: number }, t: number): Lie {
  const lie = shipLie(x, z, yaw, size, t);
  root.position.set(x, lie.heave, z);
  root.rotation.set(lie.pitch, yaw, lie.roll, 'YXZ');
  return lie;
}

/** A little river cruise ship with two decks: a glazed saloon below; above it a wheelhouse and an
 * open sun deck with tables under a teak-edged awning. */
export function buildShip(name: string): { root: THREE.Group; stream: (v: Vessel) => void } {
  const { length: L, beam: B } = SHIP;
  const [s, glass] = [new Solid(), new Solid()];
  const [WHITE, NAVY, GOLD, TEAK, STEEL] = ['#f7f7f3', '#1c3354', '#d3a740', '#b07f4e', '#d5dbdf'];
  const deckY = 1.75; // the main deck
  const upY = 4.35; // the upper deck

  // The hull: full to amidships, then a fine bow that flares outward and rakes forward.
  const n = 40;
  const keel = -1.8; // deep enough that no pitch lifts it out
  const top = (t: number) => deckY + 0.35 + 1.35 * Math.max(0, (t - 0.5) / 0.5) ** 2;
  const at = (t: number, y: number): V => {
    const h = THREE.MathUtils.clamp((y + 0.8) / (top(t) + 0.8), 0, 1);
    const fore = Math.max(0, (t - 0.55) / 0.45);
    const plan = (t < 0.15 ? 0.93 + 0.07 * (t / 0.15) : 1) * (1 - fore ** (1.7 + 1.1 * h));
    return [Math.max(0.03, (B / 2) * plan * (0.86 + 0.14 * Math.sqrt(h))), y, -L / 2 + L * t * 0.95 + fore ** 3 * h * L * 0.05];
  };
  const flip = ([x, y, z]: V): V => [-x, y, z];
  // Bands of paint, the upper ones following the sheer.
  const lines = (t: number) => [keel, 0.2, 0.36, top(t) - 0.95, top(t) - 0.85, top(t)];
  ['#7c2b28', WHITE, NAVY, GOLD, WHITE].forEach((color, k) => {
    const skin = (i: number, j: number): V => { const y = lines(i / n); return at(i / n, y[k] + (y[k + 1] - y[k]) * (j / 3)); };
    s.sheet(n, 3, skin, color).sheet(n, 3, (i, j) => flip(skin(i, j)), color);
  });
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    const [c, d] = [at(a, top(a)), at(b, top(b))];
    for (const f of [(v: V) => v, flip]) s.bar(f(c), f(d), 0.16, 0.09, TEAK);
    const [e, g] = [at(a, top(a) - 0.35), at(b, top(b) - 0.35)];
    s.quad(e, g, flip(g), flip(e), TEAK, true);
  }
  const stern = [keel, top(0)].map((y) => at(0, y));
  s.quad(stern[0], stern[1], flip(stern[1]), flip(stern[0]), NAVY, true);
  s.box([0, 0.45, -L / 2 - 0.7], [B * 0.8, 0.16, 1.5], TEAK); // the boarding platform

  /** A cabin with raked ends and a row of big windows. */
  const cabin = (z0: number, z1: number, w: number, y0: number, y1: number, rake: number, pane: number) => {
    const x = w / 2;
    const [p, q, r, u]: V[] = [[x, y0, z0], [x, y0, z1 + rake], [x, y1, z1], [x, y1, z0]];
    s.quad(p, q, r, u, WHITE, true).quad(flip(p), flip(q), flip(r), flip(u), WHITE, true);
    s.quad(q, r, flip(r), flip(q), WHITE, true).quad(p, u, flip(u), flip(p), WHITE, true);
    const [lo, hi] = [y0 + (y1 - y0) * 0.36, y0 + (y1 - y0) * 0.86];
    const count = Math.round((z1 - z0 - 0.8) / pane);
    const step = (z1 - z0 - 0.8) / count;
    for (let i = 0; i < count; i++) for (const e of [-1, 1]) {
      glass.box([e * x, (lo + hi) / 2, z0 + 0.4 + step * (i + 0.5)], [0.07, hi - lo, step - 0.22], '#3a5264');
    }
    const lean = (y: number) => z1 + rake * (1 - (y - y0) / (y1 - y0)) + 0.04;
    for (const k of [-1, 0, 1]) {
      const [l, m] = [((k - 0.45) * (w - 0.5)) / 3, ((k + 0.45) * (w - 0.5)) / 3];
      glass.quad([l, lo, lean(lo)], [m, lo, lean(lo)], [m, hi, lean(hi)], [l, hi, lean(hi)], '#3a5264', true);
    }
    glass.box([0, y0 + (y1 - y0) * 0.45, z0], [0.95, (y1 - y0) * 0.82, 0.07], '#3a5264'); // the door aft
  };
  /** A rail with posts along the points. */
  const rail = (path: V[], h = 0.95) => {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const up = ([x, y, z]: V, k: number): V => [x, y + k, z];
      for (const k of [0.35, 0.65]) s.bar(up(a, h * k), up(b, h * k), 0.025, 0.025, STEEL);
      s.bar(up(a, h), up(b, h), 0.08, 0.05, TEAK);
      const posts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.4));
      for (let j = 0; j <= posts; j++) {
        const m = a.map((v, c) => v + ((b[c] - v) * j) / posts) as V;
        s.bar(m, up(m, h), 0.045, 0.045, STEEL);
      }
    }
  };

  // Below: the saloon, with a walk round it.
  cabin(-10.5, 6.2, B - 1.7, deckY, upY, 1.5, 1.85);
  // Above: a deck with a rounded front, the wheelhouse, and the awning aft.
  const w = B / 2 - 0.15;
  const edge: V[] = [[w, upY, -13.4], [w, upY, 5.6], [w * 0.82, upY, 7], [w * 0.45, upY, 7.8]];
  const round = [...edge, ...edge.map(flip).reverse()];
  const plate = new THREE.Shape(round.map(([x, , z]) => new THREE.Vector2(x, -z)));
  for (const [y, h, color] of [[upY, 0.2, WHITE], [upY + 0.2, 0.03, '#c39a68']] as const) {
    s.add(new THREE.ExtrudeGeometry(plate, { depth: h, bevelEnabled: false }), color, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y, 0));
  }
  for (let i = 1; i < round.length; i++) s.bar(round[i - 1], round[i], 0.1, 0.14, NAVY);
  const floor = upY + 0.23;
  rail([...round, round[0]].map(([x, , z]): V => [x * 0.97, floor, z]));
  for (const e of [-1, 1]) for (const z of [-13, -10.6]) s.rod([e * (w - 0.1), deckY, z], [e * (w - 0.1), upY, z], 0.07, 0.07, WHITE);
  cabin(0.6, 4.6, B - 2.9, floor, floor + 2.15, 0.9, 1.3);
  const roof = floor + 2.15;
  s.box([0, roof + 0.07, 2.7], [B - 2.3, 0.14, 5.1], WHITE);
  s.box([0, roof + 0.07, 5.28], [B - 2.3, 0.1, 0.08], NAVY);
  s.box([0, roof + 0.02, -6.2], [B - 0.7, 0.1, 12.8], WHITE);
  for (const e of [-1, 1]) s.box([e * (B / 2 - 0.35), roof, -6.2], [0.08, 0.2, 12.8], TEAK);
  s.box([0, roof, -12.6], [B - 0.7, 0.2, 0.08], TEAK);
  for (let z = -12.3; z < 0.3; z += 3.05) for (const e of [-1, 1]) s.rod([e * (w - 0.35), floor, z], [e * (w - 0.35), roof, z], 0.055, 0.055, WHITE);
  for (const e of [-1, 1]) s.box([e * (B / 2 - 0.36), roof + 0.34, -6], [0.08, 0.62, 5.4], WHITE);
  // Lanterns along the awning; they glow at night with the windows.
  for (let z = -11.8; z < 0; z += 1.5) for (const e of [-1, 1]) glass.ball([e * (B / 2 - 0.55), roof - 0.16, z], 0.09, '#ffe2a8', [1, 1, 1], 6);
  // Tables, chairs, and guests at some of them.
  const shirts = ['#d8574a', '#3f7fb5', '#e8c04a', '#5f9a6b', '#f0ede4', '#a4668f'];
  let seat = 0;
  for (let z = -11; z < -0.5; z += 2.6) for (const e of [-1, 1]) {
    s.rod([e * 1.7, floor, z], [e * 1.7, floor + 0.72, z], 0.05, 0.05, STEEL, 6);
    s.add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 14), TEAK, new THREE.Matrix4().makeTranslation(e * 1.7, floor + 0.74, z));
    for (const k of [-1, 1]) {
      const c = z + k * 0.8;
      s.box([e * 1.7, floor + 0.42, c], [0.46, 0.07, 0.46], NAVY);
      s.box([e * 1.7, floor + 0.68, c + k * 0.22], [0.46, 0.5, 0.06], NAVY);
      for (const f of [-0.18, 0.18]) s.bar([e * 1.7 + f, floor, c], [e * 1.7 + f, floor + 0.4, c], 0.04, 0.3, STEEL);
      if (seat++ % 3 === 2) continue;
      const guest = buildPerson((['tourist', 'man', 'woman'] as const)[seat % 3], shirts[seat % shirts.length], { sit: true, seed: seat }).root;
      s.take(baked(guest).applyMatrix4(place([e * 1.7, floor + 0.45, c], [0, k < 0 ? 0 : Math.PI, 0])));
    }
  }
  // On the roof: mast, radar, horn. On the bow: windlass, jackstaff. Astern: the ensign staff.
  s.rod([0, roof, 1.6], [0, roof + 2.6, 1.1], 0.09, 0.05, WHITE);
  s.bar([-0.8, roof + 1.7, 1.28], [0.8, roof + 1.7, 1.28], 0.06, 0.06, WHITE);
  s.box([0, roof + 0.95, 1.75], [1.3, 0.12, 0.16], '#e9ecee');
  s.ball([1.3, roof + 0.4, 1.4], 0.36, WHITE, [1, 0.9, 1], 10);
  s.box([0, deckY + 0.55, 11], [0.9, 0.45, 0.6], STEEL);
  s.rod([0, 2.6, 14.4], [0, 4.4, 14.7], 0.035, 0.02, STEEL, 5);
  s.rod([0, floor, -13.3], [0, floor + 2, -13.9], 0.035, 0.02, TEAK, 5);
  // Bow rails, following the sheer.
  for (const f of [(v: V) => v, flip]) {
    rail([0.76, 0.82, 0.88, 0.94, 0.985].map((t) => f(at(t, top(t)))), 0.6);
    for (const z of [-9, -3.5, 2]) s.add(new THREE.TorusGeometry(0.3, 0.085, 6, 14), '#ee7b22', new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(...f([w * 0.97 + 0.06, floor + 0.5, z])));
  }
  for (let t = 0.12; t < 0.66; t += 0.055) for (const e of [-1, 1]) {
    const [x, y, z] = at(t, 0.8);
    glass.add(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), '#cfd8dc', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(e * x, y, z));
  }
  // The funnel in her colours, sun panels on the awning, life rafts by the wheelhouse.
  const flue = (y0: number, y1: number, r: number, color: string) => s.tube([[0, roof + y0, -0.9 - y0 * 0.22], [0, roof + y1, -0.9 - y1 * 0.22]], [[r, r * 1.5], [r, r * 1.5]], color, 20, 0);
  flue(0.1, 1.7, 0.58, NAVY), flue(0.95, 1.3, 0.6, GOLD);
  s.add(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 20), '#2a3036', new THREE.Matrix4().makeScale(1, 1, 1.5).setPosition(0, roof + 1.69, -1.27));
  for (const x of [-0.35, 0.35]) s.rod([x * 0.6, roof + 1.6, -1.25], [x * 0.6, roof + 2, -1.35], 0.13, 0.13, '#3a4046', 10);
  for (let z = -11.3; z < -3; z += 1.75) for (const x of [-1.15, 1.15]) {
    s.box([x, roof + 0.13, z], [2.1, 0.06, 1.62], STEEL);
    s.box([x, roof + 0.165, z], [2, 0.03, 1.52], '#14263f');
    for (const k of [-0.5, 0, 0.5]) s.box([x + k, roof + 0.182, z], [0.025, 0.01, 1.52], '#6f8296');
  }
  for (const e of [-1, 1]) {
    s.tube([[e * 1.75, roof + 0.42, 2.9], [e * 1.75, roof + 0.42, 4]], [0.27, 0.27], WHITE, 12);
    for (const z of [3.1, 3.8]) s.rod([e * 1.75, roof + 0.42, z], [e * 1.75, roof + 0.42, z + 0.07], 0.285, 0.285, '#e0632a', 12);
    // A scalloped valance round the awning.
    for (let z = -12.5; z < 0; z += 0.4) s.quad([e * (B / 2 - 0.33), roof - 0.08, z], [e * (B / 2 - 0.33), roof - 0.08, z + 0.4], [e * (B / 2 - 0.33), roof - 0.26, z + 0.3], [e * (B / 2 - 0.33), roof - 0.26, z + 0.1], Math.round((z + 12.5) / 0.4) % 2 ? WHITE : NAVY, true);
    // Trim over the saloon's windows, and fenders ready along her side.
    s.box([e * ((B - 1.7) / 2 + 0.03), upY - 0.17, -2.3], [0.05, 0.1, 16.2], GOLD);
    for (const t of [0.14, 0.3, 0.46]) {
      const [x, y, z] = at(t, 0.95);
      s.tube([[e * (x + 0.2), y - 0.35, z], [e * (x + 0.2), y + 0.35, z]], [0.16, 0.16], '#e9ecee', 9);
      s.rod([e * (x + 0.2), y + 0.4, z], [e * (at(t, top(t))[0] + 0.05), top(t), z], 0.02, 0.02, STEEL, 4);
    }
    // Her anchor, hove up tight under the flare.
    const [ax, ay, az] = at(0.9, 2.05);
    s.rod([e * (ax + 0.05), ay + 0.45, az], [e * (ax - 0.02), ay - 0.4, az], 0.07, 0.07, '#4a5158', 7);
    s.bar([e * (ax + 0.02), ay - 0.35, az - 0.36], [e * (ax + 0.02), ay - 0.35, az + 0.36], 0.12, 0.16, '#4a5158');
  }
  // Sunbathers' loungers on the foredeck, and a few guests at the rail above it.
  for (const [x, z] of [[-1.7, 8.7], [-0.6, 8.9], [0.6, 8.9], [1.7, 8.7]]) {
    const y = top((z + L / 2) / (L * 0.95)) - 0.35;
    s.box([x, y + 0.3, z + 0.2], [0.62, 0.09, 1.2], '#e8dfc8').box([x, y + 0.5, z - 0.6], [0.62, 0.08, 0.75], '#e8dfc8', [0.65, 0, 0]);
    s.box([x, y + 0.13, z], [0.5, 0.26, 1.3], TEAK);
  }
  [[-1.5, 6.3], [-0.6, 6.7], [1.1, 6.6]].forEach(([x, z], i) => s.take(baked(buildPerson((['woman', 'man', 'tourist'] as const)[i], shirts[i + 1], { seed: i + 4 }).root).applyMatrix4(place([x, floor, z], [0, x * 0.3, 0]))));
  // Navigation lights: red to port, green to starboard, white at the masthead and astern.
  const nav = new Solid();
  for (const [e, color] of [[1, '#ff3b2e'], [-1, '#2fe07a']] as const) nav.box([e * ((B - 2.9) / 2 + 0.1), floor + 1.95, 4.3], [0.14, 0.2, 0.3], color);
  nav.ball([0, roof + 2.62, 1.1], 0.09, '#fff6da', [1, 1, 1], 8).ball([0, floor + 0.9, -13.62], 0.07, '#fff6da', [1, 1, 1], 8);
  // Dressed overall: little flags from the bow over the mast to the stern, and her house flag on the staff.
  const [bunting, ensign] = [new Cloth(), new Cloth()];
  const line: V[] = [[0, 4.4, 14.7], [0, roof + 2.5, 1.1], [0, floor + 2, -13.9]];
  for (let k = 0; k < 2; k++) {
    const count = k ? 17 : 15;
    const on = (u: number): V => { const [a, b] = [line[k], line[k + 1]]; return [0, a[1] + (b[1] - a[1]) * u - 1.1 * Math.sin(Math.PI * u) * (k ? 0.35 : 0.8), a[2] + (b[2] - a[2]) * u]; };
    for (let i = 0; i < 12; i++) s.rod(on(i / 12), on((i + 1) / 12), 0.014, 0.014, STEEL, 3);
    for (let i = 1; i < count; i++) {
      const [p, q] = [on((i - 0.33) / count), on((i + 0.33) / count)];
      bunting.sheet(2, 3, (a, b) => {
        const f = b / 3;
        const u = 0.5 + (a / 2 - 0.5) * (1 - f * 0.94);
        return { at: [0, p[1] + (q[1] - p[1]) * u - f * 0.62, p[2] + (q[2] - p[2]) * u], sway: [f, 0, 0], phase: f * 1.4 + i * 1.7 };
      }, () => ['#d8362f', '#f0c22e', '#2f6fb5', '#f4f4ee', '#2f9a5f'][i % 5]);
    }
  }
  ensign.sheet(12, 6, (i, j) => ({ at: [0, -(j / 6) * 1.15 - 0.012 * i, (i / 12) * 1.9], sway: [(i / 12) ** 0.7, 0, 0], phase: (i / 12) * 1.9 * 3 }), (_, j) => (j < 2 ? NAVY : j < 4 ? '#f4f4ee' : GOLD));
  const flag = ensign.mesh(0, 0.17, 6.5, [0, 0, 3]);
  flag.position.set(...line[2]);
  const g = new THREE.Group();
  g.add(
    flag, bunting.mesh(0.3, 0.13, 6, [0, -2.2, 0]), nav.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })),
    s.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), 0xffe6bd, 0.035)),
    glass.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.2 }), 0xffc76b, 1.1)),
  );
  for (const e of [-1, 1]) {
    const t = lettering(name.toUpperCase(), 5, 0.55, NAVY);
    t.position.set(e * (B / 2 - 0.3), roof + 0.34, -6);
    t.rotation.y = (e * Math.PI) / 2;
    g.add(t);
  }
  g.traverse((o) => { o.castShadow = false; });
  // The flag flies down the wind she feels: the river's, less her own way through it.
  return { root: g, stream: ({ yaw, body }) => { flag.rotation.y = Math.atan2(WIND.x * 4 - body.vel[0], WIND.z * 4 - body.vel[2]) - yaw; } };
}

// --- hoops ------------------------------------------------------------------------------------

const hoops = new Map<number, THREE.BufferGeometry>();
/** Half a ring standing in the water, r metres to each side: striped, on two floats. */
function hoopGeometry(r: number): THREE.BufferGeometry {
  let g = hoops.get(r);
  if (!g) {
    const s = new Solid();
    const n = 14;
    for (let i = 0; i < n; i++) s.add(new THREE.TorusGeometry(r, 0.42, 8, 4, Math.PI / n), i % 2 ? '#ffffff' : '#8f8f8f', new THREE.Matrix4().makeRotationZ((i * Math.PI) / n), true);
    for (const e of [-1, 1]) s.rod([e * r, -0.5, 0], [e * r, 0.7, 0], 0.95, 0.8, '#ffffff', 12);
    hoops.set(r, (g = s.geometry()));
  }
  return g;
}
export type HoopKind = 'next' | 'later';
const HOOPS: Record<HoopKind, THREE.Material> = {
  next: new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ff7a2f' }),
  later: new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ffb58a', transparent: true, opacity: 0.4 }),
};
export interface Hoop { x: number; z: number; r: number; yaw: number; kind: HoopKind }

/** Keeps a pool of hoops on the water; call with the ones wanted now. */
export function makeHoops(scene: THREE.Scene): (list: Hoop[]) => void {
  const pool: THREE.Mesh[] = [];
  return (list) => {
    while (pool.length < list.length) {
      const m = new THREE.Mesh();
      scene.add(m);
      pool.push(m);
    }
    pool.forEach((m, i) => {
      const h = list[i];
      m.visible = !!h;
      if (!h) return;
      m.geometry = hoopGeometry(h.r);
      m.material = HOOPS[h.kind];
      m.position.set(h.x, 0, h.z);
      m.rotation.y = h.yaw;
    });
  };
}

/** Chequered flags on buoys either side of every race's start, shown when `on`; and what stands on
 * the courses all the time: the jumping ramps, and the regatta's lanes with a finishing line. */
export function makeStarts(scene: THREE.Scene, courses: Course[]): (on: boolean) => void {
  const [s, fixed] = [new Solid(), new Solid()];
  const flag = (s: Solid, bx: number, bz: number, yaw: number) => {
    s.rod([bx, -0.5, bz], [bx, 0.6, bz], 0.9, 0.7, '#e0531f', 12);
    s.rod([bx, 0.5, bz], [bx, 6, bz], 0.07, 0.05, '#f1f1ee', 6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const at = (u: number, v: number): V => [bx + Math.cos(yaw) * u * 0.45, 5.9 - v * 0.45, bz - Math.sin(yaw) * u * 0.45 + 0.14 * Math.sin(u * 1.3)];
      s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), (i + j) % 2 ? '#15181c' : '#ffffff', true);
    }
  };
  for (const { start: { x, z, yaw }, lanes, gates } of courses) {
    const half = lanes ? (GRID / 2) * LANE : 13;
    for (const e of [-1, 1]) flag(s, x + Math.cos(yaw) * e * half, z - Math.sin(yaw) * e * half, yaw);
    if (!lanes) continue;
    const end = gates[gates.length - 1];
    const long = Math.hypot(end.x - x, end.z - z);
    /** `side` across the lanes, `on` metres down them. */
    const at = (side: number, y: number, on: number): V => [x + Math.cos(yaw) * side + Math.sin(yaw) * on, y, z - Math.sin(yaw) * side + Math.cos(yaw) * on];
    for (let i = 0; i <= GRID; i++) for (let k = 0; k <= 12; k++) {
      const on = (k / 12) * long;
      // Red for the last stretch, as on a rowing course.
      fixed.ball(at((i - GRID / 2) * LANE, 0.08, on), i % GRID ? 0.26 : 0.42, k > 8 ? '#d8342a' : i % GRID ? '#f4f1e6' : '#f2b01e', [1, 1, 1], 9);
    }
    for (const e of [-1, 1]) {
      const [bx, , bz] = at(e * half, 0, long);
      flag(fixed, bx, bz, yaw);
      fixed.rod(at(e * (half + 1.6), -4, long), at(e * (half + 1.6), 7.4, long), 0.2, 0.15, '#7a1f33', 8);
    }
    // Bunting from post to post over the line, high enough to paddle under.
    const sag = (k: number) => at((k * 2 - 1) * (half + 1.6), 7.2 - 1.6 * Math.sin(k * Math.PI), long);
    for (let i = 0; i < 48; i++) {
      const [a, b] = [sag(i / 48), sag((i + 1) / 48)];
      fixed.bar(a, b, 0.035, 0.035, '#f4f1e6');
      const mid: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.75, (a[2] + b[2]) / 2];
      fixed.quad(a, b, mid, mid, ['#f2c41d', '#15181c', '#ffffff', '#c23b2c'][i % 4], true);
    }
  }
  for (const r of RAMPS) ramp(fixed, r);
  const [m, f] = [s.mesh(), fixed.mesh()];
  m.castShadow = f.castShadow = false;
  scene.add(m, f);
  return (on) => { m.visible = on; };
}

/** A jumping ramp: planked deck on a steel frame and floats, chevrons up it, striped sides. */
function ramp(s: Solid, { x, z, yaw }: Ramp): void {
  const { half, run, foot, lip } = RAMP;
  const at = (across: number, y: number, along: number): V => [x + Math.cos(yaw) * across + Math.sin(yaw) * along, y, z - Math.sin(yaw) * across + Math.cos(yaw) * along];
  const planks = 22;
  for (let i = 0; i < planks; i++) {
    const [a, b] = [i, i + 0.94].map((k) => -run + (k / planks) * 2 * run);
    const tone = new THREE.Color('#c98a4b').multiplyScalar(0.86 + 0.06 * ((i * 5) % 4));
    s.quad(at(-half, deckAt(a), a), at(-half, deckAt(b), b), at(half, deckAt(b), b), at(half, deckAt(a), a), tone, true);
  }
  // Chevrons pointing up it.
  for (let k = 0; k < 3; k++) for (const e of [-1, 1]) {
    const c = -run + 3.6 + k * 2.6;
    const p = (across: number, along: number) => at(e * across, deckAt(along) + 0.02, along);
    s.quad(p(0, c + 1.3), p(2.6, c), p(2.6, c - 0.7), p(0, c + 0.6), k === 2 ? '#d8342a' : '#ffffff', true);
  }
  for (const e of [-1, 1]) {
    // Striped skirts, a rail of rubber along the edge, floats and braces under it.
    const n = 10;
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((k) => -run + (k / n) * 2 * run);
      const drop = (v: number) => Math.min(deckAt(v) - 0.02, -0.6);
      s.quad(at(e * half, deckAt(a), a), at(e * half, deckAt(b), b), at(e * half, drop(b), b), at(e * half, drop(a), a), i % 2 ? '#ffffff' : '#1c6fa8', true);
      s.bar(at(e * half, deckAt(a) + 0.05, a), at(e * half, deckAt(b) + 0.05, b), 0.22, 0.12, '#f2b01e');
    }
    s.rod(at(e * (half + 0.45), -0.05, -run + 1), at(e * (half + 0.45), -0.05, run), 0.42, 0.42, '#e0531f', 12);
    s.rod(at(e * (half + 0.45), 0.2, run), at(e * (half + 0.45), lip + 1.9, run), 0.06, 0.05, '#f1f1ee', 6);
    s.quad(at(e * (half + 0.45), lip + 1.85, run), at(e * (half + 0.45), lip + 1.1, run), at(e * (half + 1.7), lip + 1.45, run), at(e * (half + 1.7), lip + 1.45, run), '#d8342a', true);
  }
  // The back, open, with its trestles.
  for (let k = -2; k <= 2; k++) {
    s.bar(at(k * half * 0.48, -0.6, run - 0.1), at(k * half * 0.48, lip - 0.05, run - 0.1), 0.16, 0.16, '#6b4a30');
    if (k < 2) s.bar(at(k * half * 0.48, -0.4, run - 0.1), at((k + 1) * half * 0.48, lip - 0.2, run - 0.1), 0.09, 0.09, '#8a6340');
  }
  s.bar(at(-half, lip - 0.08, run), at(half, lip - 0.08, run), 0.2, 0.2, '#f2b01e');
  s.bar(at(-half, foot, -run), at(half, foot, -run), 0.2, 0.14, '#6b4a30');
}

// --- pontoons ------------------------------------------------------------------------------------

function pontoon(s: Solid, lamp: Solid, root: THREE.Group, v: Service): void {
  const at = (x: number, y: number, z: number): V => [v.x + x, y, v.z + z];
  const [w, l] = [PONTOON.x * 2, PONTOON.z * 2];
  const D = 0.75; // deck
  s.box(at(0, D - 0.1, 0), [w, 0.2, l], '#b9a27a');
  for (let z = -l / 2 + 1; z < l / 2; z += 2) s.box(at(0, D + 0.01, z), [w, 0.02, 0.06], '#8b7650');
  for (const e of [-1, 0, 1]) s.box(at(e * 2.7, 0.15, 0), [1.8, 1, l - 0.6], '#2c6ea3');
  for (let z = -6; z <= 6; z += 3) s.add(new THREE.TorusGeometry(0.34, 0.14, 6, 12), '#1f2022', new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(...at(w / 2 + 0.1, 0.45, z)), true);
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) s.rod(at(x * 3.7, -4, z * 6.7), at(x * 3.7, 3, z * 6.7), 0.22, 0.22, '#e8e2d2', 8);
  if (v.x < WORLD_CENTER[0] - 430) s.bar([v.x - 3, D, v.z], [v.x - 9, DECK_Y + 0.02, v.z], 2, 0.15, '#9a8a6a'); // the gangway ashore
  const roof = (color: string, z0: number, z1: number, y: number) => {
    for (const e of [-1, 1]) for (const z of [z0 + 0.4, z1 - 0.4]) s.rod(at(e * 3, D, z), at(e * 3, y, z), 0.1, 0.1, '#eceae2', 6);
    s.box(at(0, y + 0.15, (z0 + z1) / 2), [w - 0.4, 0.3, z1 - z0], '#f6f4ec');
    s.box(at(0, y + 0.45, (z0 + z1) / 2), [w, 0.35, z1 - z0 + 0.4], color);
    lamp.box(at(0, y - 0.02, (z0 + z1) / 2), [2.4, 0.08, 0.5], '#fff3d6');
  };
  const board = (text: string, color: string, y: number, z = 0, width = 6) => {
    s.box(at(0, y, z), [0.3, 1.3, width + 0.6], '#f8f5ea');
    for (const e of [-1, 1]) {
      const t = lettering(text, width, 1, color);
      t.position.set(...at(e * 0.17, y, z));
      t.rotation.y = (e * Math.PI) / 2;
      root.add(t);
    }
  };
  if (v.kind === 'fuel') {
    roof('#d2332b', -5, 5, 4.6);
    for (const z of [-2.4, 2.4]) {
      s.box(at(1.6, D + 0.95, z), [0.7, 1.9, 1], '#d2332b');
      s.box(at(1.97, D + 1.35, z), [0.04, 0.6, 0.7], '#e9eef0');
      s.rod(at(1.6, D + 1.4, z + 0.55), at(2, D + 0.4, z + 0.75), 0.04, 0.04, '#111', 5);
    }
    s.rod(at(-2, D, 5.8), at(-2, D + 1.5, 5.8), 0.7, 0.7, '#f3c33a', 12);
    s.box(at(-2, D + 1.2, 0), [2, 2.4, 3], '#f1eee4');
    board('MINYAK · FUEL', '#b3241d', 5.9);
  } else if (!v.showroom) {
    roof('#3f6f8e', -6, 3, 4.4);
    s.box(at(-3.2, D + 1.9, -1.5), [0.2, 3.8, 9], '#c9b48c');
    s.box(at(-2.6, D + 0.5, -4), [1, 1, 2.6], '#7a5a38');
    s.box(at(-2.6, D + 1.15, -4), [0.5, 0.3, 0.6], '#c0392b');
    for (const z of [-3.5, 1]) s.box(at(0.8, D + 0.4, z), [1.6, 0.8, 0.25], '#8b6a42');
    s.take(boatGeometry(LIVERIES[4], { engine: 'longtail', extras: 'none' }).applyMatrix4(new THREE.Matrix4().makeTranslation(...at(0.8, D + 1.35, -1.2))));
    for (const [x, c] of [[-1, '#c0392b'], [0, '#e2b22c'], [1, '#2d6cb5']] as const) s.rod(at(x * 0.6, D, 5.6), at(x * 0.6, D + 0.5, 5.6), 0.25, 0.25, c, 10);
    board('BENGKEL PERAHU', '#21405c', 5.7, -1.5, 7);
  } else {
    s.box(at(-1.6, D + 1.7, 0), [4, 3.4, 9], '#efe2c4');
    s.box(at(0.45, D + 1.3, -2.6), [0.1, 2.1, 2.6], '#4b6470');
    s.box(at(0.45, D + 1.1, 1.8), [0.1, 2.2, 1.2], '#6a3f28');
    s.box(at(-1.6, D + 3.6, 0), [5, 0.35, 10], '#2f7d6b');
    s.quad(at(0.4, D + 3.3, -4.5), at(0.4, D + 3.3, 4.5), at(2.8, D + 2.6, 4.5), at(2.8, D + 2.6, -4.5), '#e2b22c', true);
    for (const [i, part] of (['outboard60', 'outboard90', 'outboard150'] as const).entries()) {
      const e = buildBoat({ engine: part, name: '' }).engine;
      e.removeFromParent();
      e.position.set(...at(2, D + 0.95, -3.4 + i * 1.7));
      e.rotation.y = Math.PI / 2;
      const g = new THREE.Group();
      g.add(e);
      s.take(baked(g));
      s.box(at(2.2, D + 0.4, -3.4 + i * 1.7), [0.2, 0.8, 0.5], '#8b6a42');
    }
    for (let i = 0; i < 4; i++) s.box(at(0.55, D + 2.1, 3 + i * 0.36), [0.12, 0.55, 0.3], '#ef6a1f'); // vests on hooks
    lamp.box(at(1.4, D + 3.1, 0), [0.4, 0.1, 5], '#fff3d6');
    board('BENGKEL PERAHU', '#1f5a4c', 5.4, 0, 6);
  }
}

export function addServices(scene: THREE.Scene): void {
  const [s, lamp, root] = [new Solid(), new Solid(), new THREE.Group()];
  for (const v of SERVICES) pontoon(s, lamp, root, v);
  const lights = lamp.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 0xffd28a, 2.2));
  lights.castShadow = false;
  root.add(s.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 0xffd9a0, 0.09)), lights);
  scene.add(root);
}
