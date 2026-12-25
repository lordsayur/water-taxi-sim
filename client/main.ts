import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import villageUrl from './assets/world/village.glb?url';
import { createWake, emitWake, waterAt, type Wake } from '../shared/waves';
import { ISLANDS, RIPAS, WORLD_CENTER, WORLD_RADIUS, containBoat } from '../shared/islands';
import {
  BOAT,
  createBoat,
  collidePillars,
  collideWalls,
  floaterSpec,
  horizontalSpeed,
  pushAside,
  stepBody,
  stepBoat,
  type Body,
  type FloaterSpec,
} from '../shared/boat';
import { DEBRIS_COUNT, DEBRIS_TYPES, type DebrisType } from '../shared/debris';
import { DOCK_MAX_SPEED, approach, berthPoint, dockedAt, holdStair } from '../shared/docks';
import { ON_STAIR, WAIT_TIMEOUT, board, choices, createGame, seatsFree, quoteFor, stepGame, transferProgress, villageWalk, type Customer, type DockLayout, type GameEvent, type GameState } from '../shared/game';
import { buildOceanScene, attachOrbit, orbitCamera, type Graphics } from './ocean';
import { DECK_Y, type Collider, type Wall, type WorldStair } from './prefabs';
import { HELM, LIVERIES, SEATS, buildBoat, lines } from './boatModel';
import { buildPerson, type Look, type Person } from './people';
import { addLandmarks } from './landmarks';
import { VILLAGE_MANIFEST, archLift, villageCollision } from '../shared/villageManifest';
import { villageDocks, villageLayouts } from '../shared/villageManifest';
import { addMoored, prepareVillage } from './villageScene';
import { SERVER, connect, type Net } from './net';
import type { SpawnPose } from '../shared/world';
import { INPUT_HZ, SNAPSHOT_HZ, unpackBoat, type WireSnapshot } from '../shared/net';
import { Predictor, sample, type Pose } from '../shared/predict';

const STEP = 1 / 120;

const canvas = document.getElementById('app') as HTMLCanvasElement;
canvas.style.touchAction = 'none';

// Scene + ocean + sky + lights, shared with the Storybook stories (client/ocean.ts).
const {
  renderer,
  scene,
  camera,
  update: updateOcean,
  wake,
  resize: resizeOcean,
  render,
  invalidateShadows,
  compile,
  setGraphics,
} = buildOceanScene(canvas);

const pillarColliders: Collider[] = [];
const stairWalls: Wall[] = [];
const stairs: (WorldStair | null)[] = [];

const boat = createBoat([0, 0, 0]);
const boatGroup = new THREE.Group();
// The player's boat is assembled from parts (client/boatModel.ts), so a fit-out screen only
// has to call `taxi.fit(...)` / `taxi.repaint(...)`. Physics never looks at it.
const taxi = buildBoat();
let engineAngle = 0;
boatGroup.add(taxi.root, makeDriver());

scene.add(boatGroup);

// The village is one baked organism (client/assets/world/village.glb): dressed, batched and
// drawn in one piece, while the manifest drives collision and the customer walks.
async function loadVillage(): Promise<void> {
  const village = await new GLTFLoader().loadAsync(villageUrl);
  prepareVillage(village.scene);
  scene.add(village.scene);
  invalidateShadows();
}
addLandmarks(scene);
const floatMoored = addMoored(scene);
buildCollision();

// The boatman, sitting at the stern with a hand on the tiller (boat local -z).
function makeDriver(): THREE.Object3D {
  const { root } = buildPerson('boatman', '#e8e4da', { sit: true });
  root.position.set(...HELM);
  return root;
}

// Buildings, bridges and the Tambing come from the baked village
// (client/village.manifest.json, from assets/blender/organisms/village_<i>.blend),
// instantiated by client/villageScene.ts -- the same code the Storybook village
// story uses, so the two can never disagree. Its pillar colliders are what the
// boat bumps; the boat slips between them. Each Tambing's stair is the
// loading/unloading area: its inclined rectangle is a wall the boat noses up to,
// and its low end is the tie-up point.
// Every dock in the world, in the same order the layouts and stairs are built,
// so dock index i names the same Tambing everywhere.
const docks = villageDocks();

function buildCollision(): void {
  const built = villageCollision();
  pillarColliders.push(...built.colliders);
  stairWalls.push(...built.walls);
  stairs.push(...built.stairs);
}

interface Debris {
  type: DebrisType;
  spec: FloaterSpec;
  body: Body;
  mesh: THREE.Mesh;
}
const debris: Debris[] = [];
for (let i = 0; i < DEBRIS_COUNT; i++) {
  const type = DEBRIS_TYPES[i % DEBRIS_TYPES.length];
  const geo =
    type.shape === 'cylinder'
      ? new THREE.CylinderGeometry(type.dims[0] / 2, type.dims[0] / 2, type.dims[2], 10).rotateX(Math.PI / 2)
      : type.shape === 'sphere'
        ? new THREE.SphereGeometry(type.dims[0] / 2, 10, 8)
        : new THREE.BoxGeometry(type.dims[0], type.dims[1], type.dims[2]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: type.color, roughness: 0.9 }));
  mesh.renderOrder = 0;
  scene.add(mesh);
  debris.push({
    type,
    spec: floaterSpec(type.dims, type.density),
    body: createBoat([(Math.random() - 0.5) * 50, 0, 6 + Math.random() * 70], Math.random() * Math.PI * 2),
    mesh,
  });
}

// Passengers stand and walk on the Tambing and the walkways, then sit on the thwarts. Each
// has both figures; aboard, they are parented to the boat so they heave with the hull.
interface Rider {
  root: THREE.Group;
  stand: Person;
  sit: Person;
}
const passengers = new Map<number, Rider>();
function sitDown(r: Rider, seated: boolean): void {
  r.stand.root.visible = !seated;
  r.sit.root.visible = seated;
}

// Beacons: tall light columns on the stair foot, where the bow has to go, yellow at each destination aboard, green where
// someone waits. Tall enough to see across the river; pooled and grown on demand.
const beaconGeo = new THREE.CylinderGeometry(0.5, 0.5, 90, 12, 1, true);
const beaconMats = [0xffd24a, 0x6ee27a].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
const beacons: THREE.Mesh[] = [];
function placeBeacons(list: { dock: number; kind: 0 | 1 }[]) {
  while (beacons.length < list.length) {
    const m = new THREE.Mesh(beaconGeo, beaconMats[0]);
    m.renderOrder = 1;
    scene.add(m);
    beacons.push(m);
  }
  beacons.forEach((m, i) => {
    m.visible = i < list.length;
    if (!m.visible) return;
    const s = onStair(list[i].dock, 0);
    m.material = beaconMats[list[i].kind];
    m.position.set(s.x, 45, s.z);
  });
}

// A customer's walk is point-to-point in the village: arriving walks a building
// to the Tambing wait spot; departing walks the wait spot back to a building.
// Boarding/unloading walk the stair between the wait spot and a boat seat.
function layoutOf(dock: number): DockLayout {
  return layouts[dock] ?? { wait: [docks[dock].pos[0], docks[dock].pos[2]], buildings: [] };
}

function toVec([x, z]: [number, number], y: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z);
}

function waitPoint(dock: number): THREE.Vector3 {
  return toVec(layoutOf(dock).wait, DECK_Y);
}

// The world-space nodes of a customer's current walk. Village legs follow the
// building's bridge path so the walk stays on the bridges; stair legs run the
// wait spot, the steps, over the bow and down to the customer's seat.
function walkNodes(customer: Customer): THREE.Vector3[] {
  switch (customer.phase) {
    case 'arriving':
      return villageWalk(layoutOf(customer.from), customer.building, true).map((p) => toVec(p, DECK_Y));
    case 'departing':
      return villageWalk(layoutOf(customer.legDock), customer.legBuilding, false).map((p) => toVec(p, DECK_Y));
    case 'boarding':
      return stairWalk(customer);
    case 'unloading':
      return stairWalk(customer).reverse();
    default:
      return [waitPoint(customer.from)];
  }
}

// A point on a dock's stair at height y above the water.
function onStair(dock: number, y: number): THREE.Vector3 {
  const s = stairs[dock];
  if (!s) return new THREE.Vector3(docks[dock].pos[0], y, docks[dock].pos[2]);
  const k = y / s.hiY;
  return new THREE.Vector3(s.lo[0] + (s.hi[0] - s.lo[0]) * k, y, s.lo[1] + (s.hi[1] - s.lo[1]) * k);
}

// From the Tambing deck down the steps, onto the foredeck and to the seat. The boat's end
// follows the hull, so nobody walks on air while she heaves.
const [stem, coaming] = [lines(0.97), lines(0.78)];
function stairWalk(c: Customer): THREE.Vector3[] {
  const [sx, , sz] = SEATS[c.seat];
  const aboard = [[0, stem.top, stem.z], [0, coaming.top, coaming.z], [sx, -0.2, sz]].map(([x, y, z]) =>
    new THREE.Vector3(x, y, z).applyQuaternion(boatGroup.quaternion).add(boatGroup.position));
  return [waitPoint(c.legDock), onStair(c.legDock, stem.top), ...aboard];
}

// Put a customer's character where it should be at `now`: a walk along its
// node list (a bridge polyline, or the stair plus a boat seat), weighted by
// segment length so the speed reads even, with a light bob.
function placeCustomer(rider: Rider, customer: Customer, now: number) {
  const p = transferProgress(customer, now);
  if (customer.phase === 'unloading' && p === 0) return seatDown(rider, customer); // waiting their turn to get off
  const obj = rider.root;
  if (obj.parent !== scene) scene.add(obj);
  sitDown(rider, false);
  const path = walkNodes(customer);

  // A standing customer (waiting) has a single-node path: place them there, fanned
// out along the Tambing deck so a queue reads as distinct people, not a stack.
  if (path.length < 2) {
    const stand = path[0];
    const spread = ((customer.id % 5) - 2) * 1.1;
    const yaw = docks[customer.from].yaw;
    obj.position.set(stand.x + Math.cos(yaw) * spread, stand.y, stand.z - Math.sin(yaw) * spread);
    obj.rotation.y = yaw;
    rider.stand.stride(null);
    return;
  }

  // Cumulative lengths for even pacing across uneven segments.
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const d = path[i].distanceTo(path[i - 1]);
    seg.push(d);
    total += d;
  }
  let target = p * total;
  // Over the bow: the boat's part and the stair's part each take their set share of the time,
  // so feet touch the stair at ON_STAIR whichever seat they came from.
  if (customer.phase === 'boarding' || customer.phase === 'unloading') {
    const off = customer.phase === 'unloading';
    const k = off ? ON_STAIR : 1 - ON_STAIR;
    const first = off ? total - seg[seg.length - 1] : seg[0];
    target = p < k ? (p / k) * first : first + ((p - k) / (1 - k)) * (total - first);
  }
  let acc = 0;
  let i = 0;
  while (i < seg.length - 1 && acc + seg[i] < target) {
    acc += seg[i];
    i++;
  }
  const t = seg[i] > 1e-6 ? (target - acc) / seg[i] : 0;
  obj.position.lerpVectors(path[i], path[i + 1], Math.max(0, Math.min(1, t)));
  // Village legs climb an arch bridge: height comes from where they stand.
  if (customer.phase === 'arriving' || customer.phase === 'departing') obj.position.y += archLift(obj.position.x, obj.position.z);
  rider.stand.stride(p > 0 ? target : null);
  const toward = path[Math.min(i + 1, path.length - 1)];
  obj.rotation.y = Math.atan2(toward.x - obj.position.x, toward.z - obj.position.z);
}

// A customer: a man or a woman from the village in their own colour of baju, so a crowd
// reads as distinct people.
function makeCustomer(customer: Customer): Rider {
  const look: Look = customer.id % 2 ? 'woman' : 'man';
  const shirt = new THREE.Color().setHSL(customer.shirt, 0.5, 0.42);
  const [stand, sit] = [buildPerson(look, shirt, { seed: customer.id }), buildPerson(look, shirt, { seed: customer.id, sit: true })];
  const root = new THREE.Group();
  root.add(stand.root, sit.root);
  return { root, stand, sit };
}

function recycleFar() {
  for (const d of debris) {
    const dx = d.body.pos[0] - boat.pos[0];
    const dz = d.body.pos[2] - boat.pos[2];
    if (Math.hypot(dx, dz) <= 90) continue;
    const yaw = Math.random() * Math.PI * 2;
    d.body.pos = [
      boat.pos[0] + (Math.random() - 0.5) * 60,
      d.spec.offset,
      boat.pos[2] + 40 + Math.random() * 40,
    ];
    d.body.vel = [0, 0, 0];
    d.body.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    d.body.omega = [0, 0, 0];
  }
}

// Input stays off while the name prompt is up, so typing a name does not drive
// the boat.
let promptOpen = true;
const held = new Set<string>();
addEventListener('keydown', (e) => { if (!promptOpen) held.add(e.code); });
addEventListener('keyup', (e) => held.delete(e.code));

// Touch devices get two sliders instead of a keyboard: a vertical throttle on
// the left and a horizontal steer on the right, each normalised to [-1, 1] and
// blended into the throttle/steer the frame loop already computes.
const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
const touchInput = { throttle: 0, steer: 0 };
const DEADZONE = 0.12;
if (isTouch) {
  document.body.classList.add('touch');

  // Generic one-axis slider: thumb travels along `axis`, sets `value` to the
  // normalised position in [-1, 1]. Returns without event handlers if absent.
  const slider = (id: string, axis: 'x' | 'y'): void => {
    const track = document.getElementById(id);
    if (!track) return;
    const knob = track.querySelector<HTMLElement>('.knob')!;
    let pointer: number | null = null;

    const update = (e: PointerEvent) => {
      const rect = track.getBoundingClientRect();
      const half = axis === 'x' ? rect.width / 2 : rect.height / 2;
      const knobHalf = axis === 'x' ? knob.offsetWidth / 2 : knob.offsetHeight / 2;
      const max = half - knobHalf;
      const center = axis === 'x' ? rect.left + half : rect.top + half;
      let d = (axis === 'x' ? e.clientX - center : e.clientY - center);
      d = Math.max(-max, Math.min(max, d));
      let v = d / max;
      if (Math.abs(v) < DEADZONE) v = 0;
      // Vertical: screen y is down, so throttle up is negative y.
      touchInput[id === 'throttle' ? 'throttle' : 'steer'] = axis === 'x' ? v : -v;
      knob.style.transform = axis === 'x' ? `translateX(${d}px)` : `translateY(${d}px)`;
    };
    const release = () => {
      pointer = null;
      knob.style.transform = '';
      if (id === 'throttle') touchInput.throttle = 0;
      else touchInput.steer = 0;
    };

    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pointer = e.pointerId;
      track.setPointerCapture(e.pointerId);
      update(e);
    });
    track.addEventListener('pointermove', (e) => {
      if (e.pointerId === pointer) update(e);
    });
    track.addEventListener('pointerup', release);
    track.addEventListener('pointercancel', release);
    track.addEventListener('lostpointercapture', release);
    track.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  slider('throttle', 'y');
  slider('steer', 'x');
}

const layouts = villageLayouts();
const game: GameState = createGame(docks, layouts, 0);
const hud = {
  name: document.getElementById('hud-name'),
  score: document.getElementById('hud-score'),
  delivered: document.getElementById('hud-delivered'),
  time: document.getElementById('hud-time'),
  objective: document.getElementById('hud-objective'),
  prompt: document.getElementById('hud-prompt'),
  speed: document.getElementById('hud-speed-value'),
  guide: document.getElementById('guide'),
  guideArrow: document.getElementById('guide-arrow'),
  guideText: document.getElementById('guide-text'),
};
let lastHud = '';
const camDir = new THREE.Vector3();

// A settled passenger: parented to the boat, so they heave with the hull, facing the bow
// (+z), the direction the hull travels.
function seatDown(rider: Rider, c: Customer) {
  if (rider.root.parent !== boatGroup) boatGroup.add(rider.root);
  sitDown(rider, true);
  rider.root.position.set(...SEATS[c.seat]);
  rider.root.rotation.y = 0;
}

function syncPassengers() {
  const live = new Set<number>([...game.waiting, ...game.moving, ...game.aboard].map((c) => c.id));
  for (const [id, rider] of passengers) {
    if (!live.has(id)) {
      rider.root.removeFromParent();
      rider.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      passengers.delete(id);
    }
  }

  const ensure = (c: Customer): Rider => {
    let rider = passengers.get(c.id);
    if (!rider) passengers.set(c.id, (rider = makeCustomer(c)));
    return rider;
  };

  // Everyone not settled on the boat is somewhere in the world: standing at the
  // Tambing or walking a village/stair path. Parented to the scene so paths stay
  // straight.
  for (const c of [...game.waiting, ...game.moving]) placeCustomer(ensure(c), c, game.elapsed);
  for (const c of game.aboard) seatDown(ensure(c), c);

  const g = goals();
  placeBeacons([...[...g.deliver].map((dock) => ({ dock, kind: 0 as const })), ...[...g.pickup].filter((d) => !g.deliver.has(d)).map((dock) => ({ dock, kind: 1 as const }))]);
}

// Where to go: docks a passenger aboard wants (deliver) and docks with someone
// waiting (pickup). Drives the beacons, the guide arrow and both maps.
function goals(): { deliver: Set<number>; pickup: Set<number> } {
  return { deliver: new Set(game.aboard.map((c) => c.to)), pickup: new Set(game.waiting.map((c) => c.from)) };
}

// Maps: x right and z down like the scene seen from above. The minimap can rotate
// so the boat's bow points up (centred on the boat, zoomed in); the big map is the
// whole world, north up, with names.
const mini = document.getElementById('minimap') as HTMLCanvasElement | null;
const bigMap = document.getElementById('bigmap');
const bigCanvas = document.getElementById('bigmap-canvas') as HTMLCanvasElement | null;
const ROT_KEY = 'water-taxi:maprot';
let mapRotates = localStorage.getItem(ROT_KEY) === '1';
const MINI_ZOOM = 2.6;
function drawMap(cv: HTMLCanvasElement | null, big: boolean) {
  const c = cv?.getContext('2d');
  if (!cv || !c) return;
  const half = cv.width / 2;
  const rotate = !big && mapRotates;
  const zoom = rotate ? MINI_ZOOM : 1;
  const k = (half / WORLD_RADIUS) * zoom;
  const [bx0, bz0] = [boat.pos[0], boat.pos[2]];
  const [cx, cz] = rotate ? [bx0, bz0] : WORLD_CENTER;
  const yaw = Math.atan2(2 * (boat.q[3] * boat.q[1] + boat.q[0] * boat.q[2]), 1 - 2 * (boat.q[1] * boat.q[1] + boat.q[0] * boat.q[0]));
  // Rotating the map by yaw + PI turns the bow to screen-up (see arrow below).
  const phi = rotate ? yaw + Math.PI : 0;
  const [cp, sp] = [Math.cos(phi), Math.sin(phi)];
  const at = (x: number, z: number): [number, number] => {
    const [dx, dz] = [(x - cx) * k, (z - cz) * k];
    return [half + dx * cp - dz * sp, half + dx * sp + dz * cp];
  };
  const dot = (x: number, z: number, r: number, color: string) => {
    const [px, py] = at(x, z);
    c.fillStyle = color;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
  };
  const ring = (x: number, z: number, r: number, color: string) => {
    const [px, py] = at(x, z);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.stroke();
  };
  c.clearRect(0, 0, cv.width, cv.height);
  if (big) {
    c.fillStyle = 'rgba(11, 27, 43, 0.85)';
    c.fillRect(0, 0, cv.width, cv.height);
  }
  // The RIPAS bridge, the river's biggest landmark.
  const [r0, r1] = [at(RIPAS.x, RIPAS.pylonZ - RIPAS.half), at(RIPAS.x, RIPAS.pylonZ + RIPAS.half)];
  c.strokeStyle = 'rgba(235, 228, 208, 0.75)';
  c.lineWidth = big ? 4 : 2.5;
  c.beginPath();
  c.moveTo(...r0);
  c.lineTo(...r1);
  c.stroke();
  dot(RIPAS.x, RIPAS.pylonZ, big ? 6 : 3, '#e3a92b');
  for (const i of ISLANDS) dot(i.x, i.z, Math.max(2, i.r * k), '#3f7a45');
  for (const m of VILLAGE_MANIFEST.instances) {
    const [px, py] = at(m.x, m.z);
    const bridge = /bridge|gangway/.test(m.model);
    const w = (bridge ? 1.4 : 2.4) * (big ? 1.8 : zoom);
    c.fillStyle = bridge ? 'rgba(222,190,140,0.85)' : 'rgba(170,200,220,0.95)';
    c.fillRect(px - w / 2, py - w / 2, w, w);
  }
  const g = goals();
  const [bx, by] = at(bx0, bz0);
  docks.forEach((d, i) => {
    const want = g.deliver.has(i);
    const wait = g.pickup.has(i);
    if (want) ring(d.pos[0], d.pos[2], big ? 11 : 7, '#ffd23f');
    else if (wait) ring(d.pos[0], d.pos[2], big ? 11 : 7, '#6ee27a');
    dot(d.pos[0], d.pos[2], big ? 5 : 3, want ? '#ffd23f' : wait ? '#6ee27a' : '#8fd3ff');
    const [px, py] = at(d.pos[0], d.pos[2]);
    const n = game.waiting.filter((w) => w.from === i).length;
    c.fillStyle = '#fff';
    c.font = big ? '600 14px system-ui' : '10px system-ui';
    if (n && !big) c.fillText(String(n), px + 5, py - 4);
    if (big) c.fillText(`${d.name}${n ? ` · ${n} waiting` : ''}`, px + 9, py + 5);
    if (big && want) {
      c.strokeStyle = 'rgba(255,210,63,0.6)';
      c.setLineDash([6, 6]);
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(px, py);
      c.stroke();
      c.setLineDash([]);
    }
  });
  for (const r of remoteBoats.values()) dot(r.pose.pos[0], r.pose.pos[2], big ? 4 : 2.5, '#ff8a5c');
  const a = rotate ? Math.PI : yaw;
  c.fillStyle = '#fff';
  c.beginPath();
  const s = big ? 1.6 : 1;
  c.moveTo(bx + Math.sin(a) * 6 * s, by + Math.cos(a) * 6 * s);
  c.lineTo(bx + Math.sin(a + 2.5) * 4 * s, by + Math.cos(a + 2.5) * 4 * s);
  c.lineTo(bx + Math.sin(a - 2.5) * 4 * s, by + Math.cos(a - 2.5) * 4 * s);
  c.fill();
}
let mapDrawn = 0;
function drawMinimap() {
  // A thousand dots on a 2D canvas: 15 times a second is plenty.
  const now = performance.now();
  if (now - mapDrawn < 66) return;
  mapDrawn = now;
  drawMap(mini, false);
  if (bigMap?.classList.contains('visible')) drawMap(bigCanvas, true);
}

const bnd = (sen: number) => `B$${(sen / 100).toFixed(2)}`;

// What is still missing for a landing at the Tambing close by (-1: none).
function landingHint(near: number): string {
  if (game.docked !== null) {
    const off = game.moving.some((c) => c.phase === 'unloading');
    return `At the stairs of ${docks[game.docked].name}${off ? ' · passengers getting off' : ''}`;
  }
  if (near < 0) return '';
  if (horizontalSpeed(boat) >= DOCK_MAX_SPEED) return 'Slow down to land';
  const a = approach(boat, docks[near]);
  if (a.off > Math.PI / 6) return 'Turn the bow to the stairs';
  return a.inFront ? 'Ease the bow up to the stairs' : 'Line the bow up with the stairs';
}

// Who to take: one button per customer waiting at this stair, with where they are going and
// the fare. Taps board them one by one until the seats run out; sailing off closes it.
const picker = document.getElementById('picker')!;
const pickerSeats = document.getElementById('picker-seats')!;
const pickerList = document.getElementById('picker-list')!;
let pickerKey = '';
function updatePicker() {
  const list = choices(game);
  const free = seatsFree(game);
  // Rebuilt only when it changes, so a tap never lands on a button being replaced.
  const key = list.length ? `${free}|${list.map((c) => c.id)}` : '';
  if (key === pickerKey) return;
  pickerKey = key;
  picker.hidden = !key;
  document.body.classList.toggle('picking', !!key);
  pickerSeats.textContent = free ? `${free} seat${free > 1 ? 's' : ''} free` : 'boat full';
  pickerList.replaceChildren(...list.map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.disabled = !free;
    const [to, fare] = [document.createElement('span'), document.createElement('b')];
    to.textContent = `${isTouch ? '' : `${i + 1}. `}${docks[c.to].name}`;
    fare.textContent = bnd(quoteFor(c, docks));
    b.append(to, fare);
    b.addEventListener('click', () => {
      board(game, c.id, t);
      canvas.focus();
    });
    return b;
  }));
}
addEventListener('keydown', (e) => {
  if (promptOpen || e.repeat || document.activeElement?.tagName === 'INPUT') return;
  const c = choices(game)[Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]) - 1];
  if (c) board(game, c.id, t);
});

function updateHud(prompt: string) {
  drawMinimap();
  updatePicker();
  if (!hud.score) return;
  const away = (i: number) => {
    const b = berthPoint(docks[i]);
    return Math.hypot(boat.pos[0] - b[0], boat.pos[2] - b[2]);
  };
  const nearest = (ids: number[]) => ids.reduce((a, b) => (away(b) < away(a) ? b : a));
  const metres = (i: number) => `${Math.max(10, Math.round(away(i) / 10) * 10)} m`;
  let objective = 'Cruise';
  let tgt = -1;
  if (game.aboard.length) {
    const to = nearest(game.aboard.map((c) => c.to));
    tgt = to;
    objective = `Deliver to ${docks[to].name} · ${metres(to)}`;
  } else if (game.waiting.length) {
    const from = nearest(game.waiting.map((c) => c.from));
    tgt = from;
    const oldest = Math.min(...game.waiting.filter((c) => c.from === from).map((c) => c.waitSince));
    objective = `Pick up at ${docks[from].name} · ${metres(from)} · leaves in ${Math.max(0, Math.ceil(WAIT_TIMEOUT - (t - oldest)))}s`;
  }
  if (!prompt) prompt = landingHint(docks.findIndex((_, i) => away(i) < 12));
  const status = !net ? '' : connected ? ` · online${remoteBoats.size ? ` (${remoteBoats.size + 1})` : ''}` : ' · connecting…';
  const key = `${myName}|${game.score}|${game.delivered}|${Math.floor(game.elapsed)}|${objective}|${prompt}|${status}`;
  // Speed changes every frame, so it updates outside the change gate; the rest
  // only touches the DOM when a displayed value actually differs.
  if (hud.speed) hud.speed.textContent = String(Math.round(horizontalSpeed(boat) * 3.6));
  // Guide arrow: points at the target relative to the camera, so "where to go" is
  // always on screen; yellow to deliver, green to pick up.
  if (hud.guide) {
    hud.guide.style.display = tgt < 0 ? 'none' : 'flex';
    if (tgt >= 0) {
      const b = berthPoint(docks[tgt]);
      camera.getWorldDirection(camDir);
      const rel = Math.atan2(b[0] - boat.pos[0], b[2] - boat.pos[2]) - Math.atan2(camDir.x, camDir.z);
      hud.guide.classList.toggle('pickup', !game.aboard.length);
      hud.guideArrow!.style.transform = `rotate(${-rel}rad)`;
      hud.guideText!.textContent = `${docks[tgt].name} · ${metres(tgt)}`;
    }
  }
  if (key === lastHud) return;
  lastHud = key;
  if (hud.name) hud.name.textContent = myName;
  hud.score!.textContent = bnd(game.score);
  hud.delivered!.textContent = String(game.delivered);
  hud.time!.textContent = `${Math.floor(game.elapsed)}s`;
  hud.objective!.textContent = objective + status;
  hud.prompt!.textContent = prompt;
}

let prompt = '';
function applyEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'pickup') prompt = `${docks[e.customer.from].name}: "Saya mahu pergi ke ${docks[e.customer.to].name}." · ${bnd(quoteFor(e.customer, docks))}`;
    else if (e.type === 'delivery') prompt = `"Terima kasih!" +${bnd(e.fare)}`;
    else prompt = `A passenger at ${docks[e.customer.from].name} gave up waiting`;
  }
  if (!events.length) return;
  const shown = prompt;
  setTimeout(() => {
    if (prompt === shown) prompt = '';
  }, 3000);
}

// Drag to orbit, wheel or pinch to zoom, double-click to reset. Shared with the
// Storybook stories via client/ocean.ts.
const orbitControl = attachOrbit(canvas, { yaw: 0, pitch: 0.33, distance: 15 });
const orbit = orbitControl.state;
let camHeading = 0;

// --- Multiplayer -----------------------------------------------------------
// Offline by default: the boat is simulated right here. Settings switches to online play
// when the build has a server. Then the server owns the world: this client sends only its input; every boat,
// including this player's, is drawn from the snapshots the server broadcasts,
// interpolated between the SNAPSHOT_HZ updates so motion reads smoothly. Passengers
// and score stay local (players just share the water). While the server cannot be
// reached the game carries on with the local simulation.
interface RemoteBoat {
  id: number;
  group: THREE.Group;
  tag: THREE.Sprite;
  /** Its latest snapshots, in time order; drawn from between two of them. */
  buf: Pose[];
  /** Where it is drawn now. */
  pose: Pose;
  wake: Wake;
}

/** How far behind the newest snapshot the other boats are drawn: two of them, so one that is
 * late or lost does not show. */
const LAG = 2 / SNAPSHOT_HZ;
const remoteBoats = new Map<number, RemoteBoat>();
let myId = 0;
let connected = false;
/** The live connection, or null while playing offline. */
let net: Net | null = null;
const names = new Map<number, string>();
const predictor = new Predictor();

function makeRemoteBoat(id: number): RemoteBoat {
  const group = new THREE.Group();
  // Every other player gets a livery of their own, the same on every screen.
  group.add(buildBoat({ paint: LIVERIES[id % LIVERIES.length], name: '' }).root, makeDriver());
  scene.add(group);
  const tag = makeNameTag();
  tag.position.y = 2.2; // above the driver's head
  return { id, group, tag, buf: [], pose: { t: 0, pos: [0, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0] }, wake: createWake() };
}

function dropRemote(id: number) {
  const remote = remoteBoats.get(id);
  if (!remote) return;
  remote.group.removeFromParent();
  remote.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  remote.tag.removeFromParent();
  remote.tag.material.map?.dispose();
  remote.tag.material.dispose();
  remoteBoats.delete(id);
}

function onSnapshot(snap: WireSnapshot) {
  // This client's water runs ahead of the server's by the time an input takes to get there,
  // so a throttle pressed now is applied to the same wave in both places.
  const off = snap.t + (net?.rtt() ?? 0) + 1 / 60 - sea;
  if (Math.abs(off) > 0.5) {
    sea += off;
    wake.sources.fill(0);
    wake.emits.clear();
    predictor.reset(predictor.pending ? Infinity : -Infinity);
  } else sea += off * 0.05;

  const seen = new Set<number>();
  for (const w of snap.boats) {
    const { id, pose } = unpackBoat(w, snap.t);
    seen.add(id);
    if (id === myId) {
      predictor.reconcile(boat, pose);
      continue;
    }
    let remote = remoteBoats.get(id);
    if (!remote) remoteBoats.set(id, (remote = makeRemoteBoat(id)));
    remote.buf.push(pose);
    if (remote.buf.length > 2 * SNAPSHOT_HZ) remote.buf.shift();
  }
  if (snap.full) for (const id of [...remoteBoats.keys()]) if (!seen.has(id)) dropRemote(id);
}

// Draw each remote boat where it was a moment ago, with its name tag, and leave its wake.
function updateRemoteBoats() {
  const then = sea - (net?.rtt() ?? 0) - LAG;
  for (const remote of remoteBoats.values()) {
    const p = (remote.pose = sample(remote.buf, then));
    remote.group.position.set(...p.pos);
    remote.group.quaternion.set(...p.q);
    const name = names.get(remote.id) ?? '';
    remote.tag.visible = name !== '';
    remote.tag.position.set(p.pos[0], p.pos[1] + 2.2, p.pos[2]);
    setNameTag(remote.tag, name);
    emitWake(remote.wake, p.pos[0], p.pos[2], Math.hypot(p.vel[0], p.vel[2]), sea);
  }
}

function setConnected(next: boolean) {
  connected = next;
  predictor.reset();
  if (!next) {
    // A disconnect drops all remote boats; this player's boat just carries on here.
    for (const id of [...remoteBoats.keys()]) dropRemote(id);
    names.clear();
  }
}

const goOnline = () => connect({
  onWelcome: (id) => {
    myId = id;
    lastInput = ''; // the server has not heard the held throttle yet
    // Re-send a remembered name on every (re)connect.
    if (myName) net?.sendName(myName);
    // The server owns the boat, so ask it to put ours where it is here.
    savePose();
    place(savedPose() ?? CENTER);
  },
  onSnapshot,
  onNames: (list) => list.forEach(([id, name]) => names.set(id, name)),
  onLeft: dropRemote,
  onBusy: () => {
    setOnline(false);
    if (onlineBtn) onlineBtn.textContent = 'Multiplayer: server full, try later';
  },
  onStatus: setConnected,
});

// --- Saved position --------------------------------------------------------
// The boat's last pose is remembered in localStorage and restored on join, so a
// page reload drops you back where you left off.
const POSE_KEY = 'water-taxi:pose';
/** Spawn at the world centre, level and facing +z. */
const CENTER: SpawnPose = { x: 0, z: 0, yaw: 0 };

function savedPose(): SpawnPose | null {
  try {
    const raw = localStorage.getItem(POSE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as SpawnPose;
    return [p.x, p.z, p.yaw].every((n) => typeof n === 'number' && Number.isFinite(n)) ? p : null;
  } catch {
    return null;
  }
}

function savePose() {
  const [x, y, z, w] = boat.q;
  const yaw = Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x));
  try {
    localStorage.setItem(POSE_KEY, JSON.stringify({ x: boat.pos[0], z: boat.pos[2], yaw }));
  } catch {
    // Storage full or blocked: remembering the position is best-effort.
  }
}
/** Put this player's boat at a pose, and have the server do the same when online. */
function place(p: SpawnPose) {
  Object.assign(boat, createBoat([p.x, 0, p.z], p.yaw));
  containBoat(boat);
  if (!connected) return;
  predictor.reset(Infinity); // what the server says until it has moved the boat is old news
  net?.sendSpawn(p, (at) => predictor.reset(at));
}
place(savedPose() ?? CENTER);
addEventListener('beforeunload', savePose);
setInterval(savePose, 3000);

// --- Player name -----------------------------------------------------------
// The name is shown in the top-left HUD for this player and above every other
// player's boat. It is sent to the server, which echoes it in snapshots, so the
// tag above a remote boat is the name that player chose.
const NAME_KEY = 'water-taxi:name';
let myName = localStorage.getItem(NAME_KEY) ?? '';

function makeNameTag(): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
  sprite.scale.set(3.2, 0.8, 1);
  sprite.renderOrder = 2;
  sprite.visible = false;
  scene.add(sprite);
  return sprite;
}

function setNameTag(sprite: THREE.Sprite, name: string) {
  if (sprite.userData.name === name) return;
  sprite.userData.name = name;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.min(248, ctx.measureText(name).width + 24);
  ctx.fillStyle = 'rgba(8, 20, 32, 0.6)';
  roundRect(ctx, (256 - w) / 2, 12, w, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#eef4f8';
  ctx.fillText(name, 128, 33);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = sprite.material as THREE.SpriteMaterial;
  material.map?.dispose();
  material.map = texture;
  material.needsUpdate = true;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const namePrompt = document.getElementById('name-prompt');
const nameInput = document.getElementById('name-input') as HTMLInputElement | null;
const nameGo = document.getElementById('name-go');
const settingsBtn = document.getElementById('settings-btn');
const settingsMenu = document.getElementById('settings-menu');
const settingsName = document.getElementById('settings-name') as HTMLInputElement | null;
const settingsSave = document.getElementById('settings-save');
const settingsClose = document.getElementById('settings-close');

/** Set the player's name everywhere: memory, storage, the server and the tag. */
function applyName(raw: string): void {
  const value = raw.trim().slice(0, 16);
  if (!value) return;
  myName = value;
  localStorage.setItem(NAME_KEY, value);
  net?.sendName(value);
}

function closePrompt(): void {
  promptOpen = false;
  namePrompt?.classList.remove('visible');
  canvas.focus();
}

function submitPrompt(): void {
  applyName(nameInput?.value ?? '');
  closePrompt();
}

// A remembered name skips the prompt entirely.
if (nameInput && myName) nameInput.value = myName;
if (myName) {
  promptOpen = false;
  namePrompt?.classList.remove('visible');
} else if (!nameInput || !('ontouchstart' in window)) {
  nameInput?.focus();
}
nameGo?.addEventListener('click', submitPrompt);
nameInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submitPrompt();
});

// Settings: open a small menu to change the display name at any time.
function toggleSettings(open: boolean): void {
  if (open && settingsName) settingsName.value = myName;
  settingsMenu?.classList.toggle('visible', open);
  if (open && !isTouch) settingsName?.focus(); // on a phone that throws the keyboard up
}
settingsBtn?.addEventListener('click', () => toggleSettings(!settingsMenu?.classList.contains('visible')));
settingsClose?.addEventListener('click', () => toggleSettings(false));
settingsSave?.addEventListener('click', () => {
  applyName(settingsName?.value ?? '');
  toggleSettings(false);
});
settingsName?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    applyName(settingsName.value);
    toggleSettings(false);
  }
});

// Reset position: back to the world centre, level and facing +z, and forget the
// saved pose so a reload starts at the centre too.
const resetPosBtn = document.getElementById('settings-reset-pos');
resetPosBtn?.addEventListener('click', () => {
  try { localStorage.removeItem(POSE_KEY); } catch { /* best-effort */ }
  place(CENTER);
  toggleSettings(false);
});

// Reset rotation: level the boat in place, keeping its x/z and its heading, for
// when a collision leaves it flipped or rolled.
const resetRotBtn = document.getElementById('settings-reset-rot');
resetRotBtn?.addEventListener('click', () => {
  const yaw = Math.atan2(2 * (boat.q[3] * boat.q[1] + boat.q[0] * boat.q[2]), 1 - 2 * (boat.q[1] * boat.q[1] + boat.q[0] * boat.q[0]));
  place({ x: boat.pos[0], z: boat.pos[2], yaw });
  toggleSettings(false);
});

// Big map: M, a tap on the minimap, or Settings. Closes the same ways.
function toggleBigMap(open = !bigMap?.classList.contains('visible')): void {
  bigMap?.classList.toggle('visible', open);
  toggleSettings(false);
}
mini?.addEventListener('click', () => toggleBigMap());
bigMap?.addEventListener('click', () => toggleBigMap(false));
document.getElementById('settings-map')?.addEventListener('click', () => toggleBigMap(true));
const rotBtn = document.getElementById('settings-maprot');
const paintRot = () => {
  if (rotBtn) rotBtn.textContent = `Minimap: ${mapRotates ? 'follows boat' : 'north up'}`;
};
paintRot();
rotBtn?.addEventListener('click', () => {
  mapRotates = !mapRotates;
  localStorage.setItem(ROT_KEY, mapRotates ? '1' : '0');
  paintRot();
});

// Multiplayer switch, shown only when this build has a server. The choice is remembered.
const ONLINE_KEY = 'water-taxi:online';
const onlineBtn = document.getElementById('settings-online');
function setOnline(on: boolean): void {
  savePose(); // the server places the boat from the saved pose, so it stays put
  net?.dispose();
  setConnected(false);
  net = on ? goOnline() : null;
  if (onlineBtn) onlineBtn.textContent = `Multiplayer: ${on ? 'on' : 'off'}`;
}
if (SERVER && onlineBtn) {
  onlineBtn.hidden = false;
  onlineBtn.addEventListener('click', () => {
    localStorage.setItem(ONLINE_KEY, net ? '0' : '1');
    setOnline(!net);
  });
  if (localStorage.getItem(ONLINE_KEY) === '1') setOnline(true);
}

// Graphics: auto, high or low, remembered.
const GFX_KEY = 'water-taxi:graphics';
const GFX: Graphics[] = ['auto', 'high', 'low'];
const gfxBtn = document.getElementById('settings-graphics');
let gfx = GFX.find((g) => g === localStorage.getItem(GFX_KEY)) ?? 'auto';
const paintGfx = () => {
  if (gfxBtn) gfxBtn.textContent = `Graphics: ${gfx}`;
};
paintGfx();
if (gfx !== 'auto') setGraphics(gfx);
gfxBtn?.addEventListener('click', () => {
  gfx = GFX[(GFX.indexOf(gfx) + 1) % GFX.length];
  localStorage.setItem(GFX_KEY, gfx);
  paintGfx();
  setGraphics(gfx);
});

// How to play: the first-visit card, reopened on demand with the name prefilled.
document.getElementById('settings-howto')?.addEventListener('click', () => {
  toggleSettings(false);
  promptOpen = true;
  if (nameInput) nameInput.value = myName;
  namePrompt?.classList.add('visible');
});

// Engine sound: a filtered sawtooth following throttle and speed, plus water
// wash. The AudioContext starts inside a gesture (autoplay policy) and sleeps
// while the tab is hidden. ponytail: synthesised, no assets; upgrade = recorded loop.
const MUTE_KEY = 'water-taxi-muted';
let muted = localStorage.getItem(MUTE_KEY) === '1';
let audio: { ctx: AudioContext; osc: OscillatorNode; gain: GainNode; wash: GainNode; filter: BiquadFilterNode } | null = null;
const muteBtn = document.getElementById('settings-mute');
const paintMute = () => {
  if (muteBtn) muteBtn.textContent = `Sound: ${muted ? 'off' : 'on'}`;
};
paintMute();
function startAudio(): void {
  if (muted) return;
  if (audio) {
    void audio.ctx.resume();
    return;
  }
  const AC = window.AudioContext;
  if (!AC) return;
  const ctx = new AC();
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const gain = ctx.createGain();
  gain.gain.value = 0;
  osc.connect(filter).connect(gain).connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const nf = ctx.createBiquadFilter();
  nf.type = 'lowpass';
  nf.frequency.value = 600;
  const wash = ctx.createGain();
  wash.gain.value = 0;
  noise.connect(nf).connect(wash).connect(ctx.destination);
  osc.start();
  noise.start();
  audio = { ctx, osc, gain, wash, filter };
}
function updateAudio(throttle: number, speed: number): void {
  if (!audio) return;
  const now = audio.ctx.currentTime;
  const load = Math.min(1, Math.abs(throttle));
  audio.osc.frequency.setTargetAtTime(38 + load * 22 + speed * 3, now, 0.1);
  audio.filter.frequency.setTargetAtTime(250 + speed * 60 + load * 200, now, 0.1);
  audio.gain.gain.setTargetAtTime(0.05 + load * 0.07, now, 0.1);
  audio.wash.gain.setTargetAtTime(Math.min(0.12, speed * 0.012), now, 0.2);
}
muteBtn?.addEventListener('click', () => {
  muted = !muted;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  paintMute();
  if (muted) void audio?.ctx.suspend();
  else startAudio();
});
for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, startAudio, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (!audio) return;
  if (document.hidden) void audio.ctx.suspend();
  else if (!muted) void audio.ctx.resume();
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleSettings(false);
    toggleBigMap(false);
  } else if ((e.key === 'm' || e.key === 'M') && !promptOpen && document.activeElement?.tagName !== 'INPUT') toggleBigMap();
});

// Input is only pushed when it changes; the server holds the last value between
// packets, so a steady throttle is one message, not one per tick.
let lastInput = '';
let lastSent = 0;
function pumpInput(input: { throttle: number; steer: number }) {
  const now = performance.now();
  if (now - lastSent < 1000 / INPUT_HZ) return; // a later frame sends whatever it has become
  const key = `${input.throttle.toFixed(2)}|${input.steer.toFixed(2)}`;
  if (key === lastInput) return;
  lastInput = key;
  lastSent = now;
  net?.sendInput(input);
}

function resize() { resizeOcean(innerWidth, innerHeight); }
addEventListener('resize', resize);
resize();

let t = 0;
/** The water's clock: `t` offline, the server's world time online. */
let sea = 0;
// Dev only: pins the camera, for screenshots.
let devEye: [[number, number, number], [number, number, number]] | null = null;
// Dev only: lets a headless browser (software GL, a few fps) advance the game clock.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__taxi = {
    game,
    boat,
    fastForward(sec: number) {
      for (let i = 0; i < sec / STEP; i++, t += STEP, sea += STEP) applyEvents(stepGame(game, dockedAt(boat, docks, game.docked), docks, layouts, t, STEP));
    },
    look(eye: [number, number, number] | null, at: [number, number, number] = [0, 0, 0]) {
      devEye = eye && [eye, at];
    },
    renderer,
    scene,
    /** Put the boat at (x, z) facing `yaw` radians, and frame it. */
    teleport(x: number, z: number, yaw = 0, view?: { yaw?: number; pitch?: number; distance?: number }) {
      place({ x, z, yaw });
      Object.assign(orbit, view);
    },
  };
}
let acc = 0;
let last = performance.now() / 1000;

const boatWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 1);
const debrisWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 0);

function frame() {
  const now = performance.now() / 1000;
  const dt = Math.min(now - last, 0.1);
  acc = Math.min(acc + dt, 0.5);
  last = now;

  const keyThrottle = held.has('KeyW') || held.has('ArrowUp') ? 1 : held.has('KeyS') || held.has('ArrowDown') ? BOAT.reverse : 0;
  const keySteer = held.has('KeyA') || held.has('ArrowLeft') ? -1 : held.has('KeyD') || held.has('ArrowRight') ? 1 : 0;
  // Keyboard wins when used; otherwise the touch sliders drive. Reverse is
  // capped at BOAT.reverse, matching the keyboard's S key.
  const throttle = keyThrottle !== 0 ? keyThrottle : touchInput.throttle > 0 ? touchInput.throttle : touchInput.throttle * -BOAT.reverse;
  const steer = keySteer !== 0 ? keySteer : touchInput.steer;
  pumpInput({ throttle, steer });
  updateAudio(throttle, horizontalSpeed(boat));

  // The boat is always simulated here, so it answers the helm at once. Online, the server
  // runs the same simulation with the authority, and its snapshots correct this one.
  while (acc >= STEP) {
    stepBoat(boat, STEP, sea, { throttle, steer }, boatWater);
    collidePillars(boat, pillarColliders);
    collideWalls(boat, stairWalls);
    holdStair(boat, docks, throttle, STEP);
    containBoat(boat);
    emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), sea);
    for (const d of debris) {
      stepBody(d.spec, d.body, STEP, sea, debrisWater);
      pushAside(boat, d.body, Math.max(d.type.dims[0], d.type.dims[2]) / 2);
    }
    applyEvents(stepGame(game, dockedAt(boat, docks, game.docked), docks, layouts, t, STEP));
    t += STEP;
    sea += STEP;
    acc -= STEP;
    if (connected) predictor.record(sea, boat);
  }

  updateRemoteBoats();
  updateOcean(sea, boat.pos[0], boat.pos[2], [wake, ...[...remoteBoats.values()].map((r) => r.wake)]);

  boatGroup.position.set(boat.pos[0], boat.pos[1], boat.pos[2]);
  boatGroup.quaternion.set(boat.q[0], boat.q[1], boat.q[2], boat.q[3]);
  engineAngle += (steer * BOAT.maxSteer - engineAngle) * (1 - Math.exp(-dt * 12));
  taxi.engine.rotation.y = engineAngle;
  floatMoored((x, z) => waterAt(x, z, sea, wake, 0).height, boat.pos[0], boat.pos[2]);
  for (const d of debris) {
    d.mesh.position.set(d.body.pos[0], d.body.pos[1], d.body.pos[2]);
    d.mesh.quaternion.set(d.body.q[0], d.body.q[1], d.body.q[2], d.body.q[3]);
  }
  recycleFar();
  syncPassengers();
  updateHud(prompt);

  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(boatGroup.quaternion);
  const heading = Math.atan2(fwd.x, fwd.z);
  const wrap = Math.atan2(Math.sin(heading - camHeading), Math.cos(heading - camHeading));
  camHeading += wrap * (1 - Math.exp(-dt * 2.5));

  const target = new THREE.Vector3(boat.pos[0], boat.pos[1] + 1, boat.pos[2]);
  orbitCamera(camera, target, camHeading + orbit.yaw, orbit.pitch, orbit.distance);

  if (devEye) {
    camera.position.set(...devEye[0]);
    camera.lookAt(...devEye[1]);
  }

  render();
}

// Start once the village is in place and its shaders are compiled, behind the loading note:
// drawing sooner would freeze the page on every new shader. Without the village (a failed
// download) or if compiling stalls, start anyway.
async function start(): Promise<void> {
  await loadVillage().catch((e) => console.error('village failed to load', e));
  updateOcean(0, boat.pos[0], boat.pos[2]);
  await Promise.race([compile(), new Promise((r) => setTimeout(r, 15_000))]);
  last = performance.now() / 1000;
  renderer.setAnimationLoop(frame);
  document.getElementById('loading')?.remove();
}
void start();
