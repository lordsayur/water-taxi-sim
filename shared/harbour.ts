import type { Wall } from './boat';
import { QUAY } from './islands';

// Where a boat is looked after: floating fuel stations, and the workshops, on
// pontoons along the city's quay, where she is mended, fitted out and painted. client/river.ts draws them.

export interface Service {
  kind: 'fuel' | 'workshop';
  name: string;
  /** Middle of the pontoon. */
  x: number;
  z: number;
  /** The workshop with the engines on show. */
  showroom?: boolean;
}

/** Half the pontoon, metres: across (x) and along (z). */
export const PONTOON = { x: 4, z: 7 };
/** Metres from the pontoon at which, nearly stopped, a boat is served. */
const SERVED = 9;

export const SERVICES: Service[] = [
  { kind: 'fuel', name: 'Fuel station, city', x: -205, z: -50 },
  { kind: 'fuel', name: 'Fuel station, RIPAS', x: 362, z: 70 },
  { kind: 'fuel', name: 'Fuel station, south', x: -140, z: 325 },
  { kind: 'workshop', name: 'Workshop, Yayasan', x: QUAY.x + 5, z: 160 },
  { kind: 'workshop', name: 'Workshop, Waterfront', x: QUAY.x + 5, z: -55, showroom: true },
];

/** Where a boat lies alongside: on the pontoon's +x side. */
export const alongside = (s: Service): [number, number] => [s.x + PONTOON.x + 4, s.z];

export const serviceWalls = (): Wall[] =>
  SERVICES.map((s) => ({ x1: s.x, z1: s.z - PONTOON.z + PONTOON.x, x2: s.x, z2: s.z + PONTOON.z - PONTOON.x, r: PONTOON.x }));

/** The service a boat at (x, z) can use, if it is close and slow enough. */
export function serviceAt(x: number, z: number, speed: number): Service | null {
  if (speed > 1.5) return null;
  return SERVICES.find((s) => Math.hypot(Math.max(0, Math.abs(x - s.x) - PONTOON.x), Math.max(0, Math.abs(z - s.z) - PONTOON.z)) < SERVED) ?? null;
}

/** The nearest service of a kind. */
export const nearestService = (kind: Service['kind'], x: number, z: number): Service =>
  SERVICES.filter((s) => s.kind === kind).reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
