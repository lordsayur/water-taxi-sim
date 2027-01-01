import type { Wall } from './boat';
import type { Duty } from './careers';
import { QUAY } from './islands';

// Where a boat is looked after: floating fuel stations, and the workshops, on
// pontoons along the city's quay and as part of two villages, where she is mended, fitted out and painted. And the stations of
// the police, the fire brigade and the river assistance (shared/careers.ts), on pontoons too. client/harbour.ts draws them.

export interface Service {
  kind: 'fuel' | 'workshop' | Duty;
  name: string;
  /** Middle of the pontoon. */
  x: number;
  z: number;
  /** The workshop with the engines on show. */
  showroom?: boolean;
  /** A timber house on stilts with a garage for a boat, instead of a pontoon (client/bengkel.ts): the open end of the
   * village walkway it is joined to, and whether it faces +x or -x, away from there. */
  house?: { end: [number, number]; face: 1 | -1 };
}

/** Half the pontoon, metres: across (x) and along (z). */
export const PONTOON = { x: 4, z: 7 };
/** The same of a village workshop, in its own axes, +x to the river; its garage, open that way between z0 and z1 with
 * water inside as far as the back wall; and at the back the door, and how wide the gallery and the bridge to the village are. */
export const BENGKEL = { x: 7, z: 7, z0: 1.3, z1: 6.8, door: -3.4, gallery: 1.8, bridge: 2.6 };
const sizeOf = (s: Service) => (s.house ? BENGKEL : PONTOON);
/** Metres from the pontoon at which, nearly stopped, a boat is served. */
const SERVED = 9;

export const SERVICES: Service[] = [
  { kind: 'fuel', name: 'Fuel station, city', x: -205, z: -228 },
  { kind: 'fuel', name: 'Fuel station, RIPAS', x: 108, z: -322 },
  { kind: 'fuel', name: 'Fuel station, Setia', x: 520, z: -300 },
  { kind: 'fuel', name: 'Fuel station, up river', x: 60, z: 452 },
  { kind: 'workshop', name: 'Workshop, Yayasan', x: QUAY.x + 5, z: 160 },
  { kind: 'workshop', name: 'Workshop, Waterfront', x: QUAY.x + 5, z: -55, showroom: true },
  { kind: 'workshop', name: "Workshop, Kg Setia 'A'", x: 362.6, z: -227.2, house: { end: [350, -224], face: 1 } },
  { kind: 'workshop', name: 'Workshop, Kg Sungai Kebun', x: -24.8, z: 71.6, house: { end: [-13, 75], face: -1 } },
  { kind: 'police', name: 'Police headquarters', x: QUAY.x + 5, z: 76 },
  { kind: 'fire', name: 'Fire station', x: QUAY.x + 5, z: -182 },
  { kind: 'rescue', name: 'River assistance station', x: 20, z: -300 },
];

/** Which side of it boats come to: +x or -x. */
export const faceOf = (s: Service): 1 | -1 => s.house?.face ?? 1;
/** Where a boat lies alongside, `off` metres further out. */
export const alongside = (s: Service, off = 0): [number, number] => [s.x + faceOf(s) * (sizeOf(s).x + 4 + off), s.z];
/** The middle of a village workshop's garage; bow in is heading away from the river. */
export const garage = (s: Service): [number, number] => [s.x, s.z + (faceOf(s) * (BENGKEL.z0 + BENGKEL.z1)) / 2];
/** Its bridge from the village's walkway and the gallery along its back, in its own axes: [x0, x1, z0, z1]. */
export function walksOf(s: Service): { bridge: number[]; gallery: number[] } | null {
  if (!s.house) return null;
  const { end, face } = s.house;
  const [out, back] = [-BENGKEL.x - BENGKEL.gallery, -BENGKEL.x];
  const [x, z] = [(end[0] - s.x) * face, (end[1] - s.z) * face];
  const half = BENGKEL.bridge / 2;
  return { bridge: [x, out, z - half, z + half], gallery: [out, back, Math.min(z, BENGKEL.door) - half, Math.max(z, BENGKEL.door) + half] };
}
/** Whether (x, z) is on such a bridge or gallery, `edge` metres from its rail. */
export const onWorkshopWalk = (x: number, z: number, edge: number): boolean => SERVICES.some((s) => {
  const w = walksOf(s);
  if (!w || Math.abs(x - s.x) > 20 || Math.abs(z - s.z) > 20) return false;
  const [u, v] = [(x - s.x) * faceOf(s), (z - s.z) * faceOf(s)];
  const [b, g] = [w.bridge, w.gallery];
  return (u > b[0] - 0.5 && u < b[1] + 2 * edge && v > b[2] + edge && v < b[3] - edge) || (u > g[0] + edge && u < g[1] - edge && v > g[2] + edge && v < g[3] - edge);
});

export const serviceWalls = (): Wall[] =>
  SERVICES.flatMap((s) => {
    if (!s.house) return [{ x1: s.x, z1: s.z - PONTOON.z + PONTOON.x, x2: s.x, z2: s.z + PONTOON.z - PONTOON.x, r: PONTOON.x }];
    const r = 0.2;
    const { x, z, z0, z1 } = BENGKEL;
    const wall = (xa: number, za: number, xb: number, zb: number): Wall => ({ x1: s.x + s.house!.face * xa, z1: s.z + s.house!.face * za, x2: s.x + s.house!.face * xb, z2: s.z + s.house!.face * zb, r });
    const { bridge: b, gallery: g } = walksOf(s)!;
    const [mid, out] = [(b[2] + b[3]) / 2, (g[0] + g[1]) / 2];
    // Round the house, then the garage's back and far side, then the way to the village.
    return [wall(-x + r, -z + r, x - r, -z + r), wall(x - r, -z + r, x - r, z0 - r), wall(-x + r, z0 - r, x - r, z0 - r), wall(-x + r, -z + r, -x + r, z1 + r), wall(-x + r, z1 + r, x - r, z1 + r),
      { ...wall(b[0], mid, out, mid), r: 1 }, { ...wall(out, g[2] + 1, out, g[3] - 1), r: 1 }];
  });

/** The service a boat at (x, z) can use, if it is close and slow enough. */
export function serviceAt(x: number, z: number, speed: number): Service | null {
  if (speed > 1.5) return null;
  return SERVICES.find((s) => Math.hypot(Math.max(0, Math.abs(x - s.x) - sizeOf(s).x), Math.max(0, Math.abs(z - s.z) - sizeOf(s).z)) < SERVED) ?? null;
}

/** The nearest service of a kind. */
export const nearestService = (kind: Service['kind'], x: number, z: number): Service =>
  SERVICES.filter((s) => s.kind === kind).reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
