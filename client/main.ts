import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import boatUrl from './assets/boat.glb?url';
import { emitWake, waterAt } from '../shared/waves';
import {
  BOAT,
  createBoat,
  floaterSpec,
  horizontalSpeed,
  pushAside,
  stepBody,
  stepBoat,
  type Body,
  type FloaterSpec,
} from '../shared/boat';
import { DEBRIS_COUNT, DEBRIS_TYPES, type DebrisType } from '../shared/debris';
import { DOCKS, berthPoint, dockedAt } from '../shared/docks';
import { createGame, stepGame, type Customer, type GameEvent, type GameState } from '../shared/game';
import { buildOceanScene, attachOrbit, orbitCamera } from './ocean';
import manifestJson from './models.manifest.json';

interface ModelMeasure {
  foot: number;
  top: number;
  deck: number | null;
  min: number[];
  max: number[];
}
const manifest = manifestJson as Record<string, ModelMeasure>;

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
  if (!engine) console.warn('boat.glb has no Engine node; re-run scripts/split-engine.mjs to restore steering');
});

scene.add(boatGroup);

// Every custom model exported from the Ravenfield pack, keyed by basename
// ("house_a", "pier_ramp", ...). import.meta.glob keeps this in sync with
// tools/export_models.py without a hand-maintained list.
const modelUrls = import.meta.glob('./assets/models/*.glb', {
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
  buildVillage();
  buildDocks();
  buildDriver();
}

// The boat's driver: Awang Bro stands at the helm, at the stern (boat local -z),
// parented to the boat so he heaves with the hull. Feet on the deck just above
// the waterline, facing the bow.
function buildDriver(): void {
  const driver = characterModel('awang_bro');
  if (!driver) return;
  driver.position.set(0, 0.0, -1.7);
  driver.rotation.y = 0;
  boatGroup.add(driver);
}

function instance(name: string): THREE.Object3D | null {
  const src = models.get(name);
  return src ? src.clone(true) : null;
}

// Every platform and building floor is levelled to this height above the water,
// so a pier ramp laid flat bridges any two of them. The buildings' stilts all run
// from a common foot (manifest `foot`), so raising each by DECK_Y - deck*SCALE
// puts every floor on this reference.
const DECK_Y = 1.6;
const VILLAGE_SCALE = 0.45;

function deckOffset(name: string): number {
  const deck = manifest[name]?.deck;
  if (deck == null) return 0;
  return DECK_Y - deck * VILLAGE_SCALE;
}

// Buildings, as [model, x, z, yawDegrees]. Y is set from the measured deck so
// floors line up with the jetty and each other; a pier ramp bridges the gaps.
const VILLAGE: [string, number, number, number][] = [
  ['house_a', 26, 30, -20],
  ['house_b', 48, 10, 35],
  ['house_c', -32, 44, 15],
  ['house_f', -50, 18, -40],
  ['house_g', 64, 44, 80],
  ['pondok', 36, 52, 10],
  ['restaurant', -24, -36, 160],
  ['school', 78, -20, -120],
  ['tambing', 12, 66, 25],
  ['tower', -62, -44, 200],
  ['billboard', 42, -48, 180],
];

function placeBuilding(name: string, x: number, z: number, yawDeg: number): THREE.Object3D | null {
  const obj = instance(name);
  if (!obj) return null;
  obj.position.set(x, deckOffset(name), z);
  obj.rotation.y = THREE.MathUtils.degToRad(yawDeg);
  obj.scale.setScalar(VILLAGE_SCALE);
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 0;
  });
  scene.add(obj);
  return obj;
}

function buildVillage(): void {
  for (const [name, x, z, yaw] of VILLAGE) placeBuilding(name, x, z, yaw);
  // Bridge each dock to the nearest building so the platforms read as connected
  // walkways, all on the same DECK_Y reference.
  for (const dock of DOCKS) {
    let best: [string, number, number, number] | null = null;
    let bestDist = Infinity;
    for (const b of VILLAGE) {
      const d = Math.hypot(b[1] - dock.pos[0], b[2] - dock.pos[2]);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    if (best) bridge(dock.pos[0], dock.pos[2], best[1], best[2]);
  }
}

// Pier ramps laid flat at deck height, tiled end to end, form a bridge from one
// platform to another. The ramp is 6 m long before scale.
const RAMP_NATIVE = 6.0;
function bridge(ax: number, az: number, bx: number, bz: number): void {
  const span = RAMP_NATIVE * VILLAGE_SCALE;
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-3) return;
  const yaw = Math.atan2(dx, dz);
  const count = Math.max(1, Math.round(dist / span));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const ramp = instance('pier_ramp');
    if (!ramp) return;
    ramp.position.set(ax + dx * t, DECK_Y, az + dz * t);
    ramp.rotation.y = yaw;
    ramp.scale.setScalar(VILLAGE_SCALE);
    ramp.traverse((o) => {
      if (o instanceof THREE.Mesh) o.renderOrder = 0;
    });
    scene.add(ramp);
  }
}

// The pier kit's ramp is reused as a bridge deck between platforms; see
// bridge() above. The pillars/rail/shield are not placed by the game.

// Tambing is the boarding platform at each dock: a stilt deck with a staircase
// down toward the water. It is lowered so its lowest stair treads sit below the
// waterline (deck at DECK_Y, the stair foot well under it), which is the same
// reference the village buildings are levelled to. Customers wait on its deck.
const TAMBING_DECK_NATIVE = manifest.tambing?.deck ?? 10.5;
function buildDocks(): void {
  for (const dock of DOCKS) {
    const platform = instance('tambing');
    if (!platform) continue;
    platform.position.set(dock.pos[0], DECK_Y - TAMBING_DECK_NATIVE * VILLAGE_SCALE, dock.pos[2]);
    platform.rotation.y = dock.yaw;
    platform.scale.setScalar(VILLAGE_SCALE);
    platform.traverse((o) => {
      if (o instanceof THREE.Mesh) o.renderOrder = 0;
    });
    scene.add(platform);
  }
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
// ones stand on their dock pier, aboard ones are parented to the boat so they
// heave with the hull for free. Both characters load with the rest of the pack.
void loadModels();
const CHARACTER_SCALE = 0.85;
const SEATED: [number, number, number][] = [
  [0.35, 0.45, 0.6],
  [-0.35, 0.45, 0.6],
  [0.35, 0.45, -0.6],
  [-0.35, 0.45, -0.6],
];
const passengers = new Map<number, THREE.Object3D>();

function characterModel(name: string): THREE.Object3D | null {
  const model = instance(name);
  if (!model) return null;
  model.scale.setScalar(CHARACTER_SCALE);
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 0;
  });
  return model;
}

// One reusable destination marker: a translucent beacon at the target berth.
const marker = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.35, 8, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
);
marker.visible = false;
marker.renderOrder = 1;
scene.add(marker);

const UP = new THREE.Vector3(0, 1, 0);
const waitingLocal = new THREE.Vector3();
function placeWaiting(obj: THREE.Object3D, customer: Customer) {
  const dock = DOCKS[customer.from];
  // Stand on the Tambing platform's deck, spread along it, facing the berth.
  waitingLocal.set(((customer.id % 5) - 2) * 1.2, 0, 0).applyAxisAngle(UP, dock.yaw);
  obj.position.set(dock.pos[0] + waitingLocal.x, DECK_Y, dock.pos[2] + waitingLocal.z);
  obj.rotation.y = dock.yaw;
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

const held = new Set<string>();
addEventListener('keydown', (e) => held.add(e.code));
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

const game: GameState = createGame(DOCKS, 0);
const hud = {
  score: document.getElementById('hud-score'),
  delivered: document.getElementById('hud-delivered'),
  time: document.getElementById('hud-time'),
  objective: document.getElementById('hud-objective'),
  prompt: document.getElementById('hud-prompt'),
};
let lastHud = '';

function passengerIdSet(list: Customer[]): Set<number> {
  return new Set(list.map((c) => c.id));
}

function syncPassengers() {
  const waitingIds = passengerIdSet(game.waiting);
  const aboardIds = passengerIdSet(game.aboard);
  for (const [id, obj] of passengers) {
    if (!waitingIds.has(id) && !aboardIds.has(id)) {
      obj.removeFromParent();
      passengers.delete(id);
    }
  }
  for (const c of game.waiting) {
    let obj = passengers.get(c.id);
    if (!obj) {
      // The character GLBs load asynchronously; if they are not ready yet, skip
      // this customer rather than caching an empty placeholder that would keep
      // them invisible for good.
      const model = characterModel('awang_mamat');
      if (!model) continue;
      obj = model;
      passengers.set(c.id, obj);
    }
    if (obj.parent !== scene) scene.add(obj);
    placeWaiting(obj, c);
  }
  let seat = 0;
  for (const c of game.aboard) {
    let obj = passengers.get(c.id);
    if (!obj) {
      const model = characterModel('awang_mamat');
      if (!model) continue;
      obj = model;
      passengers.set(c.id, obj);
    }
    if (obj.parent !== boatGroup) boatGroup.add(obj);
    const [sx, sy, sz] = SEATED[Math.min(seat, SEATED.length - 1)];
    obj.position.set(sx, sy, sz);
    // Face the bow (+z), the direction the hull travels.
    obj.rotation.y = 0;
    seat++;
  }

  const target = game.aboard[0];
  if (target) {
    const b = berthPoint(DOCKS[target.to]);
    marker.position.set(b[0], 4, b[2]);
    marker.visible = true;
  } else {
    marker.visible = false;
  }
}

function updateHud(prompt: string) {
  if (!hud.score) return;
  const objective = game.aboard.length
    ? `Deliver to ${[...new Set(game.aboard.map((c) => DOCKS[c.to].name))].join(', ')}`
    : game.waiting.length
      ? `Pick up at ${DOCKS[game.waiting[0].from].name}`
      : 'Cruise';
  const key = `${game.score}|${game.delivered}|${Math.floor(game.elapsed)}|${objective}|${prompt}`;
  if (key === lastHud) return;
  lastHud = key;
  hud.score!.textContent = String(game.score);
  hud.delivered!.textContent = String(game.delivered);
  hud.time!.textContent = `${Math.floor(game.elapsed)}s`;
  hud.objective!.textContent = objective;
  hud.prompt!.textContent = prompt;
}

let prompt = '';
function applyEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'pickup') prompt = `${DOCKS[e.customer.from].name}: passenger boarded`;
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
  const dt = Math.min(now - last, 0.1);
  acc = Math.min(acc + dt, 0.5);
  last = now;

  const keyThrottle = held.has('KeyW') || held.has('ArrowUp') ? 1 : held.has('KeyS') || held.has('ArrowDown') ? BOAT.reverse : 0;
  const keySteer = held.has('KeyA') || held.has('ArrowLeft') ? -1 : held.has('KeyD') || held.has('ArrowRight') ? 1 : 0;
  // Keyboard wins when used; otherwise the touch sliders drive. Reverse is
  // capped at BOAT.reverse, matching the keyboard's S key.
  const throttle = keyThrottle !== 0 ? keyThrottle : touchInput.throttle > 0 ? touchInput.throttle : touchInput.throttle * -BOAT.reverse;
  const steer = keySteer !== 0 ? keySteer : touchInput.steer;

  while (acc >= STEP) {
    stepBoat(boat, STEP, t, { throttle, steer }, boatWater);
    emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), t);
    for (const d of debris) {
      stepBody(d.spec, d.body, STEP, t, debrisWater);
      pushAside(boat, d.body, Math.max(d.type.dims[0], d.type.dims[2]) / 2);
    }
    applyEvents(stepGame(game, dockedAt(boat), DOCKS, t, STEP));
    t += STEP;
    acc -= STEP;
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
