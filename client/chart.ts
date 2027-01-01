import { CANALS, QUAY, RIPAS } from '../shared/islands';
import { OFFICES, ROAD } from '../shared/city';
import { BANK, ISLES } from '../shared/shore';
import { VILLAGE_MANIFEST, footprint } from '../shared/villageManifest';

// The chart under both maps: what never moves, as shapes in metres, so it is as sharp however far one
// zooms in; and the view of the phone's map, moved with fingers, mouse or wheel.

type Ring = readonly (readonly [number, number])[];
const path = (rings: Ring[]): Path2D => {
  const p = new Path2D();
  for (const ring of rings) {
    ring.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)));
    p.closePath();
  }
  return p;
};
const box = (x0: number, z0: number, x1: number, z1: number): Ring => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

const layers = () => {
  const plan = (bridges: boolean): Ring[] => VILLAGE_MANIFEST.instances.filter((m) => /bridge|gangway|tambing/.test(m.model) === bridges).map((m) => {
    const f = footprint(m.model, m.x, m.z, m.yaw);
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [f.x + i * f.hx * f.cos + j * f.hz * f.sin, f.z - i * f.hx * f.sin + j * f.hz * f.cos] as const);
  });
  return {
    river: path([BANK, ...CANALS.map((w) => box(w.x1, w.z0, QUAY.x + 1, w.z1))]),
    isles: path(ISLES),
    city: path([box(QUAY.back - 200, QUAY.z0, QUAY.x, QUAY.z1)]),
    cuts: path(CANALS.map((w) => box(w.x1, w.z0, QUAY.x + 1, w.z1))),
    road: path([box(ROAD.x1, -200, ROAD.x0, ROAD.z1)]),
    offices: path(OFFICES.map(([x, z, w, d]) => box(x - w / 2, z - d / 2, x + w / 2, z + d / 2))),
    walks: path(plan(true)),
    houses: path(plan(false)),
  };
};
let made: ReturnType<typeof layers> | null = null;

const [LAND, WATER, SAND] = ['#6f9460', '#1f5273', '#d8c48d'];
/** Draw it with the canvas already set to metres; `k` is how many units of the screen a metre is. */
export function drawChart(c: CanvasRenderingContext2D, k: number): void {
  const { river, isles, city, cuts, road, offices, walks, houses } = (made ??= layers());
  const fill = (p: Path2D, color: string) => {
    c.fillStyle = color;
    c.fill(p);
  };
  c.lineWidth = Math.max(3, 1.6 / k);
  c.lineJoin = 'round';
  c.strokeStyle = SAND;
  c.stroke(river);
  fill(river, WATER);
  c.stroke(isles);
  fill(isles, LAND);
  fill(city, '#98a67c');
  fill(cuts, WATER);
  fill(road, '#5b6168');
  fill(offices, '#cfc8b4');
  c.strokeStyle = 'rgba(240, 232, 212, 0.85)';
  c.lineWidth = Math.max(6, 3 / k);
  c.beginPath();
  c.moveTo(RIPAS.x, RIPAS.pylonZ - RIPAS.half);
  c.lineTo(RIPAS.x, RIPAS.pylonZ + RIPAS.half);
  c.stroke();
  fill(walks, '#d9b27c');
  fill(houses, '#e6eef2');
  if (k < 1.2) return;
  c.strokeStyle = '#7d8f9a';
  c.lineWidth = 1 / k;
  c.stroke(houses);
}
export { LAND };

/** What the phone's map shows at its widest, metres from the middle: the river from end to end and the city's edge. */
export const WHOLE = { x: 300, z: -32, reach: 845 };
const CLOSEST = 14;
export const view = { x: WHOLE.x, z: WHOLE.z, zoom: 1 };
/** Zoom by `times` about a spot of the world, which stays where it is on the screen. */
export function zoomAt(times: number, x = view.x, z = view.z): void {
  const zoom = Math.max(1, Math.min(CLOSEST, view.zoom * times));
  const kept = view.zoom / zoom;
  lookAt(x + (view.x - x) * kept, z + (view.z - z) * kept, zoom);
}
export function lookAt(x: number, z: number, zoom = view.zoom): void {
  const slack = WHOLE.reach * (1 - 1 / zoom);
  const into = (v: number, mid: number) => Math.max(mid - slack, Math.min(mid + slack, v));
  Object.assign(view, { x: into(x, WHOLE.x), z: into(z, WHOLE.z), zoom });
}

/** Drag to move, two fingers or the wheel to zoom; a touch that stays put is a tap. `world` says where on
 * the river a spot of the page is. */
export function handleMap(cv: HTMLElement, world: (e: { clientX: number; clientY: number }) => [number, number], tapped: (e: PointerEvent) => void, moved: () => void): void {
  const held = new Map<number, { clientX: number; clientY: number }>();
  let went = 0;
  const middle = () => {
    const all = [...held.values()];
    const at = (k: 'clientX' | 'clientY') => all.reduce((n, p) => n + p[k], 0) / all.length;
    const spot = { clientX: at('clientX'), clientY: at('clientY') };
    return { spot, spread: all.length > 1 ? Math.hypot(all[0].clientX - all[1].clientX, all[0].clientY - all[1].clientY) : 0 };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (!held.size) went = 0;
    held.set(e.pointerId, e);
    if (held.size > 1) went = 99; // no tap
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    const last = held.get(e.pointerId);
    if (!last) return;
    went += Math.hypot(e.clientX - last.clientX, e.clientY - last.clientY);
    if (went < 8) return; // a finger is never quite still
    const was = middle();
    const from = world(was.spot);
    held.set(e.pointerId, e);
    const now = middle();
    if (was.spread && now.spread) zoomAt(now.spread / was.spread, ...from);
    const to = world(now.spot);
    lookAt(view.x + from[0] - to[0], view.z + from[1] - to[1]);
    moved();
  });
  const lift = (e: PointerEvent) => {
    if (!held.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && went < 8 && !held.size) tapped(e);
  };
  cv.addEventListener('pointerup', lift);
  cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), ...world(e));
    moved();
  }, { passive: false });
}
