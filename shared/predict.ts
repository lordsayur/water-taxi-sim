import type { Body, Q, V3 } from './boat';

// Online motion, pure and tested. This player's boat is simulated here at once, so steering
// never waits for the network, and is then eased onto what the server says it did
// (`Predictor`). Everyone else's boat is drawn a moment in the past, between two snapshots
// that have already arrived (`sample`).

/** Where a boat was, or how the server says it is, at world time `t`. */
export interface Pose {
  t: number;
  pos: V3;
  q: Q;
  vel: V3;
}

/** Share of the error removed per snapshot: gone in about half a second at 20 Hz. */
const EASE = 0.15;
/** Further out than this is a respawn or a long stall, not drift: jump. */
const SNAP = 6;
const KEEP = 240; // two seconds of 120 Hz steps

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Normalised lerp the short way round. */
export function nlerp(a: Q, b: Q, k: number): Q {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => mix(v, b[i] * s, k)) as Q;
  const l = Math.hypot(...q) || 1;
  return q.map((v) => v / l) as Q;
}

export class Predictor {
  private past: Pose[] = [];
  /** Server states up to this time are ignored: they predate a respawn. */
  private after = -Infinity;

  /** Forget the past. Pass Infinity while a respawn is on its way, then the time it landed. */
  reset(after = -Infinity): void {
    this.past = [];
    this.after = after;
  }

  /** A respawn is on its way. */
  get pending(): boolean {
    return this.after === Infinity;
  }

  record(t: number, boat: Body): void {
    this.past.push({ t, pos: [...boat.pos], q: [...boat.q], vel: [...boat.vel] });
    if (this.past.length > KEEP) this.past.shift();
  }

  /** Move `boat` towards agreeing with the server's state at `s.t`. */
  reconcile(boat: Body, s: Pose): void {
    if (s.t <= this.after) return;
    let then = this.past[0];
    for (const p of this.past) if (Math.abs(p.t - s.t) < Math.abs(then.t - s.t)) then = p;
    const err = then ? s.pos.map((v, i) => v - then.pos[i]) : [Infinity];
    if (Math.hypot(...err) > SNAP) {
      Object.assign(boat, { pos: [...s.pos], q: [...s.q], vel: [...s.vel], omega: [0, 0, 0] });
      this.past = [];
      return;
    }
    const dv = s.vel.map((v, i) => v - then.vel[i]);
    const dq = s.q.map((v, i) => v * (s.q.reduce((n, x, j) => n + x * then.q[j], 0) < 0 ? -1 : 1) - then.q[i]);
    // Shift the past too, or the same error would be corrected again by the next snapshot.
    for (const b of [boat, ...this.past]) {
      b.pos = b.pos.map((v, i) => v + err[i] * EASE) as V3;
      b.vel = b.vel.map((v, i) => v + dv[i] * EASE) as V3;
      const q = b.q.map((v, i) => v + dq[i] * EASE) as Q;
      const l = Math.hypot(...q) || 1;
      b.q = q.map((v) => v / l) as Q;
    }
  }
}

/** The pose at time `t` from snapshots in time order. Past the newest it coasts on the last
 * velocity for a moment, which also carries far boats between their rarer updates. */
export function sample(buf: Pose[], t: number): Pose {
  const last = buf[buf.length - 1];
  if (t >= last.t) {
    const dt = Math.min(t - last.t, 0.6);
    return { ...last, t, pos: [last.pos[0] + last.vel[0] * dt, last.pos[1], last.pos[2] + last.vel[2] * dt] };
  }
  let i = buf.length - 1;
  while (i > 0 && buf[i - 1].t > t) i--;
  if (i === 0) return buf[0];
  const [a, b] = [buf[i - 1], buf[i]];
  const k = (t - a.t) / (b.t - a.t || 1);
  const at = (p: V3, q: V3) => p.map((v, j) => mix(v, q[j], k)) as V3;
  return { t, pos: at(a.pos, b.pos), vel: at(a.vel, b.vel), q: nlerp(a.q, b.q, k) };
}
