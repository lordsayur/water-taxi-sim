import { G, RHO, type SurfSample } from './waves';

export type V3 = [number, number, number];
export type Q = [number, number, number, number];

export const v3 = {
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: V3, b: V3): V3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
};

export function rotate(q: Q, v: V3): V3 {
  const [x, y, z, w] = q;
  const t: V3 = [
    2 * (y * v[2] - z * v[1]),
    2 * (z * v[0] - x * v[2]),
    2 * (x * v[1] - y * v[0]),
  ];
  return [
    v[0] + w * t[0] + (y * t[2] - z * t[1]),
    v[1] + w * t[1] + (z * t[0] - x * t[2]),
    v[2] + w * t[2] + (x * t[1] - y * t[0]),
  ];
}

export const conj = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];

function quatMul(a: Q, b: Q): Q {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export interface FloaterSpec {
  mass: number;
  inertia: V3;
  points: V3[];
  area: number;
  maxDepth: number;
  offset: number;
  drag: V3;
  angularDamping: number;
  /** How hard a wave face throws the hull up as she drives into it, N per m/s and wet point: what
   * makes a fast boat leap from crest to crest. None when left out. */
  slap?: number;
}

export interface Body {
  pos: V3;
  vel: V3;
  q: Q;
  omega: V3;
  /** What boat this is; the standard one when left out. */
  hull?: HullShape;
  /** Seconds she has been clear of the water, 0 afloat. Counted by stepBoat. */
  air?: number;
  /** Seconds left of the extra push a ridden hull gets for a clean, long jump (see BOOST). */
  boost?: number;
}

export function createBody(pos: V3, yaw = 0): Body {
  return { pos, vel: [0, 0, 0], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], omega: [0, 0, 0] };
}

export type WaterFn = (x: number, z: number, t: number) => SurfSample;

export function stepBody(
  spec: FloaterSpec,
  body: Body,
  dt: number,
  t: number,
  water: WaterFn,
  extra: [V3, V3][] = [],
): number {
  let wetPoints = 0;
  let force: V3 = [0, -spec.mass * G, 0];
  let torque: V3 = [0, 0, 0];

  for (const p of spec.points) {
    const r = rotate(body.q, p);
    const wp = v3.add(body.pos, r);
    const s = water(wp[0], wp[2], t);
    const depth = s.height - wp[1] + spec.offset;
    if (depth <= 0) continue;
    wetPoints++;

    const mag = RHO * G * spec.area * Math.min(depth, spec.maxDepth);
    const buoy: V3 = [s.nx * mag, s.ny * mag, s.nz * mag];

    const rel = v3.add(body.vel, v3.cross(body.omega, r));
    const vLocal = rotate(conj(body.q), rel);
    const wet = Math.min(depth / 0.2, 1);
    const dragLocal: V3 = [-spec.drag[0] * vLocal[0] * wet, -spec.drag[1] * vLocal[1] * wet, -spec.drag[2] * vLocal[2] * wet];
    const drag = rotate(body.q, dragLocal);

    const f = v3.add(buoy, drag);
    if (spec.slap) {
      // Off the face of the wave (or up a ramp) she drives into; never sucked down behind it.
      const into = -v3.dot(rel, [s.nx, s.ny, s.nz]);
      if (into > 0) { const push = spec.slap * into * wet; f[0] += push * s.nx; f[1] += push * s.ny; f[2] += push * s.nz; }
    }
    force = v3.add(force, f);
    torque = v3.add(torque, v3.cross(r, f));
  }

  for (const [r, f] of extra) {
    force = v3.add(force, f);
    torque = v3.add(torque, v3.cross(r, f));
  }

  body.vel = v3.add(body.vel, v3.scale(force, dt / spec.mass));
  body.pos = v3.add(body.pos, v3.scale(body.vel, dt));

  const tauBody = rotate(conj(body.q), torque);
  const dOmega: V3 = [tauBody[0] / spec.inertia[0], tauBody[1] / spec.inertia[1], tauBody[2] / spec.inertia[2]];
  body.omega = v3.add(body.omega, v3.scale(rotate(body.q, dOmega), dt));
  const damp = Math.exp(-spec.angularDamping * dt);
  body.omega = v3.scale(body.omega, damp);

  const dq = quatMul([body.omega[0], body.omega[1], body.omega[2], 0], body.q);
  let q: Q = [
    body.q[0] + 0.5 * dt * dq[0],
    body.q[1] + 0.5 * dt * dq[1],
    body.q[2] + 0.5 * dt * dq[2],
    body.q[3] + 0.5 * dt * dq[3],
  ];
  const ql = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  body.q = [q[0] / ql, q[1] / ql, q[2] / ql, q[3] / ql];
  return wetPoints;
}

export const BOAT = {
  mass: 900,
  inertia: [4908, 4992, 300] as V3,
  area: 0.95,
  maxDepth: 0.6,
  offset: 0,
  drag: [600, 700, 80] as V3,
  angularDamping: 0.5,
  thrust: 4500,
  reverse: -0.5,
  maxSteer: 0.5,
  prop: [0, -0.45, -4.1] as V3,
  /** Turning force with the throttle shut, newtons at full helm: `scull` at a standstill (the
   * boatman poles her round, very slowly) plus `rudder` per m/s of way, up to `rudderTop` m/s. */
  scull: 450,
  rudder: 300,
  rudderTop: 6,
};

/** Half the standard hull's beam, metres, as posts and walls feel it. */
export const HULL_RADIUS = 0.75;

/** A boat's size and weight. Every hull has the lines of the standard one, stretched. */
export interface HullShape {
  /** Times the standard 8 m and 1.5 m. */
  length: number;
  beam: number;
  spec: FloaterSpec;
  /** The hull in plan at the rub rail, boat frame, anticlockwise from above: convex, with a real bow. */
  outline: [x: number, z: number][];
  /** The hull as a capsule, stern to bow, for posts and walls. */
  stern: V3;
  bow: V3;
  /** That capsule's radius, metres. */
  radius: number;
  /** Ridden, not sat in: she leans into her turns, and her rider holds her level in the air. */
  ridden?: boolean;
}

/** `mass` in kg; `drag` is what holds her back going ahead, per wet point; `slap` as in FloaterSpec. */
export function shapeHull(length: number, beam: number, mass: number, drag: number, slap = 0): HullShape {
  const points: V3[] = [];
  for (const z of [-3.2, -1.1, 1.1, 3.0]) {
    const x = (z === 3.0 ? 0.35 : 0.5) * beam;
    points.push([x, -0.25, z * length], [-x, -0.25, z * length]);
  }
  const m = mass / BOAT.mass;
  const radius = HULL_RADIUS * Math.max(1, beam / 1.1); // the small boats all pass where the standard one does
  const side = [0, 0.25, 0.5, 0.65, 0.78, 0.9, 1].map((t): [number, number] => [halfBeam(t) * beam + 0.05, (-4 + 8 * t) * length]);
  return {
    length,
    beam,
    spec: {
      mass,
      inertia: [BOAT.inertia[0] * m * length ** 2, BOAT.inertia[1] * m * length ** 2, BOAT.inertia[2] * m * beam ** 2],
      points,
      area: BOAT.area * length * beam,
      maxDepth: BOAT.maxDepth,
      offset: BOAT.offset,
      drag: [BOAT.drag[0] * length, BOAT.drag[1] * length * beam, drag],
      angularDamping: BOAT.angularDamping,
      slap,
    },
    outline: [...side, ...side.map(([x, z]): [number, number] => [-x, z]).reverse()],
    // The bow end stops short of the stem, which rides up over what it meets.
    stern: [0, 0, -4 * length + radius - HULL_RADIUS],
    bow: [0, 0, 4 * length - 0.4 - radius + HULL_RADIUS],
    radius,
  };
}

export interface BoatInput {
  throttle: number;
  steer: number;
  /** Engine fitted, as a share of the standard one's thrust; 1 when left out. */
  power?: number;
}

export function createBoat(pos: V3, yaw = 0, hull?: HullShape): Body {
  return hull ? { ...createBody(pos, yaw), hull } : createBody(pos, yaw);
}

export function stepBoat(boat: Body, dt: number, t: number, input: BoatInput, water: WaterFn): void {
  const { spec, length } = boat.hull ?? PLANK;
  const prop: V3 = [BOAT.prop[0], BOAT.prop[1], BOAT.prop[2] * length];
  const rProp = rotate(boat.q, prop);
  const wProp = v3.add(boat.pos, rProp);
  const s = water(wProp[0], wProp[2], t);

  const extra: [V3, V3][] = [];
  if (s.height + spec.offset > wProp[1]) {
    const mag = BOAT.thrust * input.throttle * (input.power ?? 1) * (boat.boost ? BOOST.push : 1);
    // The more push for her weight the less helm she is given, or it would throw her over.
    const angle = (input.steer * BOAT.maxSteer) / Math.max(1, ((input.power ?? 1) * BOAT.mass) / spec.mass) ** 3;
    const dir = rotate(boat.q, [Math.sin(angle), 0, Math.cos(angle)]);
    extra.push([rProp, v3.scale(dir, mag)]);
    // Gliding: the leg still bites as a rudder, fading out as the propeller takes over. Equal and
    // opposite at bow and stern, so it turns the boat without shoving it sideways. Going astern
    // the rudder works the other way round, as it does on a real boat.
    const way = v3.dot(boat.vel, rotate(boat.q, [0, 0, 1]));
    const top = BOAT.rudderTop;
    const turn = (BOAT.scull + BOAT.rudder * Math.max(-top, Math.min(top, way))) * input.steer * (1 - Math.abs(input.throttle));
    const side = rotate(boat.q, [turn / 2, 0, 0]);
    const arm = rotate(boat.q, [0, 0, prop[2]]);
    extra.push([arm, side], [v3.scale(arm, -1), v3.scale(side, -1)]);
  }
  if (boat.hull?.ridden) balance(boat, input.steer, dt);
  boat.boost = Math.max(0, (boat.boost ?? 0) - dt);
  const flown = boat.air ?? 0;
  boat.air = stepBody(spec, boat, dt, t, water, extra) ? 0 : flown + dt;
  if (boat.hull?.ridden && !boat.air && flown > BOOST.air && rotate(boat.q, [0, 1, 0])[1] > 0.7) boat.boost = BOOST.lasts;
}

/** A jump of `air` seconds landed upright pushes her on, `push` times as hard, for a while: what the ramps are for. */
export const BOOST = { air: 0.9, lasts: 2, push: 1.35 };

/** How far a ridden hull leans into a turn at speed, radians, and how fast and how firmly she is held to it. */
const LEAN = { most: 0.5, stiff: 30, damp: 9 };
/** The turned jet: the rate it swings her round at speed, rad/s, and how firmly. */
const SWING = { rate: 1.15, firm: 8 };
/** Wind and spray against her and her rider, 1/m: skimming the crests she has next to no water to hold her. */
const WIND = 0.006;
/** The rider's weight: over into the turn on the water, level and a little nose up in the air. */
function balance(boat: Body, steer: number, dt: number): void {
  const [f, l] = [rotate(boat.q, [0, 0, 1]), rotate(boat.q, [1, 0, 0])];
  const up = rotate(boat.q, [0, 1, 0]);
  const flying = (boat.air ?? 0) > 0.05;
  boat.vel = v3.scale(boat.vel, 1 / (1 + WIND * Math.hypot(...boat.vel) * dt));
  const roll = Math.atan2(l[1], up[1]);
  const lean = flying ? 0 : LEAN.most * steer * Math.min(1, horizontalSpeed(boat) / 12);
  const about = (axis: V3, push: number) => { boat.omega = v3.add(boat.omega, v3.scale(axis, push * dt)); };
  about(f, LEAN.stiff * (lean - roll) - LEAN.damp * v3.dot(boat.omega, f));
  const nose = Math.asin(Math.max(-1, Math.min(1, f[1])));
  // Level in the air; on the water only kept from burying her nose or going over backwards.
  if (flying || Math.abs(nose) > 0.35) about(l, 14 * (nose - 0.08) - 5 * v3.dot(boat.omega, l));
  if (!flying) about([0, 1, 0], SWING.firm * (-SWING.rate * steer * Math.min(1, horizontalSpeed(boat) / 7) - boat.omega[1]));
}

export function horizontalSpeed(boat: Body): number {
  return Math.hypot(boat.vel[0], boat.vel[2]);
}

export function pushAside(boat: Body, body: Body, radius: number): boolean {
  const { ax, az, bx, bz } = hullEnds(boat);
  const a: V3 = [ax, 0, az];
  const b: V3 = [bx, 0, bz];
  const c: V3 = [body.pos[0], 0, body.pos[2]];

  const ab: V3 = [b[0] - a[0], 0, b[2] - a[2]];
  const len2 = ab[0] * ab[0] + ab[2] * ab[2] || 1;
  const ac: V3 = [c[0] - a[0], 0, c[2] - a[2]];
  let u = (ac[0] * ab[0] + ac[2] * ab[2]) / len2;
  u = Math.max(0, Math.min(1, u));
  const closest: V3 = [a[0] + ab[0] * u, 0, a[2] + ab[2] * u];

  let nx = c[0] - closest[0];
  let nz = c[2] - closest[2];
  let d = Math.hypot(nx, nz);
  const min = (boat.hull ?? PLANK).radius + radius;
  if (d >= min) return false;
  if (d < 1e-6) {
    nx = 1;
    nz = 0;
    d = 0;
  } else {
    nx /= d;
    nz /= d;
  }

  body.pos[0] = closest[0] + nx * min;
  body.pos[2] = closest[2] + nz * min;

  const rel: V3 = [body.vel[0] - boat.vel[0], 0, body.vel[2] - boat.vel[2]];
  const vn = rel[0] * nx + rel[2] * nz;
  if (vn < 0) {
    body.vel[0] += nx * -1.2 * vn;
    body.vel[2] += nz * -1.2 * vn;
  }
  return true;
}

export function floaterSpec([w, h, l]: V3, density: number): FloaterSpec {
  const mass = w * h * l * density;
  const area = (w * l) / 4;
  const points: V3[] = [
    [w / 2, 0, l / 2],
    [-w / 2, 0, l / 2],
    [w / 2, 0, -l / 2],
    [-w / 2, 0, -l / 2],
  ];
  return {
    mass,
    inertia: [
      (mass / 12) * (h * h + l * l),
      (mass / 12) * (w * w + l * l),
      (mass / 12) * (w * w + h * h),
    ],
    points,
    area,
    maxDepth: h,
    offset: h / 2,
    drag: [900 * area, 900 * area, 900 * area],
    angularDamping: 1,
  };
}

export interface Pillar {
  x: number;
  z: number;
  r: number;
}

/** Half the hull's beam at t = 0 (transom) .. 1 (stem), metres: the drawn hull (client/boatModel.ts) uses it too. */
export const halfBeam = (t: number): number => (t < 0.5 ? 0.6 + 0.15 * Math.sin(t * Math.PI) : 0.75 * (1 - ((t - 0.5) / 0.5) ** 2.3) + 0.025);

/** The standard boat; what else can be bought is HULLS in shared/rig.ts. */
export const PLANK = shapeHull(1, 1, BOAT.mass, BOAT.drag[2]);

/** What a collision did, for splash, sound and damage. */
export interface Hit {
  x: number;
  z: number;
  /** Closing speed along the contact normal, m/s. */
  impact: number;
}

type P2 = [number, number];
/** The hull outline in the world. Heading only: a hull on her side keeps her full beam here. */
function worldOutline(body: Body): P2[] {
  const f = rotate(body.q, [0, 0, 1]);
  const l = Math.hypot(f[0], f[2]) || 1;
  const [fx, fz] = [f[0] / l, f[2] / l];
  return (body.hull ?? PLANK).outline.map(([x, z]) => [body.pos[0] + x * fz + z * fx, body.pos[2] - x * fx + z * fz]);
}

/** The least overlap of `a` with `b` over a's face normals, pointing out of a; null when apart. */
function faceOverlap(a: P2[], b: P2[]): { d: number; nx: number; nz: number } | null {
  let best = { d: Infinity, nx: 0, nz: 0 };
  for (let i = 0; i < a.length; i++) {
    const [p, q] = [a[i], a[(i + 1) % a.length]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, nz] = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
    let deepest = Infinity;
    for (const v of b) deepest = Math.min(deepest, (v[0] - p[0]) * nx + (v[1] - p[1]) * nz);
    if (deepest >= 0) return null;
    if (-deepest < best.d) best = { d: -deepest, nx, nz };
  }
  return best;
}

const inside = ([x, z]: P2, hull: P2[]): boolean => hull.every((p, i) => {
  const q = hull[(i + 1) % hull.length];
  return (x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0]) <= 1e-9;
});

/** Above the waterline, metres, where two hulls touch: rub rail to rub rail. Over the centre of
 * the drag under water, so a boat hit on the side is shoved and heels away from the blow. */
const CONTACT_HEIGHT = 0.3;
/** Wood on wet wood: a glancing hit scrapes along, loses way and swings both boats. */
const FRICTION = 0.3;
/** Wooden hulls give a little and hardly bounce, and at walking pace they do not bounce at all. */
const RESTITUTION = 0.25;
const NO_BOUNCE = 1;
/** How far a raked stem turns the blow upwards: she climbs, and presses the other side down. */
const CLIMB = 0.3;

/**
 * Resolve a collision between two boat hulls: their real outlines in plan (so a bow slides off
 * a bow and a side lies flat against a side), at up to two contact points, each with a normal
 * impulse and friction limited by it. The impulses are equal and opposite and act through each
 * hull's own inertia, so ramming, scraping and T-boning come out of the same few lines.
 * Returns true on contact, and says where and how hard in `hit`.
 */
export function collideBoat(a: Body, b: Body, hit?: Hit): boolean {
  const [pa, pb] = [worldOutline(a), worldOutline(b)];
  const fa = faceOverlap(pa, pb);
  const fb = fa && faceOverlap(pb, pa);
  if (!fa || !fb) return false;
  // The normal, from b towards a.
  const [d, nx, nz] = fb.d <= fa.d ? [fb.d, fb.nx, fb.nz] : [fa.d, -fa.nx, -fa.nz];

  // Where they touch: corners of one inside the other, the two furthest apart along the contact.
  const along = (p: P2) => p[1] * nx - p[0] * nz;
  let touch = [...pa.filter((p) => inside(p, pb)), ...pb.filter((p) => inside(p, pa))].sort((p, q) => along(p) - along(q));
  if (!touch.length) {
    const deepest = (h: P2[], s: number) => h.reduce((m, p) => ((p[0] * nx + p[1] * nz) * s < (m[0] * nx + m[1] * nz) * s ? p : m));
    const [p, q] = [deepest(pa, 1), deepest(pb, -1)];
    touch = [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]];
  }
  if (touch.length > 1) touch = [touch[0], touch[touch.length - 1]];

  a.pos[0] += (nx * d) / 2;
  a.pos[2] += (nz * d) / 2;
  b.pos[0] -= (nx * d) / 2;
  b.pos[2] -= (nz * d) / 2;

  const y = (a.pos[1] + b.pos[1]) / 2 + CONTACT_HEIGHT;
  const mass = (ra: V3, rb: V3, u: V3) => contactMass(a, ra, u) + contactMass(b, rb, u);
  const points = touch.map(([x, z]) => {
    const ra: V3 = [x - a.pos[0], y - a.pos[1], z - a.pos[2]];
    const rb: V3 = [x - b.pos[0], y - b.pos[1], z - b.pos[2]];
    const stem = ({ q, hull }: Body, r: V3) => (rotate(conj(q), r)[2] > 2.8 * (hull ?? PLANK).length ? 1 : 0);
    const up = CLIMB * (stem(a, ra) - stem(b, rb));
    const l = Math.hypot(1, up);
    const n: V3 = [nx / l, up / l, nz / l];
    const side: V3 = [-nz, 0, nx];
    const c = { x, z, ra, rb, n, side, mn: mass(ra, rb, n), ms: mass(ra, rb, side), jn: 0, js: 0, vn: 0 };
    c.vn = v3.dot(closing(a, b, c), n);
    return c;
  });
  const impact = Math.max(0, ...points.map((c) => -c.vn));
  if (hit) Object.assign(hit, { x: touch.reduce((s, p) => s + p[0], 0) / touch.length, z: touch.reduce((s, p) => s + p[1], 0) / touch.length, impact });
  if (impact === 0) return true; // coming apart already

  for (let i = 0; i < 4; i++) {
    for (const c of points) {
      const bounce = -c.vn > NO_BOUNCE ? -RESTITUTION * c.vn : 0;
      const jn = Math.max(0, c.jn + (bounce - v3.dot(closing(a, b, c), c.n)) / c.mn);
      push(a, b, c, v3.scale(c.n, jn - c.jn));
      c.jn = jn;
      const most = FRICTION * c.jn;
      const js = Math.max(-most, Math.min(most, c.js - v3.dot(closing(a, b, c), c.side) / c.ms));
      push(a, b, c, v3.scale(c.side, js - c.js));
      c.js = js;
    }
  }
  return true;
}

/** How a moves past b at a contact, spin included. */
const closing = (a: Body, b: Body, { ra, rb }: { ra: V3; rb: V3 }): V3 =>
  v3.sub(v3.add(a.vel, v3.cross(a.omega, ra)), v3.add(b.vel, v3.cross(b.omega, rb)));

function push(a: Body, b: Body, { ra, rb }: { ra: V3; rb: V3 }, J: V3): void {
  applyImpulse(a, ra, J, 1);
  applyImpulse(b, rb, J, -1);
}

/** How readily a hull gives at a contact, 1/kg: 1/m + n . ((I^-1 (r x n)) x r). */
function contactMass({ q, hull }: Body, r: V3, n: V3): number {
  const { mass, inertia } = (hull ?? PLANK).spec;
  const c = rotate(conj(q), v3.cross(r, n));
  const w = rotate(q, [c[0] / inertia[0], c[1] / inertia[1], c[2] / inertia[2]]);
  return 1 / mass + v3.dot(v3.cross(w, r), n);
}

/** Apply a world impulse J at world offset r to a hull: linear v += J/m and
 * angular omega += I^-1 (r x J), with the inertia rotated through the hull's
 * orientation. `sign` flips it for the second body of a pair. */
export function applyImpulse(body: Body, r: V3, J: V3, sign: number): void {
  const { mass, inertia } = (body.hull ?? PLANK).spec;
  body.vel = v3.add(body.vel, v3.scale(J, sign / mass));
  const torque = v3.cross(r, v3.scale(J, sign));
  const tLocal = rotate(conj(body.q), torque);
  const wLocal: V3 = [tLocal[0] / inertia[0], tLocal[1] / inertia[1], tLocal[2] / inertia[2]];
  body.omega = v3.add(body.omega, rotate(body.q, wLocal));
}

/** A static wall in plan view: a segment the boat's hull stays off by its
 * radius plus the wall's own half-thickness `r`. */
export interface Wall {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Half-thickness of the wall, metres (e.g. a stair's half-width). */
  r: number;
}

/** The hull capsule's world endpoints, from the boat's current pose. */
export function hullEnds(boat: Body): { ax: number; az: number; bx: number; bz: number; abx: number; abz: number; len2: number } {
  // The hull is a capsule in the boat's own frame, so its endpoints must be
  // rotated by the hull's heading.
  const ra = rotate(boat.q, (boat.hull ?? PLANK).stern);
  const rb = rotate(boat.q, (boat.hull ?? PLANK).bow);
  const ax = boat.pos[0] + ra[0];
  const az = boat.pos[2] + ra[2];
  const bx = boat.pos[0] + rb[0];
  const bz = boat.pos[2] + rb[2];
  const abx = bx - ax;
  const abz = bz - az;
  return { ax, az, bx, bz, abx, abz, len2: abx * abx + abz * abz || 1 };
}

/**
 * Push the boat's hull capsule out of a static circle and reflect its velocity,
 * once. `min` is the sum of the hull radius and the obstacle's. Returns true on
 * a hit. Shared by pillar and wall collision so the push behaves identically.
 * Slower than `softBelow` it stops dead instead of bouncing.
 */
function pushHull(boat: Body, hx: number, hz: number, px: number, pz: number, min: number, softBelow = 0): boolean {
  const { abx, abz } = hullEnds(boat);
  let nx = hx - px;
  let nz = hz - pz;
  let d = Math.hypot(nx, nz);
  if (d >= min) return false;
  if (d < 1e-6) {
    nx = 1;
    nz = 0;
    d = 0;
  } else {
    nx /= d;
    nz /= d;
  }
  // Move the hull so its closest point sits on the obstacle surface.
  boat.pos[0] += nx * (min - d);
  boat.pos[2] += nz * (min - d);

  // Kill the inward velocity component and bounce a little.
  const vn = boat.vel[0] * nx + boat.vel[2] * nz;
  if (vn < 0) {
    const k = -vn < softBelow ? 1 : 1.3;
    boat.vel[0] -= nx * k * vn;
    boat.vel[2] -= nz * k * vn;
    // A glancing hit also spins the hull a touch.
    boat.omega[1] += (abx * nz - abz * nx) * vn * 0.02;
  }
  return true;
}

/** The village has thousands of stilts and every boat asks 120 times a second, so each list is
 * sorted once into squares: a square lists every pillar that a hull with its middle in it can touch. */
const SQUARE = 8;
const LONGEST = 9; // metres from the middle of the longest hull to its end, and some
const squares = new WeakMap<Pillar[], Map<number, Pillar[]>>();
const squareAt = (i: number, j: number) => i * 65536 + j;
function nearby(pillars: Pillar[], x: number, z: number): Pillar[] {
  if (pillars.length < 50) return pillars;
  let map = squares.get(pillars);
  if (!map) {
    squares.set(pillars, (map = new Map()));
    for (const p of pillars) {
      const [i0, i1, j0, j1] = [p.x - p.r - LONGEST, p.x + p.r + LONGEST, p.z - p.r - LONGEST, p.z + p.r + LONGEST].map((v) => Math.floor(v / SQUARE));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = squareAt(i, j);
        const list = map.get(k);
        if (list) list.push(p);
        else map.set(k, [p]);
      }
    }
  }
  return map.get(squareAt(Math.floor(x / SQUARE), Math.floor(z / SQUARE))) ?? [];
}

/**
 * Push the boat out of any static pillar it overlaps and reflect its velocity
 * off the pillar, once per hit. The boat is a capsule (stern..bow at
 * HULL_RADIUS) so it can nose between stilts and still bump one. Returns the
 * number of pillars touched, so a caller can react (sound, splash) without
 * re-testing.
 */
export function collidePillars(boat: Body, pillars: Pillar[]): number {
  let hits = 0;
  // Nothing further than this from the boat's centre can touch the hull.
  const { stern, radius } = boat.hull ?? PLANK;
  const reach = -stern[2] + radius;
  for (const p of nearby(pillars, boat.pos[0], boat.pos[2])) {
    const dx = p.x - boat.pos[0];
    const dz = p.z - boat.pos[2];
    const far = reach + p.r;
    if (dx * dx + dz * dz > far * far) continue;
    // Recompute the hull each pillar since a hit moves the boat under us.
    const { ax, az, abx, abz, len2 } = hullEnds(boat);
    const acx = p.x - ax;
    const acz = p.z - az;
    let u = (acx * abx + acz * abz) / len2;
    u = Math.max(0, Math.min(1, u));
    const hx = ax + abx * u;
    const hz = az + abz * u;
    if (pushHull(boat, hx, hz, p.x, p.z, radius + p.r)) hits++;
  }
  return hits;
}

/** Closest points between segments (ax,az)-(bx,bz) and (cx,cz)-(dx,dz). */
export function closestBetweenSegments(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { hx: number; hz: number; wx: number; wz: number } {
  const ux = bx - ax;
  const uz = bz - az;
  const vx = dx - cx;
  const vz = dz - cz;
  const wx0 = ax - cx;
  const wz0 = az - cz;
  const a = ux * ux + uz * uz || 1;
  const b = ux * vx + uz * vz;
  const c = vx * vx + vz * vz || 1;
  const d = ux * wx0 + uz * wz0;
  const e = vx * wx0 + vz * wz0;
  const denom = a * c - b * b;
  let s = denom !== 0 ? Math.max(0, Math.min(1, (b * e - c * d) / denom)) : 0;
  let t = (b * s + e) / c;
  if (t < 0) {
    t = 0;
    s = Math.max(0, Math.min(1, -d / a));
  } else if (t > 1) {
    t = 1;
    s = Math.max(0, Math.min(1, (b - d) / a));
  }
  return { hx: ax + ux * s, hz: az + uz * s, wx: cx + vx * t, wz: cz + vz * t };
}

/** A bow nudged up to a stair slower than this (m/s) stays there, not bounced off. */
const SOFT_TOUCH = 1.5;
/** Old tyres on wet wood: a hull pressed to a stair by her engine is held there, and only as hard as she is pressed.
 * Not one that clips it in passing: that would spin her round. */
const FENDER = 0.7;

/**
 * Push the boat off any static wall (a stair's inclined rectangle in plan) it
 * overlaps, reflecting velocity once per wall. Returns the number of walls hit.
 */
export function collideWalls(boat: Body, walls: Wall[]): number {
  let hits = 0;
  const { stern, radius } = boat.hull ?? PLANK;
  const reach = -stern[2] + radius;
  for (const w of walls) {
    const [dx, dz] = [(w.x1 + w.x2) / 2 - boat.pos[0], (w.z1 + w.z2) / 2 - boat.pos[2]];
    if (Math.hypot(dx, dz) > reach + w.r + Math.hypot(w.x2 - w.x1, w.z2 - w.z1) / 2) continue;
    // Recompute the hull each wall since a hit moves the boat under us.
    const { ax, az, bx, bz } = hullEnds(boat);
    const { hx, hz, wx, wz } = closestBetweenSegments(ax, az, bx, bz, w.x1, w.z1, w.x2, w.z2);
    const [vx, , vz] = boat.vel;
    if (!pushHull(boat, hx, hz, wx, wz, radius + w.r, SOFT_TOUCH)) continue;
    hits++;
    // What the wall took off her along the normal is how hard it presses; along the wall it holds up to a share of that.
    const pressed = Math.hypot(boat.vel[0] - vx, boat.vel[2] - vz);
    if (!pressed || Math.hypot(vx, vz) > SOFT_TOUCH) continue;
    const [nx, nz] = [(boat.vel[0] - vx) / pressed, (boat.vel[2] - vz) / pressed];
    const r: V3 = [hx - nx * radius - boat.pos[0], 0, hz - nz * radius - boat.pos[2]];
    const side: V3 = [-nz, 0, nx];
    const slide = v3.dot(v3.add(boat.vel, v3.cross(boat.omega, r)), side);
    const most = FENDER * pressed * (boat.hull ?? PLANK).spec.mass;
    applyImpulse(boat, r, v3.scale(side, Math.max(-most, Math.min(most, -slide / contactMass(boat, r, side)))), 1);
  }
  return hits;
}

/** Stabiliser fins: they slow her rolling and pitching the more, the faster the water goes past; turning is left alone. */
export function steady(boat: Body, dt: number): void {
  const turn = boat.omega[1];
  const keep = Math.exp(-dt * 6 * Math.min(1, horizontalSpeed(boat) / 8));
  boat.omega = [boat.omega[0] * keep, turn, boat.omega[2] * keep];
}
