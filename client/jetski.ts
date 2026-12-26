import * as THREE from 'three';
import { HULLS } from '../shared/rig';
import { lines, type BoatPaint } from './boatModel';
import { Solid, type V } from './solid';

// The jet ski: a moulded runabout for one, drawn at her real size (the other hulls are drawn for
// the standard boat and stretched). Her outline still follows `lines`, since the river is cut
// away inside it (offHull in client/ocean.ts). Boat space: bow +z, y = 0 at the waterline.

/** Where her rider's hips go. */
export const SADDLE: V = [0, 0.62, -0.34];
const [LONG, SLIM] = [8 * HULLS.jetski.shape.length, HULLS.jetski.shape.beam];
const GRIP = '#15171b';

/** One side of her at station t, 0 the transom and 1 the stem: keel, chine, bumper, deck edge, footwell. */
function ring(t: number): V[] {
  const b = lines(t).b * SLIM;
  const rise = Math.max(0, (t - 0.55) / 0.45) ** 2.2;
  const z = (t - 0.5) * LONG;
  const keel = -0.42 + 0.74 * rise;
  const rail = 0.17 + 0.23 * Math.max(0, (t - 0.45) / 0.55) ** 1.5;
  const chine = Math.min(keel + 0.2, rail - 0.05);
  // Feet stand in a well either side of the seat; ahead of it the deck closes up.
  const well = t > 0.14 && t < 0.62 ? 0.09 : rail + 0.07;
  return [[0, keel, z], [b * 0.8, chine, z], [b * 0.93, (chine + rail) / 2, z], [b, rail, z], [b * 0.9, rail + 0.075, z], [b * 0.8, well, z], [0, well, z]];
}

export function jetskiHull(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  const n = 30;
  const skins = [p.bottom, p.band, p.strake, p.strake, p.strake, GRIP];
  for (let i = 0; i < n; i++) {
    const [a, c] = [ring(i / n), ring((i + 1) / n)];
    const mid = (i + 0.5) / n;
    for (let k = 0; k < a.length - 1; k++) {
      const color = k === 5 && (mid < 0.14 || mid > 0.62) ? (mid < 0.14 ? GRIP : p.strake) : skins[k];
      s.quad(a[k], c[k], c[k + 1], a[k + 1], color, true);
      const m = (v: V): V => [-v[0], v[1], v[2]];
      s.quad(m(a[k + 1]), m(c[k + 1]), m(c[k]), m(a[k]), color, true);
    }
  }
  const across = ring(0);
  for (let k = 0; k < across.length - 1; k++) {
    const [a, b] = [across[k], across[k + 1]];
    s.quad([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], b, a, k < 1 ? p.bottom : p.strake, true);
  }
  for (const e of [-1, 1]) {
    // Rubber bumper all round, a pinstripe under it, and a sponson at the quarter.
    const along = (k: number, y: number, out: number) => Array.from({ length: 21 }, (_, i): V => { const q = ring(i / 20)[k]; return [e * (q[0] + out), q[1] + y, q[2]]; });
    s.tube(along(3, 0, 0.008), Array(21).fill(0.026), '#23262b', 8);
    s.tube(along(3, -0.055, -0.004), Array(21).fill(0.011), p.stripe, 6);
    s.pad([e * 0.5, -0.08, -1.05], [0.07, 0.09, 0.75], 0.03, '#2b2f35', [0, 0, e * 0.35]);
    // Grooves in the footwells.
    for (let z = -1; z < 0.35; z += 0.1) s.box([e * 0.36, 0.097, z], [0.2, 0.012, 0.03], '#3a3f47');
    // Flashes down the hood, in two colours.
    s.tube([[e * 0.3, 0.5, 0.05], [e * 0.35, 0.49, 0.45], [e * 0.325, 0.44, 0.85], [e * 0.2, 0.41, 1.2]], [[0.03, 0.075], [0.03, 0.07], [0.03, 0.05], [0.02, 0.012]], p.stripe, 10);
    s.tube([[e * 0.315, 0.42, 0.12], [e * 0.362, 0.4, 0.5], [e * 0.325, 0.36, 0.9], [e * 0.2, 0.36, 1.18]], [[0.026, 0.03], [0.026, 0.032], [0.026, 0.026], [0.018, 0.01]], p.band, 8);
    // Air vents, mirrors on their stalks, and the bars with their grips.
    for (let k = 0; k < 3; k++) s.box([e * 0.27, 0.62 - k * 0.028, 0.62 + k * 0.07], [0.1, 0.012, 0.05], GRIP, [0.3, 0, e * -0.5]);
    s.tube([[e * 0.24, 0.68, 0.55], [e * 0.33, 0.8, 0.52]], [0.022, 0.016], p.wood, 7);
    s.pad([e * 0.36, 0.835, 0.5], [0.17, 0.085, 0.05], 0.022, p.strake);
    s.box([e * 0.36, 0.835, 0.472], [0.14, 0.06, 0.006], '#b9d3de');
    s.tube([[0, 0.93, 0.3], [e * 0.16, 0.965, 0.26], [e * 0.27, 0.965, 0.2]], [0.02, 0.019, 0.018], '#4b5058', 8);
    s.tube([[e * 0.25, 0.966, 0.212], [e * 0.4, 0.955, 0.14]], [0.026, 0.026], GRIP, 9);
    s.tube([[e * 0.24, 0.95, 0.27], [e * 0.36, 0.94, 0.225]], [0.007, 0.007], '#c7ccd1', 5); // the levers
    // Lamps in the nose.
    s.tube([[e * 0.09, 0.4, 1.36], [e * 0.2, 0.42, 1.2]], [[0.03, 0.026], [0.03, 0.022]], '#eef6fb', 8);
  }
  // The hood, humped over the engine, and its hatch line.
  s.tube([[0, 0.36, 0.02], [0, 0.44, 0.3], [0, 0.44, 0.65], [0, 0.39, 1], [0, 0.345, 1.3], [0, 0.35, 1.5]], [[0.27, 0.24], [0.345, 0.27], [0.345, 0.235], [0.27, 0.165], [0.15, 0.09], [0.05, 0.035]], p.strake, 20);
  s.tube([[0, 0.7, 0.42], [0, 0.665, 0.72], [0, 0.565, 1], [0, 0.445, 1.3]], [[0.12, 0.03], [0.11, 0.028], [0.07, 0.02], [0.02, 0.012]], p.band, 12);
  // Dash, smoked screen and the steering column.
  s.tube([[0, 0.62, 0.42], [0, 0.8, 0.36], [0, 0.94, 0.3]], [[0.13, 0.1], [0.095, 0.075], [0.07, 0.05]], p.wood, 12);
  s.pad([0, 0.9, 0.36], [0.24, 0.12, 0.07], 0.025, '#23272d', [-0.75, 0, 0]);
  s.box([0, 0.935, 0.335], [0.16, 0.055, 0.02], '#7fe0ff', [-0.75, 0, 0]);
  s.quad([-0.17, 0.7, 0.58], [0.17, 0.7, 0.58], [0.12, 0.9, 0.44], [-0.12, 0.9, 0.44], '#2f3e4a', true);
  // The saddle on its pedestal: stepped, stitched in the livery's colour.
  s.tube([[0, 0.3, 0.12], [0, 0.3, -0.5], [0, 0.29, -1], [0, 0.26, -1.32]], [[0.21, 0.27], [0.2, 0.25], [0.185, 0.26], [0.13, 0.15]], p.strake, 16);
  s.tube([[0, 0.6, 0.14], [0, 0.565, -0.12], [0, 0.55, -0.42], [0, 0.6, -0.66], [0, 0.615, -0.95], [0, 0.55, -1.26]], [[0.12, 0.09], [0.16, 0.095], [0.185, 0.1], [0.185, 0.1], [0.175, 0.1], [0.12, 0.06]], p.seat, 18);
  for (const z of [-0.6, -0.68]) s.tube([[-0.187, 0.58, z], [-0.12, 0.69, z], [0, 0.714, z], [0.12, 0.69, z], [0.187, 0.58, z]], Array(5).fill(0.009), p.stripe, 6);
  // Astern: grab handle, boarding mat, and the nozzle she steers by.
  s.tube([[-0.13, 0.5, -1.22], [-0.12, 0.6, -1.4], [0, 0.63, -1.44], [0.12, 0.6, -1.4], [0.13, 0.5, -1.22]], Array(5).fill(0.018), '#c7ccd1', 8);
  for (let i = -3; i <= 3; i++) s.box([i * 0.13, 0.25, -1.44], [0.05, 0.02, 0.24], '#3a3f47');
  s.rod([0, -0.16, -1.5], [0, -0.16, -1.67], 0.12, 0.085, '#30343a', 14);
  s.rod([0, -0.16, -1.66], [0, -0.16, -1.68], 0.07, 0.07, '#0c0d0f', 14);
  s.tube([[0, 0.3, 1.52], [0, 0.22, 1.6]], [0.02, 0.02], '#c7ccd1', 7); // the towing eye
  const g = new THREE.Group();
  const m = s.mesh();
  m.geometry.scale(1 / SLIM, 1, 8 / LONG);
  g.add(m);
  g.name = 'BoatHull';
  return g;
}
