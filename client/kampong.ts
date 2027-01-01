import * as THREE from 'three';
import { DECK_Y } from '../shared/prefabs';
import { HOME, STREET } from '../shared/home';
import { plotAt, streetEnd, type Company } from '../shared/kampong';
import { PLANS } from '../shared/places';
import { marked, type Patch } from './boatModel';
import { newKit, raise, settle, sign } from './city';
import { guests } from './guests';
import { floors, lamps, putUp, rail, type Paint } from './places';
import { Solid, type V } from './solid';

// The player's own village (shared/kampong.ts): the walkway from their deck with its gate, whatever they have had built, in their
// colours, and their design on flags, boards and walls. Built afresh when any of it changes; the design is one mesh.

const F = DECK_Y;
const DARK = '#6b4a31';
/** The walls' boards are a little lighter and darker by turns. */
const paintOf = ({ wall, roof }: Company): Paint => ({
  wall: [0, 0.05, -0.05, 0.1].map((d) => '#' + new THREE.Color(wall).lerp(new THREE.Color(d < 0 ? '#6b4a31' : '#ffffff'), Math.abs(d) * 1.6).getHexString()),
  roof, trim: '#2f8f8a', cloth: [roof, '#f5ead2'],
});
/** A sheet of the design, `w` wide and `h` high round (x, y, z), to be read by whoever looks along -n. */
const sheet = (m: THREE.Matrix4, [x, y, z]: V, w: number, h: number, [nx, nz]: [number, number], wave = 0): Patch => ({
  n: wave ? 8 : 1, m: 1,
  at: (u, v) => {
    const out = Math.sin(u * 7) * wave * u;
    return new THREE.Vector3(x + nz * (u - 0.5) * w + nx * out, y + (0.5 - v) * h, z - nx * (u - 0.5) * w + nz * out).applyMatrix4(m).toArray();
  },
});

/** What flies at the stern of a boat of the player's: their design, or a plain pennant in the village's colour until there is one. */
export function companyFlag(drawing: string, color: string): THREE.Group {
  const g = new THREE.Group();
  g.name = 'company';
  const s = new Solid();
  s.rod([0.5, 0.4, -3.1], [0.5, 2.5, -3.1], 0.025, 0.018, '#e9e6dc', 6);
  const patch = sheet(new THREE.Matrix4(), [0.5, 2.15, -3.6], 1, 0.66, [1, 0], 0.08);
  if (!drawing) s.sheet(8, 1, (i, j) => patch.at(i / 8, j), color);
  g.add(s.mesh(), ...(drawing ? marked(drawing, [patch]) : []));
  return g;
}

export interface Kampong { show(c: Company | null, name: string): void }
export function makeKampong(scene: THREE.Scene): Kampong {
  let root: THREE.Group | null = null;
  let shown = '';
  return {
    show(c, name) {
      const now = JSON.stringify(c && [c.plots, c.wall, c.roof, c.drawing, c.marks, name]);
      if (now === shown) return;
      shown = now;
      root?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const { map } = o.material as THREE.MeshStandardMaterial;
        if (map) map.dispose(), (o.material as THREE.Material).dispose();
      });
      root?.removeFromParent();
      root = null;
      guests.own = [];
      if (!c) return;
      const k = newKit();
      root = k.root;
      const patches: Patch[] = [];
      const has = (key: Company['marks'][number]) => !!c.drawing && c.marks.includes(key);

      // The walkway, in the house's own axes.
      const home = new THREE.Matrix4().makeRotationY(HOME.yaw).setPosition(HOME.x, 0, HOME.z);
      const kit = newKit(root);
      const [end, mid] = [streetEnd(c), (STREET.v0 + STREET.v1) / 2];
      floors(kit, [[6.9, end, STREET.v0, STREET.v1]]);
      for (const [side, v] of [STREET.v0 + 0.12, STREET.v1 - 0.12].entries()) {
        let from = 7;
        c.plots.forEach((p, i) => {
          if (!p || i % 2 !== side) return;
          const u = 32 + 18 * (i >> 1);
          rail(kit, [from, v], [u - 1.2, v]);
          from = u + 1.2;
        });
        rail(kit, [from, v], [end - 0.12, v]);
      }
      rail(kit, [end - 0.12, STREET.v0 + 0.12], [end - 0.12, STREET.v1 - 0.12]);
      for (let u = 20; u < end - 4; u += 9) {
        kit.solid.rod([u, F, STREET.v1 - 0.12], [u, F + 2.6, STREET.v1 - 0.12], 0.05, 0.05, DARK, 6);
        kit.lamp.ball([u, F + 2.7, STREET.v1 - 0.12], 0.15, '#ffe2a6', [1, 1, 1], 6);
      }
      // The gate, with the village's name to both sides and the design above it.
      const gate = 9;
      for (const v of [STREET.v0 + 0.14, STREET.v1 - 0.14]) kit.wood.box([gate, F + 1.6, v], [0.24, 3.2, 0.24], DARK);
      kit.wood.box([gate, F + 3.15, mid], [0.26, 0.2, 3.4], DARK);
      kit.solid.box([gate, F + 2.72, mid], [0.14, 0.62, 2.6], '#f7eed8');
      for (const e of [-1, 1]) kit.roof.quad([gate + e * 0.8, F + 3.2, mid - 2], [gate + e * 0.8, F + 3.2, mid + 2], [gate, F + 3.75, mid + 2], [gate, F + 3.75, mid - 2], c.roof, true);
      if (has('gate')) for (const e of [-1, 1]) {
        kit.solid.box([gate, F + 4.5, mid], [0.08, 1.4, 2.1], '#f7eed8');
        patches.push(sheet(home, [gate + e * 0.06, F + 4.5, mid], 1.95, 1.3, [e, 0]));
      }
      if (end > STREET.stub) lamps(kit, [gate, F + 3, STREET.v1 - 0.2], [20, F + 2.7, STREET.v1 - 0.2]);
      settle(k, kit, home);
      for (const e of [-1, 1]) {
        const at = new THREE.Vector3(gate + e * 0.09, F + 2.72, mid).applyMatrix4(home);
        sign(root, name ? `KG ${name.toUpperCase()}` : 'KAMPUNG SAYA', at.toArray(), 2.4, 0.42, HOME.yaw + (e * Math.PI) / 2, '#21405c');
      }

      const paint = paintOf(c);
      c.plots.forEach((kind, i) => {
        if (!kind) return;
        const at = plotAt(i);
        const m = putUp(k, { kind, ...at }, paint, i, guests.own);
        if (kind === 'mosque') return; // its own colours, and nothing hung on it
        const [x0, x1, z0, z1] = PLANS[kind].solids[0];
        const own = newKit(root!);
        if (has('flag')) {
          const [, right, near] = PLANS[kind].decks[1];
          own.solid.rod([right - 0.3, F, near + 0.3], [right - 0.3, F + 5.4, near + 0.3], 0.05, 0.035, '#e9e6dc', 6);
          patches.push(sheet(m, [right + 0.62, F + 4.7, near + 0.3], 1.8, 1.2, [0, 1], 0.12));
        }
        if (has('sign')) { // a board over the way in
          own.solid.box([0, F + 3.55, 3.95], [2.5, 1.35, 0.1], '#f7eed8');
          for (const e of [-1.35, 1.35]) own.wood.box([e, F + 2.1, 3.95], [0.16, 4.2, 0.16], DARK);
          for (const e of [-1, 1]) patches.push(sheet(m, [0, F + 3.55, 3.95 + e * 0.07], 1.9, 1.25, [0, e]));
        }
        if (has('wall')) for (const e of [-1, 1]) { // a big board on each side wall, clear of its window frames
          const at = (out: number): V => [e < 0 ? x0 - out : x1 + out, F + (kind === 'homestay' ? 4.35 : 1.6), (z0 + z1) / 2];
          own.solid.box(at(0.28), [0.08, 1.75, 2.55], '#f7eed8');
          patches.push(sheet(m, at(0.34), 2.4, 1.6, [e, 0]));
        }
        settle(k, own, m);
      });
      raise(k, scene);
      const [design] = c.drawing ? marked(c.drawing, patches) : [];
      if (design) {
        design.castShadow = true;
        root.add(design);
      }
    },
  };
}
