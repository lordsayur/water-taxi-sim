import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import boatUrl from './assets/boat.glb?url';
import villageUrl from './assets/world/village.glb?url';
import { emitWake, waterAt } from '../shared/waves';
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
import { berthPoint, dockedAt } from '../shared/docks';
import { createGame, stepGame, transferProgress, villageWalk, type Customer, type DockLayout, type GameEvent, type GameState } from '../shared/game';
import { buildOceanScene, attachOrbit, orbitCamera } from './ocean';
import { DECK_Y, placePrefab, type Collider, type Wall, type WorldStair } from './prefabs';
import { villageCollision } from '../shared/villageManifest';
import { villageDocks, villageLayouts } from '../shared/villageManifest';
import { connect } from './net';
import type { WorldSnapshot, SpawnPose } from '../shared/world';
import { SNAPSHOT_HZ } from '../shared/net';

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
} = buildOceanScene(canvas);

const boat = createBoat([0, 0, 0]);
const boatGroup = new THREE.Group();
// The loaded boat model is kept as a template so every remote player's boat can
// be a clone of it. The local boat's copy is `boatGroup`'s child.
let boatTemplate: THREE.Object3D | null = null;

// Depth-only material for the hull's WaterMask: writes depth, no colour, so water
// fragments behind the opening fail the depth test (plan 6.5 A).
const waterMaskMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

// boat.glb source: an OBJ in 3ds-Max axes (Y-up on import), 270 units long on +X
// with the bow at +X and a built-in outboard at the stern. Scale to 8 m, yaw so the
// bow faces +z (three.js forward), then recentre on the hull and sit the hull keel
// at -0.55 m. Anchor on the hull, not the whole scene: the outboard hangs below the
// keel and overhangs the stern, so the scene bounds would leave the hull floating
// high and pushed off-centre. The WaterMask node is the cockpit cap generated from
// the hull rim. The Engine node is the outboard, split out of the hull and pivoted
// on its swivel axis so steering turns it.
let engine: THREE.Object3D | null = null;
let engineAngle = 0;
new GLTFLoader().load(boatUrl, (gltf) => {
  const model = gltf.scene;
  model.scale.setScalar(8 / new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).x);
  model.rotation.y = -Math.PI / 2;
  model.updateMatrixWorld(true);
  const hullBox = new THREE.Box3();
  model.traverse((o) => {
    if (o.name === 'BoatHull') hullBox.setFromObject(o);
    if (o.name === 'Engine') engine = o;
  });
  const box = hullBox.isEmpty() ? new THREE.Box3().setFromObject(model) : hullBox;
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -0.55 - box.min.y, -center.z);
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.name === 'WaterMask') {
      o.material = waterMaskMat;
      o.renderOrder = 1;
    } else {
      o.renderOrder = 0;
      const m = o.material as THREE.MeshStandardMaterial;
      m.roughness = 0.7;
      m.metalness = 0.1;
    }
  });
  boatGroup.add(model);
  boatTemplate = model;
  if (!engine) console.warn('boat.glb has no Engine node; re-run scripts/split-engine.mjs to restore steering');
});

scene.add(boatGroup);

// The game renders the village as one baked organism (village.glb) and only
// instantiates the driver characters as individual atoms, so this glob is
// scoped to them. Bundling every model (including story-only water_taxi*.glb)
// would add ~7.6 MB to every page load.
const modelUrls = import.meta.glob('./assets/models/awang_*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const models = new Map<string, THREE.Object3D>();
const gltfLoader = new GLTFLoader();

function modelName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.glb'.length);
}

async function loadModels(): Promise<void> {
  await Promise.all(
    Object.entries(modelUrls).map(async ([path, url]) => {
      const gltf = await gltfLoader.loadAsync(url);
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.renderOrder = 0;
          // The pack ships unlit-ish Diffuse materials; a touch of roughness
          // keeps them from blowing out under the game sun.
          const m = o.material as THREE.MeshStandardMaterial;
          if (m.isMeshStandardMaterial) {
            m.roughness = Math.max(m.roughness, 0.8);
            m.metalness = 0;
          }
        }
      });
      models.set(modelName(path), gltf.scene);
    }),
  );
  // The village is one baked organism (client/assets/world/village.glb): render
  // it in one piece, while the manifest drives collision and the customer walks.
  const village = await gltfLoader.loadAsync(villageUrl);
  village.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.renderOrder = 0;
      const m = o.material as THREE.MeshStandardMaterial;
      if (m.isMeshStandardMaterial) {
        m.roughness = Math.max(m.roughness, 0.8);
        m.metalness = 0;
      }
    }
  });
  scene.add(village.scene);
  buildCollision();
  buildDriver();
}

// A fresh driver character for a boat: Awang Bro at the helm (boat local -z),
// life-sized and facing the bow. Used for the local boat and every remote one.
function makeDriver(): THREE.Object3D | null {
  return character('awang_bro', 0, -1.7, 0, 0);
}

// The boat's driver, parented to the boat so he heaves with the hull.
function buildDriver(): void {
  const driver = makeDriver();
  if (driver) boatGroup.add(driver);
}

// A character placed through the prefab layer: life-sized, feet on `deckHeight`.
function character(name: string, x: number, z: number, yawRad: number, deckHeight: number): THREE.Object3D | null {
  const src = models.get(name);
  if (!src) return null;
  const { object } = placePrefab(src, name, x, z, THREE.MathUtils.radToDeg(yawRad), { deckHeight });
  return object;
}

// Buildings, bridges and the Tambing come from the baked village
// (client/village.manifest.json, from assets/blender/world/village.blend),
// instantiated by client/villageScene.ts -- the same code the Storybook village
// story uses, so the two can never disagree. Its pillar colliders are what the
// boat bumps; the boat slips between them. Each Tambing's stair is the
// loading/unloading area: its inclined rectangle is a wall the boat noses up to,
// and its low end is the tie-up point.
// Every dock in the world, in the same order the layouts and stairs are built,
// so dock index i names the same Tambing everywhere.
const docks = villageDocks();
const pillarColliders: Collider[] = [];
const stairWalls: Wall[] = [];
const stairs: (WorldStair | null)[] = [];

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

// Passengers use the Awang Mamat model; the boat's driver is Awang Bro. Waiting
// ones stand on their dock platform, aboard ones are parented to the boat so
// they heave with the hull for free. Both characters load with the rest of the
// pack. The deck seats and the waiting spots are on DECK_Y, the same reference
// the dock platform is levelled to, so feet meet the floor.
const SEATED: [number, number, number][] = [
  [0.35, 0.45, 0.6],
  [-0.35, 0.45, 0.6],
  [0.35, 0.45, -0.6],
  [-0.35, 0.45, -0.6],
];
const passengers = new Map<number, THREE.Object3D>();
void loadModels();

// One reusable destination marker: a translucent beacon at the target berth.
const marker = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.35, 8, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
);
marker.visible = false;
marker.renderOrder = 1;
scene.add(marker);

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
// wait spot and the waterline foot. `attach` says where a boat seat joins the
// path (boarding ends on it, unloading starts on it).
function walkNodes(customer: Customer): { nodes: THREE.Vector3[]; attach: 'none' | 'start' | 'end' } {
  switch (customer.phase) {
    case 'arriving':
      return { nodes: villageWalk(layoutOf(customer.from), customer.building, true).map((p) => toVec(p, DECK_Y)), attach: 'none' };
    case 'departing':
      return { nodes: villageWalk(layoutOf(customer.legDock), customer.legBuilding, false).map((p) => toVec(p, DECK_Y)), attach: 'none' };
    case 'boarding':
      return { nodes: [waitPoint(customer.legDock), stairFoot(customer.legDock)], attach: 'end' };
    case 'unloading':
      return { nodes: [stairFoot(customer.legDock), waitPoint(customer.legDock)], attach: 'start' };
    default:
      return { nodes: [waitPoint(customer.from)], attach: 'none' };
  }
}

// The stair's waterline foot for a dock, where the boat ties up.
function stairFoot(dock: number): THREE.Vector3 {
  const s = stairs[dock];
  if (!s) return new THREE.Vector3(docks[dock].pos[0], 0.6, docks[dock].pos[2]);
  return new THREE.Vector3(s.lo[0], 0.6, s.lo[1]);
}

const seatWorld = new THREE.Vector3();
const seatQuat = new THREE.Quaternion();
// The world position of a boat seat, so a walking passenger meets the deck.
function seatPosition(seat: number, out: THREE.Vector3): THREE.Vector3 {
  const [sx, sy, sz] = SEATED[Math.min(seat, SEATED.length - 1)];
  seatQuat.set(boat.q[0], boat.q[1], boat.q[2], boat.q[3]);
  return out.set(sx, sy, sz).applyQuaternion(seatQuat).add(new THREE.Vector3(boat.pos[0], boat.pos[1], boat.pos[2]));
}

// Put a customer's character where it should be at `now`: a walk along its
// node list (a bridge polyline, or the stair plus a boat seat), weighted by
// segment length so the speed reads even, with a light bob.
function placeCustomer(obj: THREE.Object3D, customer: Customer, now: number, seat: number) {
  const p = transferProgress(customer, now);
  const { nodes, attach } = walkNodes(customer);
  const seatW = attach === 'none' ? null : seatPosition(seat, seatWorld).clone();
  const path = attach === 'end' ? [...nodes, seatW!] : attach === 'start' ? [seatW!, ...nodes] : nodes;

  // A standing customer (waiting) has a single-node path: place them there, fanned
// out along the Tambing deck so a queue reads as distinct people, not a stack.
  if (path.length < 2) {
    const stand = path[0];
    const spread = ((customer.id % 5) - 2) * 1.1;
    const yaw = docks[customer.from].yaw;
    obj.position.set(stand.x + Math.cos(yaw) * spread, stand.y, stand.z - Math.sin(yaw) * spread);
    obj.rotation.y = yaw;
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
  const target = p * total;
  let acc = 0;
  let i = 0;
  while (i < seg.length - 1 && acc + seg[i] < target) {
    acc += seg[i];
    i++;
  }
  const t = seg[i] > 1e-6 ? (target - acc) / seg[i] : 0;
  obj.position.lerpVectors(path[i], path[i + 1], Math.max(0, Math.min(1, t)));
  obj.position.y += Math.abs(Math.sin(p * Math.PI * 2)) * 0.05;
  const toward = path[Math.min(i + 1, path.length - 1)];
  obj.rotation.y = Math.atan2(toward.x - obj.position.x, toward.z - obj.position.z);
}

// A customer's character: Awang Mamat with a randomly coloured shirt, so a
// crowd reads as distinct people. Cloned per customer, tinted once from the
// customer's stored hue.
function makeCustomer(customer: Customer): THREE.Object3D | null {
  const dock = docks[customer.from];
  const obj = character('awang_mamat', dock.pos[0], dock.pos[2], dock.yaw, DECK_Y);
  if (!obj) return null;
  const colour = new THREE.Color().setHSL(customer.shirt, 0.6, 0.5);
  obj.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    if (m?.isMeshStandardMaterial) {
      // Only tint the shirt-ish materials, leaving skin/hair as authored.
      m.color.lerp(colour, 0.5);
    }
  });
  return obj;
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
  score: document.getElementById('hud-score'),
  delivered: document.getElementById('hud-delivered'),
  time: document.getElementById('hud-time'),
  objective: document.getElementById('hud-objective'),
  prompt: document.getElementById('hud-prompt'),
};
let lastHud = '';

// Which seat a customer sits in: settled ones take seats in order, and walkers
// aim at the seat they will fill so the walk lands on the deck.
function seatOf(customer: Customer): number {
  const ordered = [...game.aboard, ...game.moving.filter((c) => c.phase === 'boarding')];
  const i = ordered.findIndex((c) => c.id === customer.id);
  return i < 0 ? 0 : i;
}

function syncPassengers() {
  const live = new Set<number>([...game.waiting, ...game.moving, ...game.aboard].map((c) => c.id));
  for (const [id, obj] of passengers) {
    if (!live.has(id)) {
      obj.removeFromParent();
      passengers.delete(id);
    }
  }

  const ensure = (c: Customer): THREE.Object3D | null => {
    let obj = passengers.get(c.id);
    if (!obj) {
      // The character GLBs load asynchronously; if they are not ready yet, skip
      // this customer rather than caching an empty placeholder that would keep
      // them invisible for good.
      const model = makeCustomer(c);
      if (!model) return null;
      obj = model;
      passengers.set(c.id, obj);
    }
    return obj;
  };

  // Everyone not settled on the boat is somewhere in the world: standing at the
  // Tambing or walking a village/stair path. Parented to the scene so paths stay
  // straight.
  const ground = [...game.waiting, ...game.moving];
  for (const c of ground) {
    const obj = ensure(c);
    if (!obj) continue;
    if (obj.parent !== scene) scene.add(obj);
    const boarding = c.phase === 'boarding' || c.phase === 'unloading';
    placeCustomer(obj, c, game.elapsed, boarding ? seatOf(c) : -1);
  }

  // Settled passengers: parented to the boat so they heave with the hull.
  let seat = 0;
  for (const c of game.aboard) {
    const obj = ensure(c);
    if (!obj) continue;
    if (obj.parent !== boatGroup) boatGroup.add(obj);
    const [sx, sy, sz] = SEATED[Math.min(seat, SEATED.length - 1)];
    obj.position.set(sx, sy, sz);
    // Face the bow (+z), the direction the hull travels.
    obj.rotation.y = 0;
    seat++;
  }

  const target = game.aboard[0];
  if (target) {
    const b = berthPoint(docks[target.to]);
    marker.position.set(b[0], 4, b[2]);
    marker.visible = true;
  } else {
    marker.visible = false;
  }
}

function updateHud(prompt: string) {
  if (!hud.score) return;
  const objective = game.aboard.length
    ? `Deliver to ${[...new Set(game.aboard.map((c) => docks[c.to].name))].join(', ')}`
    : game.waiting.length
      ? `Pick up at ${docks[game.waiting[0].from].name}`
      : 'Cruise';
  const net = ` · ${connected ? 'online' : 'offline'}${remoteBoats.size ? ` (${remoteBoats.size + 1})` : ''}`;
  const key = `${game.score}|${game.delivered}|${Math.floor(game.elapsed)}|${objective}|${prompt}|${net}`;
  if (key === lastHud) return;
  lastHud = key;
  hud.score!.textContent = String(game.score);
  hud.delivered!.textContent = String(game.delivered);
  hud.time!.textContent = `${Math.floor(game.elapsed)}s`;
  hud.objective!.textContent = objective + net;
  hud.prompt!.textContent = prompt;
}

let prompt = '';
function applyEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'pickup') prompt = `${docks[e.customer.from].name}: passenger boarded`;
    else prompt = `Delivered +${e.fare}`;
  }
  if (!events.length) return;
  const shown = prompt;
  setTimeout(() => {
    if (prompt === shown) prompt = '';
  }, 1500);
}

// Drag to orbit, wheel or pinch to zoom, double-click to reset. Shared with the
// Storybook stories via client/ocean.ts.
const orbitControl = attachOrbit(canvas, { yaw: 0, pitch: 0.33, distance: 15 });
const orbit = orbitControl.state;
let camHeading = 0;

// --- Multiplayer -----------------------------------------------------------
// The server owns the world. This client sends only its input; every boat,
// including this player's, is drawn from the snapshots the server broadcasts,
// interpolated between the 30 Hz updates so motion reads smoothly. Passengers
// and score stay local (players just share the water). If the server cannot be
// reached the game falls back to the original single-player local simulation.
interface SnapshotBoat {
  x: number;
  y: number;
  z: number;
  q: THREE.Quaternion;
  vx: number;
  vy: number;
  vz: number;
}

interface RemoteBoat {
  id: number;
  group: THREE.Group;
  tag: THREE.Sprite;
  name: string;
  prev: SnapshotBoat;
  next: SnapshotBoat;
  at: number;
  /** Its interpolated world pose, for local collision and wake emission. */
  body: Body;
  /** Whether a driver has been added (the GLBs load asynchronously). */
  driver: boolean;
}

const SNAPSHOT_MS = 1000 / SNAPSHOT_HZ;
const remoteBoats = new Map<number, RemoteBoat>();
let myId = 0;
let connected = false;
let selfPrev: SnapshotBoat | null = null;
let selfNext: SnapshotBoat | null = null;
let selfAt = 0;

// Only players within this radius of the local boat get their wake simulated
// and their hull collided with, so the cost stays flat as the crowd grows.
const NEAR_RADIUS = 5;

function toSnapshot(b: { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number }): SnapshotBoat {
  return { x: b.x, y: b.y, z: b.z, q: new THREE.Quaternion(b.qx, b.qy, b.qz, b.qw), vx: b.vx, vy: b.vy, vz: b.vz };
}

function makeRemoteBoat(id: number): RemoteBoat {
  const group = new THREE.Group();
  if (boatTemplate) group.add(boatTemplate.clone(true));
  scene.add(group);
  const tag = makeNameTag();
  tag.position.y = 2.2; // above the driver's head
  const start: SnapshotBoat = { x: 0, y: 0, z: 0, q: new THREE.Quaternion(), vx: 0, vy: 0, vz: 0 };
  return {
    id,
    group,
    tag,
    name: '',
    prev: start,
    next: start,
    at: 0,
    body: createBoat([0, 0, 0]),
    driver: false,
  };
}

function onSnapshot(snap: WorldSnapshot) {
  const nowMs = performance.now();
  for (const p of snap.players) {
    if (p.id === myId) {
      selfPrev = selfNext ?? toSnapshot(p.boat);
      selfNext = toSnapshot(p.boat);
      selfAt = nowMs;
      continue;
    }
    let remote = remoteBoats.get(p.id);
    if (!remote) {
      remote = makeRemoteBoat(p.id);
      remoteBoats.set(p.id, remote);
    }
    remote.name = p.name;
    remote.prev = remote.next;
    remote.next = toSnapshot(p.boat);
    remote.at = nowMs;
  }
  // Drop boats for players no longer in the snapshot.
  const live = new Set(snap.players.map((p) => p.id));
  for (const [id, remote] of remoteBoats) {
    if (!live.has(id)) {
      remote.group.removeFromParent();
      remote.tag.removeFromParent();
      remoteBoats.delete(id);
    }
  }
}

// Blend a boat between its two latest snapshots. The quaternion is slerped and
// the position lerped, so a stuttering network still reads as smooth motion.
function interp(out: { pos: [number, number, number]; q: [number, number, number, number] }, prev: SnapshotBoat, next: SnapshotBoat, alpha: number) {
  out.pos[0] = prev.x + (next.x - prev.x) * alpha;
  out.pos[1] = prev.y + (next.y - prev.y) * alpha;
  out.pos[2] = prev.z + (next.z - prev.z) * alpha;
  const q = tmpQuat.copy(prev.q).slerp(next.q, alpha);
  out.q[0] = q.x;
  out.q[1] = q.y;
  out.q[2] = q.z;
  out.q[3] = q.w;
}

const tmpQuat = new THREE.Quaternion();
const pose = { pos: [0, 0, 0] as [number, number, number], q: [0, 0, 0, 1] as [number, number, number, number] };

function updateRemotePoses(nowMs: number) {
  for (const remote of remoteBoats.values()) {
    const alpha = Math.min(1, (nowMs - remote.at) / SNAPSHOT_MS);
    interp(pose, remote.prev, remote.next, alpha);
    const r = remote.body;
    r.pos = [pose.pos[0], pose.pos[1], pose.pos[2]];
    r.q = [pose.q[0], pose.q[1], pose.q[2], pose.q[3]];
    // Velocity from the snapshot endpoints, at their sample spacing.
    r.vel = [(remote.next.x - remote.prev.x) / (SNAPSHOT_MS / 1000), 0, (remote.next.z - remote.prev.z) / (SNAPSHOT_MS / 1000)];
  }
}

// Draw each remote boat at its interpolated pose, with its driver and name tag.
function updateRemoteBoats(nowMs: number) {
  for (const remote of remoteBoats.values()) {
    const alpha = Math.min(1, (nowMs - remote.at) / SNAPSHOT_MS);
    interp(pose, remote.prev, remote.next, alpha);
    remote.group.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    remote.group.quaternion.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]);
    // Name tag: billboarded above the boat, facing the camera. Hide while the
    // player has not set a name yet, so an empty tag never shows.
    remote.tag.visible = connected && remote.name !== '';
    remote.tag.position.set(pose.pos[0], pose.pos[1] + 2.2, pose.pos[2]);
    setNameTag(remote.tag, remote.name);

    // The GLBs load asynchronously, so add this boat's driver once they are in.
    if (!remote.driver && models.size > 0) {
      const driver = makeDriver();
      if (driver) {
        remote.group.add(driver);
        remote.driver = true;
      }
    }
  }
}

// Emit wake sources for nearby remote boats into the one shared wake buffer the
// water shader draws, so their trails show. Only boats within NEAR_RADIUS of the
// local boat are considered, so the cost stays flat as the crowd grows. Boat
// collisions are resolved by the server (it owns the poses), so they are not
// pushed locally here.
function emitNearbyWakes() {
  for (const remote of remoteBoats.values()) {
    const dx = remote.body.pos[0] - boat.pos[0];
    const dz = remote.body.pos[2] - boat.pos[2];
    if (Math.hypot(dx, dz) > NEAR_RADIUS) continue;
    const speed = Math.hypot(remote.body.vel[0], remote.body.vel[2]);
    emitWake(wake, remote.body.pos[0], remote.body.pos[2], speed, t, remote.id);
  }
}

// This player's own name tag, drawn above their boat.
function updateSelfTag() {
  const show = myName !== '';
  myTag.visible = show;
  if (!show) return;
  myTag.position.set(boat.pos[0], boat.pos[1] + 2.2, boat.pos[2]);
  setNameTag(myTag, myName);
}

// When online, this player's boat is wherever the server says it is, blended
// between snapshots. Returns true when it took over from the local simulation.
function applySelfSnapshot(nowMs: number): boolean {
  if (!connected || !selfNext) return false;
  const alpha = Math.min(1, (nowMs - selfAt) / SNAPSHOT_MS);
  interp(pose, selfPrev ?? selfNext, selfNext, alpha);
  boat.pos = [pose.pos[0], pose.pos[1], pose.pos[2]];
  boat.q = [pose.q[0], pose.q[1], pose.q[2], pose.q[3]];
  // Carry the server's velocity onto the local body so the wake emits and the
  // docking speed gate reads the real speed, not zero.
  boat.vel = [selfNext.vx, selfNext.vy, selfNext.vz];
  return true;
}

function setConnected(next: boolean) {
  connected = next;
  if (!next) {
    // A disconnect drops all remote boats and returns this player's boat to
    // local simulation until the server comes back.
    for (const remote of remoteBoats.values()) remote.group.removeFromParent();
    remoteBoats.clear();
    selfPrev = selfNext = null;
  }
}

const net = connect({
  onWelcome: (id) => {
    myId = id;
    // Re-send a remembered name on every (re)connect.
    if (myName) net.sendName(myName);
    // Restore the last saved position, or reset to the centre if none. The
    // server owns the boat, so this asks it to place ours.
    net.sendSpawn(savedPose() ?? CENTER);
  },
  onSnapshot,
  onLeft: (id) => {
    const remote = remoteBoats.get(id);
    if (remote) {
      remote.group.removeFromParent();
      remoteBoats.delete(id);
    }
  },
  onStatus: setConnected,
});

// --- Saved position --------------------------------------------------------
// The boat's last pose is remembered in localStorage and restored on join, so a
// page reload drops you back where you left off. The server owns the boat, so
// the client asks it to place the boat there via the `spawn` message.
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
addEventListener('beforeunload', savePose);
setInterval(savePose, 3000);

// --- Player name -----------------------------------------------------------
// The name is shown above every boat. It is sent to the server, which echoes it
// in snapshots, so the tag above a remote boat is the name that player chose.
const NAME_KEY = 'water-taxi:name';
let myName = localStorage.getItem(NAME_KEY) ?? '';
const myTag = makeNameTag();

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
  net.sendName(value);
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
  if (open) settingsName?.focus();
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
  net.sendSpawn(CENTER);
  toggleSettings(false);
});

// Reset rotation: level the boat in place, keeping its x/z and its heading, for
// when a collision leaves it flipped or rolled.
const resetRotBtn = document.getElementById('settings-reset-rot');
resetRotBtn?.addEventListener('click', () => {
  const yaw = Math.atan2(2 * (boat.q[3] * boat.q[1] + boat.q[0] * boat.q[2]), 1 - 2 * (boat.q[1] * boat.q[1] + boat.q[0] * boat.q[0]));
  net.sendSpawn({ x: boat.pos[0], z: boat.pos[2], yaw });
  toggleSettings(false);
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleSettings(false);
});

// Input is only pushed when it changes; the server holds the last value between
// packets, so a steady throttle is one message, not one per tick.
let lastInput = '';
function pumpInput(input: { throttle: number; steer: number }) {
  const key = `${input.throttle.toFixed(2)}|${input.steer.toFixed(2)}`;
  if (key === lastInput) return;
  lastInput = key;
  net.sendInput(input);
}

function resize() { resizeOcean(innerWidth, innerHeight); }
addEventListener('resize', resize);
resize();

let t = 0;
let acc = 0;
let last = performance.now() / 1000;

const boatWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 1);
const debrisWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 0);

function frame() {
  const now = performance.now() / 1000;
  const nowMs = performance.now();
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

  if (connected) {
    // Server-authoritative: the boat poses come from snapshots, so the hull is
    // not simulated here. Everything else the game needs locally still ticks:
    // debris drifts, wakes are emitted for the water shader, nearby remote boats
    // push the local hull, and the passenger game runs on the snapshot position
    // so fares stay local and per-player.
    applySelfSnapshot(nowMs);
    updateRemotePoses(nowMs);
    while (acc >= STEP) {
      emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), t);
      emitNearbyWakes();
      for (const d of debris) stepBody(d.spec, d.body, STEP, t, debrisWater);
      applyEvents(stepGame(game, dockedAt(boat, docks), docks, layouts, t, STEP));
      t += STEP;
      acc -= STEP;
    }
  } else {
    // Offline fallback: the original single-player local simulation.
    while (acc >= STEP) {
      stepBoat(boat, STEP, t, { throttle, steer }, boatWater);
      collidePillars(boat, pillarColliders);
      collideWalls(boat, stairWalls);
      emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), t);
      for (const d of debris) {
        stepBody(d.spec, d.body, STEP, t, debrisWater);
        pushAside(boat, d.body, Math.max(d.type.dims[0], d.type.dims[2]) / 2);
      }
      applyEvents(stepGame(game, dockedAt(boat, docks), docks, layouts, t, STEP));
      t += STEP;
      acc -= STEP;
    }
  }

  updateOcean(t, boat.pos[0], boat.pos[2]);

  boatGroup.position.set(boat.pos[0], boat.pos[1], boat.pos[2]);
  boatGroup.quaternion.set(boat.q[0], boat.q[1], boat.q[2], boat.q[3]);
  if (engine) {
    engineAngle += (steer * BOAT.maxSteer - engineAngle) * (1 - Math.exp(-dt * 12));
    engine.rotation.y = engineAngle;
  }
  for (const d of debris) {
    d.mesh.position.set(d.body.pos[0], d.body.pos[1], d.body.pos[2]);
    d.mesh.quaternion.set(d.body.q[0], d.body.q[1], d.body.q[2], d.body.q[3]);
  }
  recycleFar();
  syncPassengers();
  updateRemoteBoats(nowMs);
  updateSelfTag();
  updateHud(prompt);

  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(boatGroup.quaternion);
  const heading = Math.atan2(fwd.x, fwd.z);
  const wrap = Math.atan2(Math.sin(heading - camHeading), Math.cos(heading - camHeading));
  camHeading += wrap * (1 - Math.exp(-dt * 2.5));

  const target = new THREE.Vector3(boat.pos[0], boat.pos[1] + 1, boat.pos[2]);
  orbitCamera(camera, target, camHeading + orbit.yaw, orbit.pitch, orbit.distance);

  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
