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
}

export interface Body {
  pos: V3;
  vel: V3;
  q: Q;
  omega: V3;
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
): void {
  let force: V3 = [0, -spec.mass * G, 0];
  let torque: V3 = [0, 0, 0];

  for (const p of spec.points) {
    const r = rotate(body.q, p);
    const wp = v3.add(body.pos, r);
    const s = water(wp[0], wp[2], t);
    const depth = s.height - wp[1] + spec.offset;
    if (depth <= 0) continue;

    const mag = RHO * G * spec.area * Math.min(depth, spec.maxDepth);
    const buoy: V3 = [s.nx * mag, s.ny * mag, s.nz * mag];

    const rel = v3.add(body.vel, v3.cross(body.omega, r));
    const vLocal = rotate(conj(body.q), rel);
    const wet = Math.min(depth / 0.2, 1);
    const dragLocal: V3 = [-spec.drag[0] * vLocal[0] * wet, -spec.drag[1] * vLocal[1] * wet, -spec.drag[2] * vLocal[2] * wet];
    const drag = rotate(body.q, dragLocal);

    const f = v3.add(buoy, drag);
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

export function boatSpec(): FloaterSpec {
  const points: V3[] = [];
  for (const z of [-3.2, -1.1, 1.1, 3.0]) {
    const x = z === 3.0 ? 0.35 : 0.5;
    points.push([x, -0.25, z], [-x, -0.25, z]);
  }
  return {
    mass: BOAT.mass,
    inertia: BOAT.inertia,
    points,
    area: BOAT.area,
    maxDepth: BOAT.maxDepth,
    offset: BOAT.offset,
    drag: BOAT.drag,
    angularDamping: BOAT.angularDamping,
  };
}

export interface BoatInput {
  throttle: number;
  steer: number;
  /** Engine fitted, as a share of the standard one's thrust; 1 when left out. */
  power?: number;
}

export function createBoat(pos: V3, yaw = 0): Body {
  return createBody(pos, yaw);
}

export function stepBoat(boat: Body, dt: number, t: number, input: BoatInput, water: WaterFn): void {
  const prop = BOAT.prop;
  const rProp = rotate(boat.q, prop);
  const wProp = v3.add(boat.pos, rProp);
  const s = water(wProp[0], wProp[2], t);

  const extra: [V3, V3][] = [];
  if (s.height > wProp[1]) {
    const mag = BOAT.thrust * input.throttle * (input.power ?? 1);
    // A bigger engine is given less helm, or it would throw her over.
    const angle = (input.steer * BOAT.maxSteer) / Math.max(1, input.power ?? 1) ** 3;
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
  stepBody(boatSpec(), boat, dt, t, water, extra);
}

export function horizontalSpeed(boat: Body): number {
  return Math.hypot(boat.vel[0], boat.vel[2]);
}

export const HULL_RADIUS = 0.75;
const HULL_A: V3 = [0, 0, -4];
/** The bow end of the hull capsule, in the boat's frame. */
export const HULL_B: V3 = [0, 0, 3.6];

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
  const min = HULL_RADIUS + radius;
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

/**
 * Resolve a collision between two boat hulls with a rigid-body contact impulse:
 * the impulse acts along the contact normal at the point the two hull sides
 * meet, so it moves BOTH hulls and spins them (roll, yaw, pitch) by the lever
 * arm r x J through each hull's real inertia tensor. That makes a fast
 * broadside naturally heel a boat over while a gentle nudge only nudges it.
 * Returns true on contact.
 */
export function collideBoat(a: Body, b: Body): boolean {
  const ea = hullEnds(a);
  const eb = hullEnds(b);
  const { hx, hz, wx, wz } = closestBetweenSegments(ea.ax, ea.az, ea.bx, ea.bz, eb.ax, eb.az, eb.bx, eb.bz);
  let nx = hx - wx;
  let nz = hz - wz;
  let d = Math.hypot(nx, nz);
  const min = HULL_RADIUS * 2;
  if (d >= min) return false;
  if (d < 1e-6) {
    nx = 1;
    nz = 0;
    d = 0;
  } else {
    nx /= d;
    nz /= d;
  }

  // Split the overlap: push each hull out by half along the normal.
  const half = (min - d) / 2;
  a.pos[0] += nx * half;
  a.pos[2] += nz * half;
  b.pos[0] -= nx * half;
  b.pos[2] -= nz * half;

  // Contact point: the hull sides meet at the waterline, a little below each
  // centroid. That vertical drop is the lever arm that converts a horizontal
  // shove into roll, so a broadside heels a boat over.
  const cx = (hx + wx) / 2;
  const cz = (hz + wz) / 2;
  const cy = (a.pos[1] + b.pos[1]) / 2 - CONTACT_DROP;
  const n: V3 = [nx, 0, nz];

  const ra: V3 = [cx - a.pos[0], cy - a.pos[1], cz - a.pos[2]];
  const rb: V3 = [cx - b.pos[0], cy - b.pos[1], cz - b.pos[2]];

  // Relative velocity at the contact, including each hull's spin.
  const va = v3.add(a.vel, v3.cross(a.omega, ra));
  const vb = v3.add(b.vel, v3.cross(b.omega, rb));
  const vn = v3.dot(v3.sub(va, vb), n);
  if (vn >= 0) return true; // separating: overlap resolved, nothing more to do

  // Scalar effective mass: 1/ma + 1/mb + n . ((I^-1 (r x n)) x r) for each hull.
  const denom = 1 / BOAT.mass + 1 / BOAT.mass + contactMass(a.q, ra, n) + contactMass(b.q, rb, n);
  const RESTITUTION = 0.4;
  const j = (-(1 + RESTITUTION) * vn) / denom;
  const J: V3 = v3.scale(n, j);

  applyImpulse(a, ra, J, 1);
  applyImpulse(b, rb, J, -1);
  return true;
}

/** Vertical drop, in metres, from a boat's centroid to the hull-side contact.
 * The hull sides are near vertical, so this is the lever arm that turns a
 * horizontal collision impulse into roll. */
const CONTACT_DROP = 0.6;

/** The angular part of a contact's effective mass: n . ((I^-1 (r x n)) x r). */
function contactMass(q: Q, r: V3, n: V3): number {
  const c = rotate(conj(q), v3.cross(r, n));
  const iLocal: V3 = [c[0] / BOAT.inertia[0], c[1] / BOAT.inertia[1], c[2] / BOAT.inertia[2]];
  const w = rotate(q, iLocal);
  return v3.dot(v3.cross(w, r), n);
}

/** Apply a world impulse J at world offset r to a hull: linear v += J/m and
 * angular omega += I^-1 (r x J), with the inertia rotated through the hull's
 * orientation. `sign` flips it for the second body of a pair. */
function applyImpulse(body: Body, r: V3, J: V3, sign: number): void {
  body.vel = v3.add(body.vel, v3.scale(J, sign / BOAT.mass));
  const torque = v3.cross(r, v3.scale(J, sign));
  const tLocal = rotate(conj(body.q), torque);
  const wLocal: V3 = [tLocal[0] / BOAT.inertia[0], tLocal[1] / BOAT.inertia[1], tLocal[2] / BOAT.inertia[2]];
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

/** Nothing further than this from the boat's centre can touch the hull. */
const HULL_REACH = Math.max(Math.hypot(...HULL_A), Math.hypot(...HULL_B)) + HULL_RADIUS;

/** The hull capsule's world endpoints, from the boat's current pose. */
function hullEnds(boat: Body): { ax: number; az: number; bx: number; bz: number; abx: number; abz: number; len2: number } {
  // The hull is a capsule in the boat's own frame, so its endpoints must be
  // rotated by the hull's heading.
  const ra = rotate(boat.q, HULL_A);
  const rb = rotate(boat.q, HULL_B);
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

/**
 * Push the boat out of any static pillar it overlaps and reflect its velocity
 * off the pillar, once per hit. The boat is a capsule (HULL_A..HULL_B at
 * HULL_RADIUS) so it can nose between stilts and still bump one. Returns the
 * number of pillars touched, so a caller can react (sound, splash) without
 * re-testing.
 */
export function collidePillars(boat: Body, pillars: Pillar[]): number {
  let hits = 0;
  for (const p of pillars) {
    // The village has thousands of stilts and this runs 120 times a second: skip the ones
    // out of reach before doing any real work.
    const dx = p.x - boat.pos[0];
    const dz = p.z - boat.pos[2];
    const far = HULL_REACH + p.r;
    if (dx * dx + dz * dz > far * far) continue;
    // Recompute the hull each pillar since a hit moves the boat under us.
    const { ax, az, abx, abz, len2 } = hullEnds(boat);
    const acx = p.x - ax;
    const acz = p.z - az;
    let u = (acx * abx + acz * abz) / len2;
    u = Math.max(0, Math.min(1, u));
    const hx = ax + abx * u;
    const hz = az + abz * u;
    if (pushHull(boat, hx, hz, p.x, p.z, HULL_RADIUS + p.r)) hits++;
  }
  return hits;
}

/** Closest points between segments (ax,az)-(bx,bz) and (cx,cz)-(dx,dz). */
function closestBetweenSegments(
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

/**
 * Push the boat off any static wall (a stair's inclined rectangle in plan) it
 * overlaps, reflecting velocity once per wall. Returns the number of walls hit.
 */
export function collideWalls(boat: Body, walls: Wall[]): number {
  let hits = 0;
  for (const w of walls) {
    // Recompute the hull each wall since a hit moves the boat under us.
    const { ax, az, bx, bz } = hullEnds(boat);
    const { hx, hz, wx, wz } = closestBetweenSegments(ax, az, bx, bz, w.x1, w.z1, w.x2, w.z2);
    if (pushHull(boat, hx, hz, wx, wz, HULL_RADIUS + w.r, SOFT_TOUCH)) hits++;
  }
  return hits;
}
