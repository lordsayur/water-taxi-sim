import * as THREE from 'three';
import { lines, tillerOf, type BoatOptions, type BoatPaint } from './boatModel';
import { Solid, type V } from './solid';

// The seaplane: a small moulded hull with a wing for a roof, the engine on top of it, a float
// under each tip and a tail over the boatman's head. Drawn at her real size: her hull is the
// standard one, unstretched. Boat space: bow +z, y = 0 at the waterline.

const [ALLOY, DARK] = ['#d3d8da', '#23262b'];
/** Half her span, the wing's height at its root, and where its middle is along her. */
const [SPAN, HIGH, MID] = [5.3, 2.15, 0.3];
/** Name of the propeller, which client/main.ts turns about z. */
export const AIRSCREW = 'airscrew';
const HUB: V = [0, 2.98, 1.42];

/** The wing's height out at `x`: it rises a little to the tips. */
const wingAt = (x: number) => HIGH + 0.045 * Math.abs(x);
/** A lifting surface from u0 to u1 of its half span: round in front, sharp behind, closing up at the tips. */
function foil(s: Solid, u0: number, u1: number, half: number, chord: number, thick: number, at: (x: number) => V, color: string): void {
  s.sheet(Math.max(2, Math.round((u1 - u0) * 14)), 18, (i, j) => {
    const u = u0 + ((u1 - u0) * i) / Math.max(2, Math.round((u1 - u0) * 14));
    const a = (j / 18) * Math.PI * 2;
    const k = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 7));
    const [x, y, z] = at(u * half);
    return [x, y + thick * k * Math.sin(a) * (0.62 + 0.38 * Math.cos(a)), z + (chord / 2) * (0.35 + 0.65 * k) * Math.cos(a)];
  }, color);
}

export function wings(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  const wing = (x: number): V => [x, wingAt(x), MID];
  foil(s, -0.8, 0.8, SPAN, 1.65, 0.13, wing, p.canopy);
  for (const e of [-1, 1]) foil(s, e < 0 ? -1 : 0.8, e < 0 ? -0.8 : 1, SPAN, 1.65, 0.13, wing, p.band);
  for (const e of [-1, 1]) {
    const gun = (z: number): V => { const l = lines((z + 4) / 8); return [e * (l.b - 0.03), l.top + 0.02, z]; };
    const under = (x: number, z: number): V => [e * x, wingAt(x) - 0.06, z];
    // Cabin posts, and the long struts out to the wing.
    for (const [foot, top] of [[-0.5, -0.25], [1.3, 0.85], [-0.5, 0.85]]) s.tube([gun(foot), under(0.62, top)], [0.024, 0.024], ALLOY, 8);
    for (const [foot, top] of [[-0.35, -0.1], [1.15, 0.75]]) s.tube([gun(foot), under(2.9, top)], [[0.022, 0.05], [0.022, 0.05]], ALLOY, 8);
    // A float under each tip, just touching the river.
    const x = 4.15;
    s.tube([[e * x, 0.0, -0.75], [e * x, -0.04, -0.2], [e * x, -0.04, 0.6], [e * x, 0.07, 1.15]], [[0.05, 0.05], [0.17, 0.15], [0.19, 0.17], [0.05, 0.05]], p.strake, 14);
    s.tube([[e * x, 0.135, -0.45], [e * x, 0.14, 0.8]], [[0.05, 0.012], [0.05, 0.012]], p.band, 8);
    for (const z of [0, 0.6]) s.tube([[e * x, 0.08, z], under(x, z)], [[0.018, 0.04], [0.018, 0.04]], ALLOY, 8);
    s.bar([e * x, 0.15, 0], under(x, 0.6), 0.012, 0.012, ALLOY);
    // Ailerons, and a light at the tip: red to port, green to starboard.
    s.box([e * 3.5, wingAt(3.5) + 0.028, MID - 0.55], [1.5, 0.012, 0.03], DARK, [0, 0, e * 0.045]);
    s.ball([e * (SPAN - 0.08), wingAt(SPAN), MID + 0.3], 0.05, e > 0 ? '#ff4b3a' : '#37d67a');
    // Struts of the tail.
    s.tube([[e * 0.5, lines(0.02).top, -3.85], [e * 0.95, 2.1, -4.3]], [0.02, 0.02], ALLOY, 8);
  }
  // The engine on its pylon.
  s.tube([[0, HIGH + 0.05, MID + 0.1], [0, 2.8, MID + 0.15]], [[0.07, 0.42], [0.06, 0.36]], p.strake, 12);
  s.tube([[0, 2.98, -0.75], [0, 2.98, -0.35], [0, 2.98, 0.35], [0, 2.98, 1.0], [0, 2.98, 1.24]], [0.06, 0.2, 0.31, 0.32, 0.24], p.cowl, 20);
  s.tube([[0, 2.98, 0.86], [0, 2.98, 0.94]], [0.328, 0.328], p.stripe, 20, 0);
  s.rod([0, 2.98, 1.27], [0, 2.98, 1.36], 0.17, 0.12, DARK, 16);
  for (const e of [-1, 1]) s.tube([[e * 0.27, 2.84, 0.75], [e * 0.37, 2.8, 0.45], [e * 0.37, 2.8, 0.1]], [0.04, 0.04, 0.045], '#6b5a4c', 9);
  // Tailplane on top of the fin; the rudder behind it is the `engine` part, since it steers.
  const tail = (x: number): V => [x, 2.14, -4.3];
  foil(s, -1, 1, 1.75, 0.85, 0.055, tail, p.canopy);
  s.tube([[0, 0.3, -3.97], [0, 1.2, -4.0], [0, 2.12, -4.06]], [[0.035, 0.1], [0.03, 0.12], [0.03, 0.2]], p.strake, 12);

  const screw = new Solid();
  screw.tube([[0, 0, -0.08], [0, 0, 0.05], [0, 0, 0.2]], [0.13, 0.12, 0.03], p.stripe, 16);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    const out = (r: number): V => [Math.cos(a) * r, Math.sin(a) * r, 0];
    screw.tube([out(0.08), out(0.4), out(0.72)], [0.035, 0.06, 0.045], DARK, 8);
    screw.tube([out(0.73), out(0.82)], [0.045, 0.035], '#f2b824', 8);
  }
  const prop = new THREE.Group();
  prop.name = AIRSCREW;
  prop.position.set(...HUB);
  prop.add(screw.mesh());
  const g = new THREE.Group();
  g.add(s.mesh(), prop);
  return g;
}

/** Air rudder and water rudder on one hinge, with the tiller. Its origin is the hinge, at the transom. */
export function rudder(p: BoatPaint, o: BoatOptions): THREE.Object3D {
  const s = new Solid();
  const plate = (pts: [y: number, z0: number, z1: number][], color: string, w: number) => {
    for (let i = 1; i < pts.length; i++) {
      const [[y0, a0, b0], [y1, a1, b1]] = [pts[i - 1], pts[i]];
      s.tube([[0, y0, (a0 + b0) / 2], [0, y1, (a1 + b1) / 2]], [[w, (a0 - b0) / 2], [w, (a1 - b1) / 2]], color, 14, 0.4);
    }
  };
  plate([[0.05, -0.02, -0.4], [0.7, -0.03, -0.72], [1.35, -0.06, -0.74]], p.strake, 0.035);
  plate([[1.35, -0.06, -0.74], [1.7, -0.1, -0.68]], p.band, 0.036);
  plate([[-0.75, -0.06, -0.3], [-0.05, -0.02, -0.3]], ALLOY, 0.016);
  const reach = tillerOf(o);
  s.tube([[0, 0.16, 0.02], [0.02, 0.24, 0.45], [0.05, 0.27, reach]], [0.024, 0.02, 0.018], DARK, 8);
  const g = new THREE.Group();
  g.add(s.mesh());
  return g;
}
