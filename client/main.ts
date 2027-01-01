import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import villageUrl from './assets/world/village.glb?url';
import { createWake, emitWake, setSea, waterAt, type Wake } from '../shared/waves';
import { ISLANDS, JONG, JONG_BATU, JONG_BATU_VIEW, RIPAS, SWAMP, containBoat, landHeight } from '../shared/islands';
import {
  BOAT,
  createBoat,
  collidePillars,
  collideBoat,
  collideWalls,
  floaterSpec,
  horizontalSpeed,
  pushAside,
  stepBody,
  steady, stepBoat,
  type Body,
  type BoatInput,
  type FloaterSpec,
  type Hit,
  conj,
  rotate,
  v3,
  type V3,
  halfBeam,
} from '../shared/boat';
import { DEBRIS_COUNT, DEBRIS_TYPES, type DebrisType } from '../shared/debris';
import { DOCK_MAX_SPEED, STAIR_HALF, backwash, berthPoint, dockedAt, ropeIn, touchOf } from '../shared/docks';
import { inBoat, stepBoarding } from '../shared/boarding';
import { carry, heardAt, TIPS, lineOf, replyOf, showTalk, tell, type Item, type News, type Tip, type Topic } from '../shared/gossip';
import { WEATHERS, WEATHER_KEYS, airOf, blow, nextWeather, stepAir, type Air, type WeatherKey } from '../shared/sky';
import { bookTour, headsOf, partyFor, PARTY, toursNow, nextOff, IN_BOAT, ON_STAIR, SWIM_TIME, MEET, TRANSFER_TIME, call, cannotPay, createGame, firstFare, isNight, patience, pick, refusing, release, roomAt, scareOff, seatsFree, spill, quoteFor, stepGame, stepOverboard, stepTours, touring, transferProgress, villageWalk, type Customer, type DockLayout, type GameEvent, type GameState } from '../shared/game';
import { buildOceanScene, attachOrbit, SKYWARD, orbitCamera, type Graphics } from './ocean';
import { KINDS, PLACES, fromPlace } from '../shared/places';
import { ABOARD, MISSED, REPLIES, answerTo, offerText, repliesTo, type Offer, type Reply } from '../shared/visitors';
import { DECK_Y, type Collider, type Wall, type WorldStair } from './prefabs';
import { NOZZLES } from './hoverboard';
import { BASE_BOAT, FOREDECK, LAMP, LIVERIES, SCHEMES, SPOT, STICKER_ART, STRUNG, aboard, buildBoat, engineAlone, facing, helmOf, lines, holdOf as holdSpots, optionsOf, paintFlag, propAlone, seatsOf, setBeam, type Boat } from './boatModel';
import { openPad } from './pad';
import { makeStudio, type Shot } from './studio';
import { buildHome } from './home';
import { makeGuests } from './guests';
import { companyFlag, makeKampong } from './kampong';
import { BUILDINGS, BUILDING_KEYS, CUT, ROOFS as ROOF_PAINTS, SIGNING, SIGNS, TILL_HOURS, WALLS, collect, construct, countOf, cutOf, hire, hourly, newCompany, priceOf, reserved, roomFor, settleIn, takeDown, takings, whyNot, worthOf, type SignKey } from '../shared/kampong';
import { buildChickens } from './chickens';
import { buildPalms } from './palms';
import { atTop, clingPose, drag, lift, newPalm, nextLimb, nutsOn, palmBy, pickNut, slideDown, startClimb, stepClimb, stepPalm, topOf, trunkAt, weight, type Climb } from '../shared/climb';
import { BREEDS, COOP_HOLDS, STEP as LEAP_STEP, leap, newHen, pace, restock, roams, stepHen, stepLeap, type Hen, type Leap } from '../shared/chickens';
import { COCONUTS, COOP, FIRST_START, FURNITURE, HOME, HOME_GATE, atHome, boardingSpot, homeBerth, indoors, restAt, toWorld, wet, walk, type Walker } from '../shared/home';
import { TOWN, atLanding, homeHouses, landingAt, viewRoom, type Landing } from '../shared/town';
import { installable, installed, paintInstall, setUpApp, updateReady } from './app';
import { AREAS, CABINET_HOLDS, CATCHES, CATCH_KEYS, COOLER, MAX_PLACED, enter, worth, type Area, type CatchKind, type Sort, type Thing } from '../shared/fishing';
import { POSE, catchModel } from './catches';
import { makeFishing } from './fishing';
import { addBillboards, type Ad } from './billboards';
import { PORTAL } from './portal';
import { INSTALL_ID, VERSION, isRead, loadNotices, markRead, type Notice } from './news';
import { addButton, askToLeave, setUpLeaving, showHtml } from './pane';
import { packSave, readSave } from './keep';
import { FEE, receive } from '../shared/berangan';
import { TUNES, boom, honk, makeRadio, makeSiren } from './radio';
import { makeSplash } from './splash';
import { LEG, newGrip, newSway, jolt, load, poseOf, stepDoll, stepGrip, stepSway, throwDoll, type Doll, type Grip, type Pose as Limp, type Sway } from '../shared/ragdoll';
import { HIP, buildPerson, vestMesh, type Look, type Person } from './people';
import { setWind } from './cloth';
import { flyFlags } from './flag';
import { addJong } from './jong';
import { PAINT, PAINT_MANY, Solid, still } from './solid';
import { BOMBA, POLICE, RESCUE, assistance, bomba, onDuty, playHoses } from './patrol';
import { makeBuoys, makeLadder } from './duties';
import { makeFireflies } from './fireflies';
import { BUCKET, CHARS, HOSE, catches, douse, stepFire, type Fire } from '../shared/fire';
import { BOOKING, CAREERS, CHECK, CLOSED, DUTIES, PAY, PERMITS, PERMIT_FINE, POACH_FINE, SEEN, closedAt, holds, lacking, renew, type Duty, type Permit } from '../shared/careers';
import { CARRY, DISHES, TOP, handOver, heatOf, newOrder, shakeUp, type Order } from '../shared/food';
import { makeParty } from './party';
import { GOODS, MEAL, aboardOf, carries, hasTrade, restockGoods, seatsOfGoods, stepPorters, type Load, type Porter } from '../shared/goods';
import { BESIDE, GRABS, grab, newCall, stepSnake, type Call, type CallKind } from '../shared/calls';
import { addServices } from './harbour';
import { buildCraft, buildShip, float, goodsMesh, lay, makeHoops, makeStarts, type Craft, type CraftKind, type Hoop } from './river';
import { FORMS, lengthOf, type FormKind } from '../shared/feedback';
import { makeLabels, type Label } from './labels';
import { buildKite, makeBirds, makeRain } from './climate';
import { stepBird, takeOff, type Bird } from '../shared/bird';
import { AIR, clearAhead, liftOff, poseFlight, stepFlight as flyOn, worldBelow, type Below, type Flight } from '../shared/plane';
import { AIRSCREW } from './seaplane';
import { HAUNTS, SHY, flee, isUp, newCroc, newSwim, quiet, sendHome, stepCroc, stepSwim } from '../shared/croc';
import { addWarnings, buildBuaya } from './buaya';
import { askMama, type Role } from './mama';
import { makeShows } from './shows';
import { SHOW_FOR, showAt, type ShowKind } from '../shared/shows';
import { ALOFT, JONG_BATU_LEGEND, JONG_STORY, PICTURES, PORTRAIT, SHOTS, TOURS } from '../shared/tours';
import { BENGKEL, SERVICES, alongside, faceOf, nearestService, serviceAt, type Service } from '../shared/harbour';
import { BOTTLE, ENGINES, FITTINGS, FUEL_PRICE, HOLED, HULLS, INSIDES, LOST_FINE, MARKS, MAX_VESTS, NAME_LENGTH, NEON_PRICE, PAINTS, PROPS, ROOFS, STICKERS, TANKS, VEST_FINE, VEST_PRICE, PADDLING, pour, basketOf, boatsFor, tankOf, burn, fillUp, fixed, handOutVests, hasRoof, haulageOf, holdIn, insideOf, markBlocked, seatsIn, treatOf, holdOf, inspect, knock, lookOf, mend, audit, AUDIT_KEEP, newRig, newStyle, parkedOf, powerOf, readRig, takeOut, soundness, stickerNeeds, vestsToGive, wearOf, type EngineKey, type FittingKey, type TankKey, type HullKey, type InsideKey, type MarkKey, type Look as BoatLook, type PaintKey, type PropKey, type Rig, type RoofKey, type StickerKey } from '../shared/rig';
import { HELP, SHIP, callTow, createTraffic, faultsOf, fireOn, helpHer, ignite, isCapsized, ropeEnds, sendOff, shipWall, smallBoats, stepCasualty, stepTow, stepTraffic, strand, type Help, type Taxi, type Trouble, type Vessel } from '../shared/traffic';
import { addLandmarks } from './landmarks';
import { skyAt } from './daylight';
import { LAND, WHOLE, drawChart, handleMap, lookAt, view, zoomAt } from './chart';
import { archLift } from '../shared/villageManifest';
import { CAR, STALLS, worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { COURSES, TOW, costAt, createRace, findPath, gridSlot, inTow, navGrid, prizesOf, racePower, rivalsOf, standings, stepRace, type Course, type Race, type Racer } from '../shared/race';
import { PACES, newCrew, pull, stepCrew, strike, type Crew } from '../shared/regatta';
import { RAMP, RAMPS, collideRamps, overRamps } from '../shared/ramps';
import { addMoored, prepareVillage } from './villageScene';
import { SERVER, connect, type Net, type NetHandlers } from './net';
import { hostRoom, joinRoom, readCode, type RoomHandlers } from './peer';
import type { SpawnPose } from '../shared/world';
import { INPUT_HZ, SNAPSHOT_HZ, unpackBoat, type RaceState, type WireSnapshot } from '../shared/net';
import { Predictor, sample, type Pose } from '../shared/predict';

const STEP = 1 / 120;

const canvas = document.getElementById('app') as HTMLCanvasElement;
canvas.style.touchAction = 'none';
// Safari zooms the whole page on a pinch that starts on a button, and the river then gives no way back out.
document.addEventListener('gesturestart', (e) => e.preventDefault());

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
  setLookout,
  isLight,
  picture,
  setHour,
  setAir,
  setFlash,
  setHull,
  busy,
  setSwell,
  setLightWater,
} = buildOceanScene(canvas);

const pillarColliders: Collider[] = [];
const stairWalls: Wall[] = [];
const stairs: (WorldStair | null)[] = [];

const boat = createBoat([0, 0, 0]);
const boatGroup = new THREE.Group();
// The player's boat is assembled from parts (client/boatModel.ts), so a fit-out screen only
// has to call `taxi.wear(...)`. Physics goes by the hull chosen, not by the model.
const taxi = buildBoat();
let engineAngle = 0;
const boatman = buildPerson('boatman', '#e8e4da', { sit: true });
const driver = boatman.root;
boatGroup.add(taxi.root, driver);

scene.add(boatGroup);

// The village is one baked organism (client/assets/world/village.glb): dressed, batched and
// drawn in one piece, while the manifest drives collision and the customer walks.
const loadBar = document.getElementById('load-bar')!;
/** The village as drawn, once it is there: what a roof is found on. */
let townRoot: THREE.Object3D | null = null;
async function loadVillage(): Promise<void> {
  const village = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(villageUrl, (e) => {
    if (e.total) loadBar.style.scale = `${0.85 * Math.min(1, e.loaded / e.total)} 1`;
  });
  prepareVillage(village.scene);
  scene.add((townRoot = still(village.scene)));
  invalidateShadows();
}
const stirMonkeys = addLandmarks(scene);
addServices(scene);
const billboards = addBillboards(scene);
const home = buildHome(scene);
const kampong = makeKampong(scene);
const drawGuests = makeGuests(scene);
const chickens = buildChickens(home.root);
const palmTrees = buildPalms(home.root);
const setHoops = makeHoops(scene);
const showStarts = makeStarts(scene, COURSES);
const setLabels = makeLabels(scene);
/** Metres from the boat within which a name floats over what one sails past, and over where one is going. */
const [NAMED, BOUND] = [110, 180];
const within = (x: number, z: number, m: number) => Math.hypot(boat.pos[0] - x, boat.pos[2] - z) < m;
const drawRain = makeRain(scene);
const birds = makeBirds(scene);
addWarnings(scene);
const floatBuoys = makeBuoys(scene);
const fireflies = makeFireflies(scene);
const ladder = makeLadder(scene);
const jong = addJong(scene);
/** What Mama has made of the player (become): a bird in the air (or with `swim`, the crocodile). Never saved. */
let bird: Bird | null = null;
/** The seaplane while she is in the air (shared/plane.ts), and whether she is to lift off as soon as she is fast enough. */
let flight: Flight | null = null;
let rolling = false;
let police = false;
let fireman = false;
let rescuer = false;
/** On duty in a boat that is lent: no customers, no races. */
const serving = () => police || fireman || rescuer;
const splash = makeSplash(scene);
const floatMoored = addMoored(scene);
buildCollision();

// The boatman, sitting at the stern with a hand on the tiller (boat local -z).
const makeDriver = () => buildPerson('boatman', '#e8e4da', { sit: true });
/** Put him where this boat is steered from: on her thwart, or astride. */
function atHelm(who: Person, hull: HullKey): void {
  who.root.position.set(...helmOf(hull));
  who.mount(HULLS[hull].hovers ? 'board' : HULLS[hull].jet ? 'saddle' : 'seat');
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
const docks = worldDocks();

function buildCollision(): void {
  const built = worldCollision();
  pillarColliders.push(...built.colliders);
  stairWalls.push(...built.walls);
  stairs.push(...built.stairs);
}

interface Debris {
  type: DebrisType;
  spec: FloaterSpec;
  body: Body;
  /** When it last hit the hull. */
  hitAt: number;
}
/** Flotsam, one instanced mesh for each kind: debris[i] is of kind i % DEBRIS_TYPES.length. */
const flotsam = DEBRIS_TYPES.map(({ shape, dims: [w, h, l], color }) => {
  const s = new Solid();
  s.add(shape === 'cylinder' ? new THREE.CylinderGeometry(w / 2, w / 2, l, 10).rotateX(Math.PI / 2) : shape === 'sphere' ? new THREE.SphereGeometry(w / 2, 10, 8) : new THREE.BoxGeometry(w, h, l), new THREE.Color(color), undefined, shape !== 'box');
  const mesh = new THREE.InstancedMesh(s.geometry(), PAINT_MANY, Math.ceil(DEBRIS_COUNT / DEBRIS_TYPES.length));
  mesh.frustumCulled = false; // all round the boat
  scene.add(mesh);
  return mesh;
});
const [pieceAt, pieceTurn] = [new THREE.Matrix4(), new THREE.Quaternion()];
const debris: Debris[] = [];
for (let i = 0; i < DEBRIS_COUNT; i++) {
  const type = DEBRIS_TYPES[i % DEBRIS_TYPES.length];
  debris.push({
    type,
    spec: floaterSpec(type.dims, type.density),
    body: createBoat([(Math.random() - 0.5) * 50, 0, 6 + Math.random() * 70], Math.random() * Math.PI * 2),
    hitAt: -9,
  });
}

// Passengers stand and walk on the Tambing and the walkways, then sit on the side benches. Each
// has both figures; aboard, they are parented to the boat so they heave with the hull.
interface Rider {
  root: THREE.Group;
  readonly stand: Person;
  readonly sit: Person;
  /** Show the one or the other. */
  pose(seated: boolean): void;
  vest: THREE.Mesh;
  sway: Sway;
  /** Customer.down as last drawn. */
  down?: number;
  /** Thrown, and not yet swimming. */
  fall?: Fall;
}
const passengers = new Map<number, Rider>();
function sitDown(r: Rider, seated: boolean): void {
  r.pose(seated);
}

// Beacons: tall light columns on the stair foot, where the bow has to go, yellow at each destination aboard, green where
// someone waits, red over anyone in the water, orange on the race starts,
// teal on a sight, white on the player's own waypoint. Tall enough to see across the river; pooled and grown on demand.
const beaconGeo = new THREE.CylinderGeometry(0.5, 0.5, 90, 12, 1, true);
const beaconMats = [0xffd24a, 0x6ee27a, 0xff7a2f, 0xff3b30, 0x2fd0c0, 0xffffff].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
const beacons: THREE.Mesh[] = [];
interface Beacon { x: number; z: number; kind: 0 | 1 | 2 | 3 | 4 | 5 }
function placeBeacons(list: Beacon[]) {
  while (beacons.length < list.length) {
    const m = new THREE.Mesh(beaconGeo, beaconMats[0]);
    m.renderOrder = 1;
    scene.add(m);
    beacons.push(m);
  }
  beacons.forEach((m, i) => {
    m.visible = i < list.length;
    if (!m.visible) return;
    m.material = beaconMats[list[i].kind];
    m.position.set(list[i].x, 45, list[i].z);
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
function walkNodes(customer: Customer, host: THREE.Object3D): THREE.Vector3[] {
  switch (customer.phase) {
    case 'arriving':
      return villageWalk(layoutOf(customer.from), customer.building, true).map((p) => toVec(p, DECK_Y));
    case 'departing':
      return villageWalk(layoutOf(customer.legDock), customer.legBuilding, false).map((p) => toVec(p, DECK_Y));
    case 'boarding':
      return stairWalk(customer, host);
    case 'unloading':
      return stairWalk(customer, host).reverse();
    default:
      return [waitPoint(customer.from)];
  }
}

// A point on a dock's stair at height y above the water.
// `side` metres along it from the middle, on a broad flight.
function onStair(dock: number, y: number, side = 0): THREE.Vector3 {
  const s = stairs[dock];
  if (!s) return new THREE.Vector3(docks[dock].pos[0], y, docks[dock].pos[2]);
  const k = y / s.hiY;
  const { yaw } = docks[dock];
  return new THREE.Vector3(s.lo[0] + (s.hi[0] - s.lo[0]) * k + Math.cos(yaw) * side, y, s.lo[1] + (s.hi[1] - s.lo[1]) * k - Math.sin(yaw) * side);
}

// From the Tambing deck down the steps, over whichever part of her rail is at the stair and to the seat. The
// boat's end follows the hull, so nobody walks on air while she heaves.
const hullOf = (host: THREE.Object3D): HullKey => (host === boatGroup ? rig.boat : 'plank');
const [stem, coaming] = [lines(0.97), lines(0.78)];
/** A passenger's place on whichever boat. */
const seatOf = (c: Customer, host: THREE.Object3D) => {
  const seats = seatsOf(hullOf(host), host === boatGroup ? rig.inside : undefined);
  return seats[c.seat % seats.length];
};
function stairWalk(c: Customer, host: THREE.Object3D): THREE.Vector3[] {
  const [sx, , sz] = seatOf(c, host);
  const hull = hullOf(host);
  const shape = HULLS[hull].shape;
  const mine = host === boatGroup;
  // The rivals always come in bow first.
  const { rail: [rx, rz], side } = mine ? gangway(c.legDock) : { rail: [0, 9], side: 0 };
  const at = Math.max(-3.76, Math.min(3.76, rz / shape.length));
  const { b, top } = lines((at + 4) / 8);
  const x = Math.max(-b, Math.min(b, rx / shape.beam));
  // Then along the middle of her, past the coaming if they came over the bow.
  const inside = at > 2.2 ? [0, coaming.top, coaming.z] as const : [0, -0.2, Math.max(-2.4, at)] as const;
  const over = [aboard([x, top, at], hull), aboard([...inside], hull), [sx, -0.2, sz] as const].map((p) =>
    new THREE.Vector3(...p).applyQuaternion(host.quaternion).add(host.position));
  return [waitPoint(c.legDock), onStair(c.legDock, stem.top, side), ...over];
}
/** Where she and the stair of `dock` are nearest, eased, so nobody is whisked along her rail as she turns. */
const gang = { dock: -1, rail: [0, 0] as [number, number], side: 0 };
function gangway(dock: number): typeof gang {
  const { rail, side } = touchOf(boat, docks[dock]);
  const k = gang.dock === dock ? 1 - Math.exp(-frameTime * 5) : 1;
  gang.dock = dock;
  gang.rail = [gang.rail[0] + (rail[0] - gang.rail[0]) * k, gang.rail[1] + (rail[1] - gang.rail[1]) * k];
  gang.side += (side - gang.side) * k;
  return gang;
}

// Put a customer's character where it should be at `now`: a walk along its
// node list (a bridge polyline, or the stair plus a boat seat), weighted by
// segment length so the speed reads even, with a light bob.
function placeCustomer(rider: Rider, customer: Customer, now: number, host: THREE.Object3D = boatGroup) {
  const p = transferProgress(customer, now);
  if (customer.phase === 'unloading' && p === 0) return seatDown(rider, customer, host); // waiting their turn to get off
  const obj = rider.root;
  if (obj.parent !== scene) scene.add(obj);
  sitDown(rider, false);
  const path = walkNodes(customer, host);

  // A standing customer (waiting) has a single-node path: place them there, fanned
// out along the Tambing deck so a queue reads as distinct people, not a stack.
  if (path.length < 2) {
    const stand = path[0];
    const spread = ((customer.id % 5) - 2) * 1.1;
    const yaw = docks[customer.from].yaw;
    // Called, they come part of the way down the steps, on the same line as they board by.
    const down = customer.down ?? 0;
    const beside = spread * Math.max(0, 1 - down * 4);
    if (down) stand.lerp(onStair(customer.from, stem.top, gangway(customer.from).side), down / (TRANSFER_TIME * (1 - ON_STAIR)));
    obj.position.set(stand.x + Math.cos(yaw) * beside, stand.y, stand.z - Math.sin(yaw) * beside);
    const walked = down - (rider.down ?? 0);
    rider.down = down;
    obj.rotation.set(0, walked < 0 ? yaw + Math.PI : yaw, 0);
    rider.stand.stride(walked ? down * 3 : null);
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
  // The stair's part, the step across and the boat's part each take their set share of the time, as shared/boarding.ts
  // has it, whichever seat they came from.
  if (customer.phase === 'boarding' || customer.phase === 'unloading') {
    const off = customer.phase === 'unloading';
    const [from, to] = off ? [1 - IN_BOAT, ON_STAIR] : [1 - ON_STAIR, IN_BOAT];
    const step = off ? seg.length - 2 : 1; // which leg goes across
    const first = seg.slice(0, step).reduce((a, b) => a + b, 0);
    const across = first + seg[step];
    target = p < from ? (p / from) * first : p < to ? first + ((p - from) / (to - from)) * seg[step] : across + ((p - to) / (1 - to)) * (total - across);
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
  rider.stand.stride(p > 0 && !customer.wary ? target : null);
  const toward = path[Math.min(i + 1, path.length - 1)];
  obj.rotation.set(0, Math.atan2(toward.x - obj.position.x, toward.z - obj.position.z), 0);
  const { balance } = customer;
  if (!balance || customer.phase === 'arriving' || customer.phase === 'departing') return;
  // Over they lean, from the feet, with their arms out.
  const [ox, oz] = balance.off;
  tilt.setFromUnitVectors(UP, new THREE.Vector3(ox, LEG, oz).normalize());
  obj.quaternion.premultiply(tilt);
  const k = inBoat(customer, now);
  rider.stand.teeter(Math.min(1, Math.hypot(ox, oz) * 5 + (k > 0 && k < 1 ? 0.35 : 0)), now);
}
const tilt = new THREE.Quaternion();

// A customer: a man or a woman from the village in their own colour of baju, so a crowd
// reads as distinct people.
function makeCustomer(customer: Customer): Rider {
  const look: Look = customer.tourist ? 'tourist' : customer.id % 2 && !customer.bomoh ? 'woman' : 'man';
  const shirt = customer.bomoh ? new THREE.Color('#1d1c22') : new THREE.Color().setHSL(customer.shirt, 0.5, 0.42);
  const root = new THREE.Group();
  const figure = (sit: boolean): Person => {
    const who = buildPerson(look, shirt, { seed: customer.id, sit });
    root.add(who.root);
    if (!customer.bomoh) return who;
    const s = new Solid(); // all in black, with a yellow sash, a white beard and a crocodile's tooth
    s.tube([[-0.14, 0.43, 0.08], [0, 0.27, 0.135], [0.15, 0.06, 0.12]], [[0.04, 0.01], [0.045, 0.01], [0.04, 0.01]], '#e8b32c', 8);
    s.tube([[0, 0.63, 0.075], [0, 0.58, 0.1], [0, 0.5, 0.115]], [[0.055, 0.035], [0.045, 0.03], [0.012, 0.01]], '#efece4', 10);
    s.rod([0, 0.4, 0.13], [0, 0.34, 0.15], 0.014, 0.003, '#f3edda', 7);
    who.trunk.add(s.mesh());
    return who;
  };
  // Either figure is made when first asked for: a body takes longer than a frame has to spare.
  let [up, down]: (Person | undefined)[] = [];
  const vest = vestMesh();
  return {
    root, vest, sway: newSway(),
    get stand() { return (up ??= figure(false)); },
    get sit() {
      if (!down) {
        down = figure(true);
        vest.position.y = -down.trunk.position.y;
        down.trunk.add(vest);
      }
      return down;
    },
    pose(seated) {
      (seated ? this.sit : this.stand).root.visible = true;
      const other = seated ? up : down;
      if (other) other.root.visible = false;
    },
  };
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
/** The joystick used on foot, -1 to 1: x right, y down. Dragging anywhere else looks round. */
const stick = { x: 0, y: 0 };
const DEADZONE = 0.12;
/** Lets go of every slider and joystick. */
const releases: (() => void)[] = [];
const letGo = () => { for (const r of releases) r(); };
/** iPhones now and then lose the pointerup of a lifted finger, but not its touchend: `release` when no finger is left on `pad`. */
const onLift = (pad: HTMLElement, release: () => void) => {
  releases.push(release);
  for (const ev of ['touchend', 'touchcancel'] as const) pad.addEventListener(ev, (e) => { if (!e.targetTouches.length) release(); });
};
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', letGo);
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
    onLift(track, release);
    track.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  slider('throttle', 'y');
  slider('steer', 'x');

  // On foot: a joystick to walk with.
  const pad = document.getElementById('walk-stick')!;
  const knob = pad.querySelector<HTMLElement>('.knob')!;
  let pointer: number | null = null;
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    const box = pad.getBoundingClientRect();
    const reach = (box.width - knob.offsetWidth) / 2;
    const [dx, dy] = [(e.clientX - box.left - box.width / 2) / reach, (e.clientY - box.top - box.height / 2) / reach];
    const far = Math.hypot(dx, dy);
    const k = far > 1 ? 1 / far : 1;
    knob.style.transform = `translate(${dx * k * reach}px, ${dy * k * reach}px)`;
    const push = Math.max(0, (Math.min(1, far) - DEADZONE) / (1 - DEADZONE)); // from nothing at the edge of the dead zone
    Object.assign(stick, far ? { x: (dx / far) * push, y: (dy / far) * push } : { x: 0, y: 0 });
  };
  const release = () => {
    pointer = null;
    knob.style.transform = '';
    Object.assign(stick, { x: 0, y: 0 });
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pointer = e.pointerId; // the newest finger has it: an older one may have gone unnoticed
    pad.setPointerCapture(pointer);
    move(e);
  });
  pad.addEventListener('pointermove', move);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pad.addEventListener(ev, (e) => { if (e.pointerId === pointer) release(); });
  onLift(pad, release);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());

  // A browser makes clicks only of a lone finger: with one on a joystick or a slider, a tap on any button
  // came to nothing. So a tap that overlaps another finger is clicked from here.
  const down = new Set<number>();
  const taps = new Map<number, { on: HTMLElement; shared: boolean }>();
  let clicked: { on: HTMLElement; at: number } | null = null;
  addEventListener('pointerdown', (e) => {
    down.add(e.pointerId);
    if (down.size > 1) for (const tap of taps.values()) tap.shared = true;
    const on = (e.target as Element).closest<HTMLElement>('button, a, #minimap');
    if (on && !e.defaultPrevented) taps.set(e.pointerId, { on, shared: down.size > 1 }); // one that is prevented acts at once, by itself
  });
  for (const ev of ['pointerup', 'pointercancel'] as const) addEventListener(ev, (e) => {
    down.delete(e.pointerId);
    const tap = taps.get(e.pointerId);
    taps.delete(e.pointerId);
    if (ev !== 'pointerup' || !tap?.shared || !tap.on.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
    tap.on.click();
    clicked = { on: tap.on, at: e.timeStamp };
  });
  // Should the browser send its own after all, once is enough.
  addEventListener('click', (e) => {
    if (!e.isTrusted || !clicked || e.timeStamp - clicked.at > 500 || !clicked.on.contains(e.target as Node)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  // iPhones now and then lose a pointerup: with no finger left, none is down.
  for (const ev of ['touchend', 'touchcancel'] as const) addEventListener(ev, (e) => { if (!e.touches.length) down.clear(); });
}

const layouts = worldLayouts();
const game: GameState = createGame(docks, layouts, 0);
const hud = {
  score: document.getElementById('hud-score'),
  online: document.getElementById('hud-online'),
  prompt: document.getElementById('hud-prompt'),
  speed: document.getElementById('hud-speed-value'),
  guide: document.getElementById('guide'),
  guideArrow: document.getElementById('guide-arrow'),
  guideText: document.getElementById('guide-text'),
};
let lastHud = '';
const camDir = new THREE.Vector3();

// A settled passenger: parented to the boat, so they heave with the hull, on a side bench
// facing across the aisle.
// How the boat shakes whoever is in her (shared/ragdoll.ts): the player's, and each rival taxi's.
const grip = newGrip();
const taxiGrips = new Map<number, { grip: Grip; vel: V3 }>();
/** Seconds the last frame took. */
let frameTime = 0;
/** Swing with the boat, facing `yaw` in her. */
function shaken(who: Person, s: Sway, { felt: [x, y, z] }: Grip, yaw: number, stiff = 1): void {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  stepSway(s, [x * cos - z * sin, y, x * sin + z * cos], frameTime, stiff);
  who.sway(s);
}

/** Someone out of the boat: a ragdoll until it floats, then `rise` from 0 to 1 as they come up to swim. */
interface Fall { doll: Doll; pose: Limp; clock: number; side: number; rise: number; /** Between her and this dock's stair. */ stair?: number }
function fallFrom(at: V3, yaw: number, side: number, up: number): Fall {
  const away = (v: V3) => rotate(boat.q, v);
  // The way the boat flung them, and what speed she had.
  const [x, , z] = away([side * (2.6 + Math.random()), 0, Math.max(-3, Math.min(3, grip.felt[2] * 0.3))]);
  const p = new THREE.Vector3(...at).applyQuaternion(boatGroup.quaternion).add(boatGroup.position);
  const doll = throwDoll([p.x, p.y + 0.35, p.z], yaw, [boat.vel[0] + x, up, boat.vel[2] + z], away([(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, -side * (3 + Math.random() * 3)]));
  return { doll, pose: poseOf(doll), clock: 0, side, rise: 0 };
}
/** Off the steps of `dock` a body slides back down into the river; true if they stopped this point of it. */
function stopStair(p: V3, dock: number): boolean {
  const f = landingAt(dock, gang.side);
  if (!f) return false;
  const [dx, dz] = [f.lo[0] - f.hi[0], f.lo[1] - f.hi[1]];
  const long = Math.hypot(dx, dz);
  const down = ((p[0] - f.hi[0]) * dx + (p[2] - f.hi[1]) * dz) / long;
  const across = ((p[0] - f.hi[0]) * dz - (p[2] - f.hi[1]) * dx) / long;
  const deep = DECK_Y * (1 - down / long) - p[1];
  if (Math.abs(across) > STAIR_HALF || down < 0 || deep < 0 || deep > 0.6 || p[1] < -0.2) return false;
  // Out along the slope's own normal.
  const l = Math.hypot(long, DECK_Y);
  const out = (deep * long) / l;
  p[0] += (dx / long) * out * (DECK_Y / l);
  p[1] += out * (long / l);
  p[2] += (dz / long) * out * (DECK_Y / l);
  return true;
}
/** Someone lost their footing between boat and stair: they go over the way they were leaning, and off the end of the steps. */
function slip(c: Customer): void {
  const rider = passengers.get(c.id);
  if (!rider || !c.balance) return;
  const { off: [ox, oz], v: [vx, vz] } = c.balance;
  const { yaw } = docks[c.legDock];
  // To the side of the stair they lean to, where there is water.
  const over = Math.sign(ox * Math.cos(yaw) - oz * Math.sin(yaw)) || 1;
  const [px, pz] = [Math.cos(yaw) * over * 1.3 + Math.sin(yaw) * 0.4, -Math.sin(yaw) * over * 1.3 + Math.cos(yaw) * 0.4];
  const vel: V3 = [boat.vel[0] + vx + px, 0.6, boat.vel[2] + vz + pz];
  const at = rider.root.position;
  const doll = throwDoll([at.x + ox, at.y + HIP, at.z + oz], rider.root.rotation.y, vel, [(vz + pz) / LEG, (Math.random() - 0.5) * 2, -(vx + px) / LEG]);
  const side = Math.sign(rotate(conj(boat.q), [px, 0, pz])[0]) || 1;
  rider.fall = { doll, pose: poseOf(doll), clock: 0, side, rise: 0, stair: c.legDock };
  delete c.balance;
  complain('slip', true, game.aboard[0]);
}
/** Move `root` and the limbs of `who` through a fall. True while it lasts; `at` ends up where they swim. */
function tumble(f: Fall, root: THREE.Object3D, who: Person, at: { x: number; z: number }): boolean {
  const { doll } = f;
  const facing = Math.atan2(boat.pos[0] - at.x, boat.pos[2] - at.z);
  const river = waterAt(at.x, at.z, sea, wake, 0).height;
  if (!f.rise) {
    const { beam, length } = HULLS[rig.boat].shape;
    const shove = (p: V3) => {
      if (f.stair !== undefined && stopStair(p, f.stair)) return true;
      // Once clear of the seat, not back through her side.
      if (doll.t < 0.25) return;
      const [x, y, z] = rotate(conj(boat.q), v3.sub(p, boat.pos));
      const wide = halfBeam(Math.max(0, Math.min(1, (z / length + 4) / 8))) * beam + 0.06;
      if (Math.abs(x) > wide || Math.abs(z) > 4 * length || y > 0.4 || y < -0.7) return;
      const out = v3.add(boat.pos, rotate(boat.q, [f.side * wide, y, z]));
      [p[0], p[1], p[2]] = out;
    };
    const dry = doll.wet === null;
    f.clock += frameTime;
    while (doll.t < f.clock) stepDoll(doll, () => river, shove);
    f.pose = poseOf(doll);
    [at.x, , at.z] = f.pose.hips;
    if (dry && doll.wet !== null) {
      splashAt(at.x, at.z, 7);
      noise('plop');
    }
    if ((doll.wet !== null && doll.t - doll.wet > 1.7) || doll.t > 6) f.rise = 1e-3;
  } else f.rise = Math.min(1, f.rise + frameTime / 0.8);
  const k = 1 - THREE.MathUtils.smoothstep(f.rise, 0, 1);
  const { hips } = f.pose;
  root.position.set(at.x, (hips[1] - HIP) * k + (river - 1.12) * (1 - k), at.z);
  root.rotation.set(0, facing, 0);
  who.limp(f.pose, k, facing);
  return f.rise < 1;
}
/** Head and shoulders out of the water, waving. */
function swim(root: THREE.Object3D, who: Person, { x, z }: { x: number; z: number }): void {
  root.position.set(x, waterAt(x, z, sea, wake, 0).height - 1.12, z);
  root.rotation.set(0, Math.atan2(boat.pos[0] - x, boat.pos[2] - z), 0);
  who.stride(null);
  who.wave(t);
}

function seatDown(rider: Rider, c: Customer, host: THREE.Object3D = boatGroup, by: Grip = grip) {
  if (rider.root.parent !== host) host.add(rider.root);
  sitDown(rider, true);
  rider.vest.visible = !!c.vest;
  const seat = seatOf(c, host);
  rider.root.position.set(...seat);
  rider.root.rotation.set(0, facing(seat), 0);
  shaken(rider.sit, rider.sway, by, facing(seat), 0.8 + (c.id % 5) * 0.1);
}

const party = makeParty(boatGroup, scene);
/** Those who came with whoever leads them: on what seats are left, one after the other, and by the stairs until then. */
function drawParties(swapped: boolean): void {
  const led = [...game.aboard, ...game.moving, ...game.waiting].filter((c) => c.party);
  if (!led.length) return party.show([], 0, []);
  const now = game.elapsed;
  const standing: [number, number, number, number][] = [];
  let [seated, vests] = [0, 0];
  for (const c of led) {
    const n = headsOf(c) - 1;
    const off = c.phase === 'unloading';
    if (c.phase === 'departing' || c.phase === 'arriving') continue;
    const over = c.phase === 'aboard' ? Math.min(n, Math.floor((now - c.boardedAt) / 0.3)) : off ? n - Math.min(n, Math.max(0, Math.floor((now - c.moveAt) / 0.3))) : 0;
    seated += over;
    if (c.vest) vests += over;
    const dock = off ? c.legDock : c.from;
    const at = waitPoint(dock);
    if (over === n || Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > 220) continue;
    const { yaw } = docks[dock];
    // Close together behind whoever leads them; past ten, the rest are on their way.
    for (let i = 0; i < Math.min(10, n - over); i++) {
      const [beside, back] = [((i % 5) - 2) * 0.62 + (i > 4 ? 0.3 : 0), 0.75 + Math.floor(i / 5) * 0.7];
      standing.push([at.x + Math.cos(yaw) * beside - Math.sin(yaw) * back, at.y, at.z - Math.sin(yaw) * beside - Math.cos(yaw) * back, yaw + ((i * 7) % 5) * 0.12 - 0.24]);
    }
  }
  const taken = new Set([...game.aboard, ...game.overboard, ...game.moving.filter((c) => c.phase === 'boarding' || c.phase === 'unloading')].map((c) => c.seat));
  const free = swapped ? [] : seatsOf(rig.boat, rig.inside).slice(0, game.seats).filter((_, i) => !taken.has(i));
  party.show(free.slice(0, seated), vests, standing);
}

/** How near a jetty its people are made, metres: they are drawn from 220, and walk off through the village. */
const MET = 400;
function syncPassengers() {
  const live = new Set<number>([...game.waiting, ...game.moving, ...game.aboard, ...game.overboard, ...traffic.taxis.flatMap((x) => x.crew)].map((c) => c.id));
  for (const [id, rider] of passengers) {
    if (!live.has(id)) {
      rider.root.removeFromParent();
      rider.root.traverse((o) => { if (o instanceof THREE.Mesh && o !== rider.vest) o.geometry.dispose(); });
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
  // One new body a frame, and none for who is far off: they are not drawn there.
  let made = false;
  const ready = (c: Customer, ...near: [x: number, z: number][]): Rider | undefined => {
    if (passengers.has(c.id)) return passengers.get(c.id);
    if (made || near.every(([x, z]) => Math.hypot(x - camera.position.x, z - camera.position.z) > MET)) return;
    made = true;
    return ensure(c);
  };
  for (const c of [...game.waiting, ...game.moving]) {
    const rider = ready(c, ...[c.from, c.to].map((d): [number, number] => [docks[d].pos[0], docks[d].pos[2]]));
    if (rider) placeCustomer(rider, c, game.elapsed);
  }
  for (const c of game.aboard) seatDown(ensure(c), c);

  for (const c of game.overboard) {
    const rider = ensure(c);
    if (rider.root.parent !== scene) scene.add(rider.root);
    sitDown(rider, false);
    if (rider.fall && !tumble(rider.fall, rider.root, rider.stand, c.fell!)) rider.fall = undefined;
    if (!rider.fall) swim(rider.root, rider.stand, c.fell!);
  }
  if (!net) traffic.taxis.forEach((x, i) => {
    const host = taxiCrafts[i].root;
    const { q, vel } = x.v.body;
    const g = taxiGrips.get(i) ?? { grip: newGrip(), vel };
    taxiGrips.set(i, g);
    if (frameTime > 0) stepGrip(g.grip, jolt(q, g.vel, vel, frameTime), frameTime);
    g.vel = [...vel];
    for (const c of x.crew) {
      const rider = ready(c, [x.v.body.pos[0], x.v.body.pos[2]]);
      if (!rider) continue;
      if (c.phase === 'aboard') seatDown(rider, c, host, g.grip);
      else placeCustomer(rider, c, game.elapsed, host);
    }
  });

  // Nobody can be made out from across the river.
  const swapped = fitted().boat !== rig.boat || fitted().inside !== rig.inside; // no seats for them on a boat only tried on
  cargoAboard.visible = !swapped;
  drawParties(swapped);
  drawGuests(camera.position);
  for (const { root } of passengers.values()) root.visible = root.parent === boatGroup ? !swapped : root.parent !== scene || Math.hypot(root.position.x - camera.position.x, root.position.z - camera.position.z) < 220;

  const sos = game.overboard.filter((c) => !passengers.get(c.id)?.fall).map((c): Beacon => ({ x: c.fell!.x, z: c.fell!.z, kind: 3 }));
  const starts = net || race ? [] : COURSES;
  showStarts(!!starts.length);
  const seen = sights().filter((s) => !s.wild || Math.hypot(s.x - boat.pos[0], s.z - boat.pos[2]) > 55); // no sign over him: he is to be looked for
  setLabels(ashore?.town && !bird ? (Math.hypot(ashore.w.u - CAR.x, ashore.w.v - CAR.z) < 45 ? [{ text: '🚙 Round Bandar', look: 'sight', x: CAR.x, y: 4.5, z: CAR.z }] : []) : ashore && !PORTAL && homeOnFoot() && !inHouse() && !jump && !climb ? [{ text: '🎮 Play with friends', look: 'sight', ...ON_TV }] : race || ashore || scope ? [] : [
    ...calls(),
    ...grumbles(),
    ...starts.filter((c) => within(c.start.x, c.start.z, NAMED)).map((c): Label => ({ text: c.name, look: 'race', x: c.start.x, y: 7.5, z: c.start.z })),
    ...seen.filter((q) => within(q.x, q.z, BOUND)).map((q): Label => ({ text: `📷 ${q.name}`, look: 'sight', x: q.x, y: 5, z: q.z })),
    ...[...(serving() ? [] : goals().deliver)].filter((i) => i !== game.docked && within(docks[i].pos[0], docks[i].pos[2], BOUND)).map((i): Label => ({ text: `📍 ${docks[i].name}`, look: 'sight', x: docks[i].pos[0], y: 6.4, z: docks[i].pos[2] })),
    ...LANDMARKS.filter((l) => within(l.x, l.z, NAMED)).map((l): Label => ({ ...l, look: 'sight' })),
    ...(serving() || net ? [] : quayside.flatMap((l): Label[] => {
      const { x, z } = onStair(l.from, 0);
      return within(x, z, 60) ? [{ text: '📦', look: 'sight', x, y: 6.4, z }] : [];
    })),
  ], camera.position, 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  if (race) {
    setHoops(gateHoops(race));
    placeBeacons(sos);
    return;
  }
  setHoops([]);
  const g = goals();
  const mark = (dock: number, kind: 0 | 1): Beacon => {
    const p = onStair(dock, 0);
    return { x: p.x, z: p.z, kind };
  };
  placeBeacons([
    ...sos,
    ...starts.map(({ start: { x, z } }): Beacon => ({ x, z, kind: 2 })),
    ...seen.map(({ x, z }): Beacon => ({ x, z, kind: 4 })),
    ...waypoints.slice(0, 1).map(({ x, z }): Beacon => ({ x, z, kind: 5 })),
    ...errands().filter((e) => Math.hypot(e.x - boat.pos[0], e.z - boat.pos[2]) > 30).map(({ x, z }): Beacon => ({ x, z, kind: 3 })),
    ...[...g.deliver].map((d) => mark(d, 0)),
    ...[...g.pickup].filter((d) => !g.deliver.has(d)).map((d) => mark(d, 1)),
  ]);
}

/** What customers shout from the stairs: locals, visitors, and either when they are running out
 * of patience or will not get into an open boat. */
const SHOUTS = {
  local: ['Bang, sini bang! 👋', 'Perahu! Perahu! 🛶', 'Ambil ku, bang! 🙋', 'Lapar ku sudah, bang 🍜', 'Bang hensem, sini! 😘', 'Jangan tah jual mahal 😏', 'Kadai kan tutup sudah! 🏃', 'Ku bayar labih, janji! 🤞', 'Bah, bila kan jalan? 😌', 'Panas eh, malating ku 🥵', 'Bini ku manunggu! 😰', 'Au bah, sini saja 😄'],
  tourist: ['Hello! Over here! 👋', 'Boat, please! 🛶', 'Is this the queue? 🤔', 'I only have selfies 🤳', 'Take my money! 💵', 'Ambuyat tour? 🥢'],
  late: [['Lakas bang! Lakas! 😫', 'Barakar ku sudah di sini 🌳', 'Sampai babulu ku manunggu 🐒', 'Bah, tidur dulu ku 😴'], ['Hurry, please! 😫', 'I have grown roots 🌳', 'My flight is today! ✈️']],
  wet: [['Mana bumbungnya, bang? ☔', 'Kan mandi kah ku ani? 🚿', 'Rambut ku baru set! 💇'], ['Got a roof? ☔', 'I showered already 🚿']],
  bomoh: ['Ku bomoh buaya, bang 🧿', 'Kanal ku tu, si Buaya 🐊', 'Jangan takut, ku ada 😌'],
  cashless: [['Berangan saja ku ada 🍌', 'Nada usin tunai, bang 😅', 'Dompet ku tinggal di rumah 🫣'], ['Do you take berangan? 🍌', 'No cash, sorry! 😅']],
};
/** From a boat in trouble, for the river assistance. */
const MAYDAY: Record<Trouble, string[]> = {
  flipped: ['Tulung! Tabalik perahu ku! 😱', 'Sajuk eh aing ani 🥶'],
  holed: ['Bucur perahu ku! 🪣', 'Lakas bang, masuk aing sudah 😰'],
  dry: ['Kahabisan minyak ku 😅', 'Lupa mengisi minyak tadi ⛽'],
};
/** Seconds between shouts at one stair, and how long each stays up. */
const [CALL_EVERY, CALL_FOR, EARSHOT] = [3.6, 2.5, 110];
/** What people are talking about (shared/gossip.ts), and what was said last at each stair. */
const news: News[] = [];
const talk = new Map<number, { turn: number; text: string; news: boolean }>();
const nearestDock = (x: number, z: number): number => docks.reduce((a, d, i) => (Math.hypot(d.pos[0] - x, d.pos[2] - z) < Math.hypot(docks[a].pos[0] - x, docks[a].pos[2] - z) ? i : a), 0);
/** Something worth telling has happened, here or where `v` is. */
const spread = (topic: Topic, who?: string, at: readonly number[] = [boat.pos[0], boat.pos[2]]): void => { if (!net) tell(news, topic, who, nearestDock(at[0], at[1]), t); };
/** What there is to do here that the player has not tried yet. */
function tips(): Tip[] {
  const { food, permits, certified } = rig.papers;
  const tried: Partial<Record<Tip, boolean>> = {
    food: food.on || food.done > 0, village: rig.company.plots.some(Boolean), hire: rig.company.staff.length > 0, careers: certified.length > 0, permits: Object.keys(permits).length > 0,
    fishing: Object.keys(rig.hoard.book).length > 0, races: Object.keys(bestTimes).length > 0, drum: !!bestTimes['Regatta Kampong Ayer'], seaplane: rig.owned.includes('seaplane'),
    design: !!rig.style.drawing, hens: rig.coop.length > 0, coconuts: !!rig.hoard.book.kelapa, bottles: rig.bottles > 0, berangan: rig.berangan.joined,
  };
  return TIPS.filter((k) => !tried[k]);
}
/** Something to say at a dock: news that has got there, the shows if they are near, or what everybody knows about a rival. */
function rumour(dock: number): Item | null {
  const fresh = heardAt(news, dock, t);
  const shows = showTalk(new Date());
  const roll = Math.random();
  const untried = net ? [] : tips();
  if (Math.random() < 0.08 + 0.02 * untried.length) return { topic: untried[Math.floor(Math.random() * untried.length)] };
  if (shows.length && roll < 0.35) return shows[Math.floor(Math.random() * shows.length)];
  if (fresh.length && roll < 0.85) return fresh[Math.floor(Math.random() * fresh.length)];
  if (net) return null; // no rivals there
  const by = [...traffic.taxis].sort((a, b) => b.earned - a.earned);
  const wild = traffic.taxis.filter((x) => x.greed >= 0.4);
  const known: Item[] = [
    ...(by[0].earned ? [{ topic: 'top', who: by[0].v.name }, { topic: 'slow', who: by[by.length - 1].v.name }] as Item[] : []),
    { topic: roll < 0.95 ? 'wild' : 'snatch', who: wild[Math.floor(Math.random() * wild.length)].v.name },
  ];
  return known[Math.floor(Math.random() * known.length)];
}
/** The speech bubble up now: one customer at a time, at the nearest stairs where any wait, and only in earshot. */
function calls(): Label[] {
  const away = (i: number) => Math.hypot(boat.pos[0] - docks[i].pos[0], boat.pos[2] - docks[i].pos[2]);
  const nearest = game.waiting.reduce((a, c) => (a < 0 || away(c.from) < away(a) ? c.from : a), -1);
  return (nearest < 0 || game.docked === nearest || away(nearest) > EARSHOT ? [] : [nearest]).flatMap((i): Label[] => {
    const queue = game.waiting.filter((c) => c.from === i);
    const beat = t / CALL_EVERY + i * 0.37;
    const [turn, into] = [Math.floor(beat), (beat % 1) * CALL_EVERY];
    const c = queue[turn % queue.length];
    const at = c && passengers.get(c.id)?.root.position;
    if (!at || into > CALL_FOR) return [];
    const mood = c.tourist ? 1 : 0;
    const say = refusing(game) ? SHOUTS.wet[mood] : cannotPay(game, c) ? SHOUTS.cashless[mood] : !c.first && patience(game) - (t - c.waitSince) < 20 ? SHOUTS.late[mood] : c.bomoh ? SHOUTS.bomoh : c.tourist ? SHOUTS.tourist : SHOUTS.local;
    // Every other time it is not the boat they talk to, but each other: some news, and what the next one makes of it.
    let last = talk.get(i);
    if (last?.turn !== turn) {
      const item = turn % 4 === 1 && !c.first ? rumour(i) : null;
      const reply = turn % 4 === 2 && last?.news && last.turn === turn - 1 && queue.length > 1;
      last = { turn, news: !!item, text: item ? lineOf(item, !!c.tourist, Math.random()) : reply ? replyOf(!!c.tourist, Math.random()) : say[(turn + c.id) % say.length] };
      talk.set(i, last);
    }
    return [{ text: last.text, look: 'bubble', x: at.x, y: at.y + 1.8, z: at.z, size: Math.min(1, 0.3 + into * 5) }];
  });
}

/** What passengers say about the ride: locals, then visitors. */
const GRIPES = {
  shaken: [['Bisai-bisai, bang! 😱', 'Tacabut jantung ku! 💔', 'Kan lumba kah ani? 🏁', 'Gugur gigi palsu ku! 🦷', 'Mama! Mau balik! 😭', 'Ampun bang, ampun! 🙏', 'Kajar-kajar lutut ku! 🦵', 'Tinggal nyawa ku di belakang 👻', 'Membari tungkal! 😖'], ['Slow down! 😱', 'I left my soul back there 👻', 'I feel sick… 🤢', 'Is this the fast ferry? 😵']],
  fast: [['Memius eh! 💨', 'Ijap ku! 😳', 'Telakap karang tudung ku ni 🧕', 'Kajar-kajar lutut ku 🦵'], ['Whoa, fast! 💨', 'Hold my hat! 👒', 'Best ride ever! 🤩']],
  crash: [['Aduh, kapala ku! 🤕', 'Mak oi! 😵', 'Lesen beli di mana, bang? 😤', 'Mata di mana, bang? 👀', 'Atu tiang, bukan jalan! 🤦', 'Banjul sudah dahi ku 🥚'], ['Ouch! My head! 🤕', 'Where did you get your licence? 😤', 'That was a whole village! 🤦', 'Can you even drive? 😳']],
  slip: [['Eh! Tagalincir ia! 😱', 'Pigang bang, pigang! ✋', 'Rapat sikit, bang! 🛶'], ['They slipped! 😱', 'Hold the boat still! ✋']],
  gone: [['Eh! Ada urang gugur! 😱', 'Bang, kurang satu! ☝️', 'Bah, mandi sungai tah ia 🏊'], ['Someone fell in! 😱', 'We are one short! ☝️', 'Was that on purpose? 😳']],
  help: [['Tolong bang! 🆘', 'Ada buaya kah sini? 🐊', 'Basah telefon ku! 📱', 'Nda ku pandai barenang! 😭'], ['Help! 🆘', 'Are there crocodiles? 🐊', 'My phone! 📱']],
  buaya: [['BUAYAAA! 🐊😱', 'Atu bukan kayu, bang! 🪵', 'Lakas bang! Ia liat ku! 👀', 'Manis ku, bang, jangan ku dulu 😭', 'Angkat kaki! Angkat kaki! 🦶'], ['CROCODILE! 🐊😱', 'That is NOT a log! 🪵', 'It winked at me! 😳', 'I taste terrible! 😭']],
  robbed: [['Selipar ku! Baru bali! 🩴😭', 'Balikkan selipar ku! 😡', 'Sabalah saja diambilnya! 🩴', 'Bang, ganti selipar ku! 💸'], ['My flip-flop! 🩴😭', 'He took the left one! 😡', 'Is there a refund? 🩴']],
  bomoh: [['Bah, balik tah kau 🧿', 'Assalamualaikum, Buaya 🐊', 'Kawan lama ku tu 😌', 'Jangan kacau urang ah ☝️'], ['Hello, old friend 🐊']],
  picture: [['Cantik eh! 📸'], ['Beautiful! 📸', 'One more! 🤳', 'Hold still, please! 📷', 'My mother will love this 🥹', 'Is my finger on the lens? 🤔', 'This one is going on the fridge 🧲']],
  soaked: [['Basah kuyup ku! 🥶', 'Macam ikan masin ku 🐟', 'Minta diskaun, bang! 😤', 'Ganti tilam ku saja 😒'], ['I am soaked! 🥶', 'I want a discount! 😤', 'There is a fish in my shirt 🐟']],
  wet: [['Hujan bang! Basah! 🌧️', 'Mandi parcuma ku 🚿', 'Bajemur sia-sia kain ku 👕'], ['We are getting wet! 🌧️', 'Free shower, thanks 🚿']],
  stuck: [['Napa baranti? 🤨', 'Abis minyak kah? ⛽', 'Bang, tidur kah? 😴', 'Kan mamancing kah kitani? 🎣', 'Lidut jua eh 🐌', 'Gagas jua ku ni ⏰', 'Kan beria ku ni 😣'], ['Why have we stopped? 🤨', 'Is this the tour? 📸', 'Are you asleep? 😴']],
  late: [['Lama jua ani… 😩', 'Jauh lagi kah, bang? 🥱', 'Barjanggut ku sudah 🧔', 'Panyu pun laju lagi 🐢', 'Lidut jua eh 🐌', 'Betabiat eh 😤'], ['Are we there yet? 🥱', 'A turtle just passed us 🐢', 'I was young when we left 👴']],
  fire: [['Api! Api! 🔥😱', 'Bang, satay kah kitani? 🍢', 'Siram bang, siram! 🪣', 'Tabakar bulu kaki ku! 🦵🔥', 'Bomba! Bombaaa! 🚒'], ['Fire! Fire! 🔥😱', 'Is it meant to smoke? 😳', 'I did not order barbecue 🍢', 'Water! Anyone! 🪣']],
};
type Gripe = keyof typeof GRIPES;
let grumble: { id: number; text: string; at: number } | null = null;
const GRUMBLE_FOR = 2.8;
/** One of them speaks up; a new one waits its turn unless it `cuts` in. */
function complain(about: Gripe, cuts = false, c = game.aboard[Math.floor(Math.random() * game.aboard.length)]): void {
  if (!c || (grumble && t - grumble.at < (cuts ? 0.8 : GRUMBLE_FOR + 1.5))) return;
  const list = GRIPES[about][c.tourist ? 1 : 0].filter((s) => s !== grumble?.text);
  grumble = { id: c.id, text: list[Math.floor(Math.random() * list.length)] ?? GRIPES[about][0][0], at: t };
}
/** Seconds she has lain still with people aboard, and when the milder complaints were last made. */
let [idle, moaned] = [0, 0];
/** Metres a second that they remark on. */
const FAST = 11;
function listen(dt: number): void {
  if (!net) listenToTaxis();
  idle = game.aboard.length && game.docked === null && horizontalSpeed(boat) < 1 && !helped() ? idle + dt : 0;
  if (!game.aboard.length) return;
  if (myFire()) return complain('fire');
  if (grip.lost > 0.25 || load(grip) > 6.5) complain('shaken');
  gossip();
  if (t - moaned < 14) return;
  const about: Gripe | null = air.rain > 0.4 && !hasRoof(rig) ? 'wet' : idle > 10 && !atSight() ? 'stuck' : game.aboard.some((c) => !touring(c) && t - c.boardedAt > 100) ? 'late' : horizontalSpeed(boat) > FAST ? 'fast' : null;
  if (!about) return;
  moaned = t;
  complain(about);
}
/** On a quiet stretch they pass on what they heard where they got in, and someone else aboard has a word to say about it. */
let [gossiped, answer] = [0, null as { id: number; text: string; at: number } | null];
function gossip(): void {
  if (grumble && t - grumble.at < GRUMBLE_FOR) return;
  if (answer && t > answer.at) {
    if (game.aboard.some((c) => c.id === answer!.id)) grumble = { ...answer, at: t };
    answer = null;
    return;
  }
  if (t - gossiped < 20 || t - moaned < 5 || (grumble && t - grumble.at < 8)) return;
  gossiped = t;
  const c = game.aboard[Math.floor(Math.random() * game.aboard.length)];
  const item = rumour(c.from);
  if (!item) return;
  grumble = { id: c.id, text: lineOf(item, !!c.tourist, Math.random()), at: t };
  const other = game.aboard.find((o) => o !== c);
  if (other) answer = { id: other.id, text: replyOf(!!other.tourist, Math.random()), at: t + GRUMBLE_FOR + 0.3 };
}
/** What a rival shouts when the player, as the crocodile, comes for his slippers. */
const BUAYA = ['Buayaaa! 🐊😱', 'Selipar ku! 🩴😭', 'Lari! Lari! 💨', 'Ku balik menoreh saja 😭', 'Atu bukan kayu! 🪵'];
/** What each was up to when last looked at. */
const taxiWas = new Map<Taxi, { earned: number; crew: number; riders: Customer[]; alight: boolean; charred: boolean }>();
function listenToTaxis(): void {
  for (const x of traffic.taxis) {
    const was = taxiWas.get(x);
    const now = { earned: x.earned, crew: x.crew.length, riders: [...x.crew], alight: !!fireOn(traffic, x.v.body), charred: x.charred };
    taxiWas.set(x, now);
    if (!was) continue;
    if (x.earned > was.earned && rig.company.staff.includes(traffic.taxis.indexOf(x))) {
      cutOf(rig.company, x.earned - was.earned);
      saveCareer();
      if (phonePage === 'village' && !tapping) paintVillage();
    }
    for (const c of was.riders) if (!x.crew.includes(c)) carry(news, c.from, c.to);
    if (now.alight && !was.alight) spread('fire', x.v.name, x.v.at);
    if (now.crew > was.crew && Math.hypot(x.v.at[0] - boat.pos[0], x.v.at[1] - boat.pos[2]) < 70) spread('snatch', x.v.name, x.v.at);
  }
}
/** Their bubbles: whoever aboard is speaking, and everyone in the water calling in turn. */
function grumbles(): Label[] {
  const up = (into: number) => Math.min(1, 0.3 + into * 5);
  const said: Label[] = [];
  const rider = grumble && t - grumble.at < GRUMBLE_FOR ? passengers.get(grumble.id) : undefined;
  if (rider?.root.parent === boatGroup && rider.root.visible) {
    const { x, y, z } = new THREE.Vector3(0, 1.0, 0).applyQuaternion(rider.sit.trunk.getWorldQuaternion(new THREE.Quaternion())).add(rider.root.getWorldPosition(new THREE.Vector3()));
    said.push({ text: grumble!.text, look: 'bubble', x, y, z, size: up(t - grumble!.at), near: true });
  }
  const lame = traffic.casualty;
  if (rescuer && lame && lame.done === null && !lame.righting && lame.line === null && (t / 5) % 1 < 0.6) {
    const list = MAYDAY[lame.trouble];
    said.push({ text: list[Math.floor(t / 5) % list.length], look: 'bubble', x: lame.v.at[0], y: lame.v.body.pos[1] + 2.6, z: lame.v.at[1] });
  }
  if (scream && t - scream.at < GRUMBLE_FOR) said.push({ text: scream.text, look: 'bubble', x: scream.x, y: scream.y, z: scream.z, size: up(t - scream.at) });
  for (const c of game.overboard) {
    const beat = (t + c.id * 1.3) / 3;
    const into = (beat % 1) * 3;
    const r = passengers.get(c.id);
    if (!r || r.fall || into > 2) continue;
    const list = GRIPES[c.robbed ? 'robbed' : c.hunted ? 'buaya' : 'help'][c.tourist ? 1 : 0];
    said.push({ text: list[Math.floor(beat) % list.length], look: 'bubble', x: r.root.position.x, y: r.root.position.y + 1.95, z: r.root.position.z, size: up(into), near: true });
  }
  return said;
}

/** They are at the sight, or among the crocodile's thickets: lying still is what they want. */
const atSight = () => !!shoot || sights().some((s) => Math.hypot(s.x - boat.pos[0], s.z - boat.pos[2]) < Math.max(s.r, s.wild ? 60 : 0));
/** The next sight of every tour aboard. */
const sights = () => game.aboard.filter(touring).map(sightOf);
const sightOf = (c: Customer) => {
  const s = TOURS[c.tour!].stops[c.stop ?? 0];
  return s.wild && !net && croc.haunt === 0 ? { ...s, x: croc.x, z: croc.z } : s;
};

// Where to go: docks a passenger aboard wants (deliver) and docks with someone
// waiting (pickup). Drives the beacons, the guide arrow and both maps.
function goals(): { deliver: Set<number>; pickup: Set<number> } {
  return { deliver: new Set([...game.aboard.filter((c) => !touring(c)).map((c) => c.to), ...hold.map((l) => l.to), ...orders.map((o) => (o.taken === null ? o.from : o.to))]), pickup: new Set(game.waiting.map((c) => c.from)) };
}

// Maps: north up, so the city (-x) is at the top and down river (-z) to the right. The minimap can rotate
// so the boat's bow points up (centred on the boat, zoomed in); the big map is the
// whole world, north up, with names.
const mini = document.getElementById('minimap') as HTMLCanvasElement | null;
const bigCanvas = document.getElementById('bigmap-canvas') as HTMLCanvasElement | null;
const ROT_KEY = 'water-taxi:maprot';
let mapRotates = localStorage.getItem(ROT_KEY) === '1';
/** Metres the minimap shows from the boat: turning with her, and north up. */
const MINI_REACH = [185, 320];
/** Where the player is: in the air, on foot, or in the boat. */
const self = (): [number, number] => (bird ? [bird.x, bird.z] : ashore ? standing(ashore) : [boat.pos[0], boat.pos[2]]);
/** Where a spot of the page is on the river, by the phone's map as last drawn; and how many metres a pixel of the page is there. */
let mapPoint = (_e: { clientX: number; clientY: number }): [number, number] => [0, 0];
let mapMetres = 1;
function drawMap(cv: HTMLCanvasElement | null, big: boolean) {
  const c = cv?.getContext('2d');
  if (!cv || !c) return;
  // As many dots as the screen has; drawn in units of our own, so a name is as big on any of them.
  const wide = cv.clientWidth;
  if (!wide) return;
  const fine = Math.min(3, devicePixelRatio || 1);
  const [dw, dh] = [Math.round(wide * fine), Math.round(cv.clientHeight * fine)];
  if (cv.width !== dw || cv.height !== dh) [cv.width, cv.height] = [dw, dh];
  const size = big ? wide * (wide > 420 ? 1.3 : 1.6) : 160;
  const tall = (size * dh) / dw;
  c.setTransform(dw / size, 0, 0, dw / size, 0, 0);
  const half = Math.min(size, tall) / 2;
  const rotate = !big && mapRotates;
  const k = big ? (half / WHOLE.reach) * view.zoom : half / MINI_REACH[rotate ? 0 : 1];
  const close = big && view.zoom > 2.4; // near enough for everybody's name
  const [bx0, bz0] = self();
  const [cx, cz] = big ? [view.x, view.z] : [bx0, bz0];
  const yaw = bird?.yaw ?? (ashore ? ashore.yaw + axes(ashore) : null) ?? Math.atan2(2 * (boat.q[3] * boat.q[1] + boat.q[0] * boat.q[2]), 1 - 2 * (boat.q[1] * boat.q[1] + boat.q[0] * boat.q[0]));
  // Rotating the map by yaw + PI turns the bow to screen-up (see arrow below).
  const phi = rotate ? yaw + Math.PI : Math.PI / 2;
  const [cp, sp] = [Math.cos(phi), Math.sin(phi)];
  const at = (x: number, z: number): [number, number] => {
    const [dx, dz] = [(x - cx) * k, (z - cz) * k];
    return [size / 2 + dx * cp - dz * sp, tall / 2 + dx * sp + dz * cp];
  };
  if (big) { // always north up
    const edge = cv.getBoundingClientRect();
    mapMetres = size / edge.width / k;
    mapPoint = (e) => [((e.clientY - edge.top) - edge.height / 2) * mapMetres + cx, (edge.width / 2 - (e.clientX - edge.left)) * mapMetres + cz];
  }
  const shown = (px: number, py: number) => px > -12 && py > -12 && px < size + 12 && py < tall + 12;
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
  c.fillStyle = LAND;
  c.fillRect(0, 0, size, tall);
  c.save();
  c.transform(k * cp, k * sp, -k * sp, k * cp, ...at(0, 0));
  drawChart(c, k);
  c.restore();
  dot(RIPAS.x, RIPAS.pylonZ, big ? 6 : 3, '#e3a92b');
  for (const i of ISLANDS) dot(i.x, i.z, Math.max(2, i.r * k), '#4f8550');
  if (big || police) {
    c.setLineDash([5, 5]);
    for (const q of CLOSED) ring(q.x, q.z, q.r * k, '#ff6a5c');
    c.setLineDash([]);
  }
  dot(JONG_BATU.x, JONG_BATU.z, Math.max(3, JONG_BATU.rx * k), '#b98a63');
  const g = goals();
  const [bx, by] = at(bx0, bz0);
  // Names keep off the icons too.
  const marked = [...SERVICES, ...(close ? [...PLACES, ...COURSES.map((q) => q.start)] : [])];
  const labels = (big ? marked : []).map((q): [x: number, y: number, w: number] => {
    const [px, py] = at(q.x, q.z);
    return [px - 14, py + 8, 28];
  });
  c.font = '650 21px system-ui';
  /** Write a name on the big map beside (px, py), to its right or `left`, on the nearest free line, trying above and below in
   * turn; with no room near its place it is left out until one zooms in, unless it is `needed`. */
  const write = (text: string, [px, py]: [number, number], gap: number, color = '#fff', left = false, needed = close) => {
    if (!shown(px, py)) return;
    const w = c.measureText(text).width;
    const x = Math.max(6, Math.min(size - w - 6, left ? px - gap - w : px + gap));
    let y = py + 8;
    for (let n = 1; labels.some(([lx, ly, lw]) => Math.abs(ly - y) < 21 && x < lx + lw + 6 && lx < x + w + 6); n++) {
      if (n > (needed ? 24 : 7)) return;
      y = py + 8 + (n % 2 ? -4 : 4) * Math.ceil(n / 2);
    }
    labels.push([x, y, w]);
    c.strokeStyle = 'rgba(11, 27, 43, 0.9)';
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  };
  if (big) {
    write('Jong Batu', at(JONG_BATU.x, JONG_BATU.z), 18, '#f0cfae', true);
    write('Paya Bakau', at(SWAMP.x, SWAMP.z), 20, '#cdf09e');
  }
  docks.forEach((d, i) => {
    const want = g.deliver.has(i);
    const wait = g.pickup.has(i);
    if (want) ring(d.pos[0], d.pos[2], big ? 11 : 7, '#ffd23f');
    else if (wait && big) ring(d.pos[0], d.pos[2], 11, '#6ee27a');
    dot(d.pos[0], d.pos[2], big ? 5 : 3, want ? '#ffd23f' : wait ? '#6ee27a' : '#8fd3ff');
    const [px, py] = at(d.pos[0], d.pos[2]);
    if (big) {
      const n = game.waiting.filter((w) => w.from === i).length;
      // Names go on the water side of their jetty, nudged past any already written.
      write(`${d.name.replace(/^Kg /, '')}${n ? ` (${n})` : ''}`, [px, py], 13, want ? '#ffe07a' : wait ? '#a8f5b0' : '#fff', Math.cos(d.yaw) > 0.5, want || close);
    }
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
  for (const q of RAMPS) dot(q.x, q.z, Math.max(big ? 6 : 2.5, RAMP.half * k), '#ffb03a');
  if (race) {
    c.strokeStyle = '#ff7a2f';
    c.lineWidth = big ? 4 : 2;
    c.beginPath();
    for (const q of race.course.gates.slice(race.racers[0].gate)) c.lineTo(...at(q.x, q.z));
    c.stroke();
    race.course.gates.forEach((q, i) => dot(q.x, q.z, big ? 7 : 3, i < race!.racers[0].gate ? '#8a8a8a' : '#ff7a2f'));
  }
  // Services, race starts, sights, and who else is about.
  const icon = (x: number, z: number, text: string, color: string, name = '') => {
    if (!big) return dot(x, z, 3, color);
    const [px, py] = at(x, z);
    if (!shown(px, py)) return;
    dot(x, z, close ? 17 : 13, color);
    c.font = `${close ? 20 : 15}px system-ui`;
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.fillText(text, px, py + (close ? 7 : 5));
    c.textAlign = 'left';
    c.font = '650 21px system-ui';
    if (close && name) write(name, [px, py], 22, '#ffe9c4');
  };
  // From afar only what one may need in a hurry; the rest once one looks closer.
  for (const p of PLACES) if (close) icon(...fromPlace(p, 0, p.kind === 'resort' ? -20 : 10), KINDS[p.kind].icon, '#b0702c', p.name);
  for (const v of SERVICES) icon(v.x, v.z, SERVICE_ICON[v.kind], SERVICE_COLOR[v.kind] ?? '#a83a5e', v.name.split(',')[0]);
  icon(HOME.x + 12, HOME.z, '🏠', '#2f7d6b', 'Home');
  icon(JONG.x, JONG.z, '⛵', '#8a5a2c');
  if (!net && !bird?.swim) icon(sighted.x, sighted.z, '🐊', '#4f6b2a'); // where he was last seen
  if (!net) {
    if (!race && (close || !big)) for (const q of COURSES) icon(q.start.x, q.start.z, '🏁', '#e0662a', q.name);
    traffic.taxis.forEach((x, i) => dot(...x.v.at, big ? 5 : 2.5, rig.company.staff.includes(i) ? '#7df09a' : '#ff8a5c'));
    for (const v of traffic.police) dot(...v.at, big ? 5 : 2.5, '#4d86ff');
    dot(...traffic.brigade.v.at, big ? 6 : 3, '#ff2b2b');
    for (const v of traffic.cargo) dot(...v.at, big ? 5 : 2.5, '#c9a06a');
    if (!serving()) for (const l of close ? quayside : []) c.fillText('📦', ...((q) => [q[0] - 8, q[1] - 12] as [number, number])(at(docks[l.from].pos[0], docks[l.from].pos[2])));
    for (const e of errands()) icon(e.x, e.z, e.icon, '#d8322a');
    for (const { body } of traffic.fires) icon(body.pos[0], body.pos[2], '🔥', '#ff5a1f');
    dot(...traffic.regatta.v.at, big ? 6 : 3, '#ffd23f');
    dot(...traffic.ship.at, big ? 8 : 4, '#ffffff');
    if (traffic.tow) dot(...traffic.tow.v.at, big ? 6 : 3, '#ffb347');
  }
  for (const q of sights()) icon(q.x, q.z, '📷', '#1f9c90');
  for (const q of game.overboard) dot(q.fell!.x, q.fell!.z, big ? 8 : 4, '#ff3b30');
  if (waypoints.length) {
    c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    c.lineWidth = big ? 4 : 2;
    c.setLineDash(big ? [12, 9] : [5, 4]);
    c.beginPath();
    c.moveTo(bx, by);
    for (const w of waypoints) c.lineTo(...at(w.x, w.z));
    c.stroke();
    c.setLineDash([]);
    waypoints.forEach((w, i) => {
      const [px, py] = at(w.x, w.z);
      dot(w.x, w.z, big ? 17 : 5, '#ffffff');
      if (!big) return;
      c.fillStyle = '#c2185b';
      c.font = '800 22px system-ui';
      c.textAlign = 'center';
      c.fillText(String(i + 1), px, py + 8);
      c.textAlign = 'left';
    });
  }
  for (const r of [...remoteBoats.values(), ...rivals]) dot(r.pose.pos[0], r.pose.pos[2], big ? 4 : 2.5, '#ff8a5c');
  const a = yaw - phi;
  c.fillStyle = '#fff';
  c.beginPath();
  const s = big ? 3.2 : 1.6;
  c.strokeStyle = '#0b1b2b';
  c.lineWidth = big ? 3 : 2;
  c.moveTo(bx + Math.sin(a) * 6 * s, by + Math.cos(a) * 6 * s);
  c.lineTo(bx + Math.sin(a + 2.5) * 4 * s, by + Math.cos(a + 2.5) * 4 * s);
  c.lineTo(bx + Math.sin(a - 2.5) * 4 * s, by + Math.cos(a - 2.5) * 4 * s);
  c.closePath();
  c.stroke();
  c.fill();
}
let mapDrawn = 0;
function drawMinimap() {
  // A thousand dots on a 2D canvas: 15 times a second is plenty.
  const now = performance.now();
  if (now - mapDrawn < 66) return;
  mapDrawn = now;
  drawMap(mini, false);
  if (phonePage === 'map') drawMap(bigCanvas, true);
}

const bnd = (sen: number) => `${sen < 0 ? '-' : ''}B$${(Math.abs(sen) / 100).toFixed(2)}`;

// What is still missing for a landing at the Tambing close by (-1: none).
function landingHint(near: number): string {
  const crossing = game.moving.filter((c) => c.phase === 'boarding' || c.phase === 'unloading');
  if (crossing.length && !net) {
    if (crossing.some((c) => c.wary)) return '✋ Too far to step across: ease her back to the stairs';
    if (crossing.some((c) => c.balance && Math.hypot(...c.balance.off) > 0.12)) return '😰 They are losing their balance: hold her still';
  }
  if (game.docked !== null) {
    if (!crossing.length && game.waiting.some((c) => c.picked && c.called === undefined)) return `${isTouch ? 'Tap' : 'Press'} 👋 Call, and those you picked come aboard`;
    const lots = hold.find((l) => (l.left ? l.from : l.to) === game.docked);
    if (!crossing.length && lots) return lots.left || aboardOf(lots) ? `📦 ${lots.left ? 'Loading' : 'Unloading'}, ${lots.left || aboardOf(lots)} to go: hold her at the stairs` : '📦 The last of it is going up the steps';
    if (game.arcade) return crossing.length ? '🕹️ Let go of the throttle: she stays at the stairs' : `At the stairs of ${docks[game.docked].name}`;
    if (firstTrip && !crossing.length && !listOpen && jetty !== null && roomAt(game, jetty) && !refusing(game) && game.waiting.some((c) => c.from === jetty) && !game.waiting.some((c) => c.picked)) return `${isTouch ? 'Tap' : 'Press'} 👥 to choose who comes aboard`;
    if (crossing.length) return `${crossing[0].phase === 'boarding' ? 'Getting in' : 'Getting off'}: hold her against the stairs with the throttle`;
    if (!firstTrip && touchOf(boat, docks[game.docked]).gap <= 0.3) return ''; // he knows by now
    return `At the stairs of ${docks[game.docked].name}. ${touchOf(boat, docks[game.docked]).gap > 0.3 ? 'Drifting off: a touch of throttle' : 'Keep her there with a touch of throttle'}`;
  }
  if (near < 0) return '';
  return horizontalSpeed(boat) >= DOCK_MAX_SPEED ? 'Slow down to land' : 'Ease her up until any part of her touches the stairs';
}

// The panel at the bottom: whatever can be done here and now, one button each. Who to take at a
// stair, a race to join, what a pontoon offers, help when the tank is dry.
interface Panel {
  title: string;
  note?: string;
  /** The note is something to read, not a few words. */
  story?: boolean;
  /** `on`: chosen, a tap lets go of it. `fold`: puts the list away; stays put beside it, as does whatever is `side`. `no`: says no to all of it. `about`: read out for a sign. */
  buttons: { label: string; price?: string; off?: boolean; on?: boolean; fold?: boolean; side?: boolean; no?: boolean; about?: string; act: () => void }[];
  shot?: Shot;
  /** The picture another site gives out for links to it, straight from there: never keep a copy. */
  preview?: string;
  /** Buttons side by side, to leave what it is about in sight. */
  low?: boolean;
  /** By touch one slim row, to be swiped along: she has to be held at the stairs meanwhile. */
  tray?: boolean;
  /** Comes up by itself. Only for what he has just done, or cannot wait: anything else is a button first (`tucked`). */
  open?: boolean;
}
const picker = document.getElementById('picker')!;
const pickerTitle = document.getElementById('picker-title')!;
const pickerNote = document.getElementById('picker-note')!;
const pickerList = document.getElementById('picker-list')!;
let panel: Panel | null = null;
let panelKey = '';
/** Which offers have been waved away; each comes back once the boat has moved on. */
const waved = new Set<string>();

const vestButton = () => {
  const n = vestsToGive(rig, game.aboard);
  return n ? [{ label: `🦺 Hand out ${n} life vest${n > 1 ? 's' : ''}`, act: () => handOutVests(rig, game.aboard) }] : [];
};

/** Seconds she has lain on her side or upside down, and how many before help is offered. */
let capsized = 0;
const CAPSIZED_FOR = 3;
/** Help is called and not yet done with her. */
const helped = () => !!rescue || (!!traffic.tow && traffic.tow.phase !== 'done');

/** When the player last said no to installing, and how long that holds. */
const NUDGE_KEY = 'water-taxi:install-asked';
const NUDGE_AGAIN = 7 * 24 * 3600e3;
/** A fare in, there is something to lose: ask them to install the game, once a week at most. */
const nudging = () => installable() && game.delivered >= 1 && Date.now() - (Number(localStorage.getItem(NUDGE_KEY)) || 0) > NUDGE_AGAIN;
const nudged = () => localStorage.setItem(NUDGE_KEY, String(Date.now()));

/** The jetty whose customers the player can pick from, in or on the way in, and whether the list is open. */
let jetty: number | null = null;
let listOpen = false;
/** Metres of water between hull and stairs at which the list is offered, at no more than so many m/s, and at which those picked are let go. */
const HAIL = { from: 35, speed: 6, to: 50 };
function hail(): void {
  const gap = (i: number) => touchOf(boat, docks[i]).gap;
  const was = jetty;
  if (race || serving() || bird || flight || ashore) jetty = null;
  else if (game.docked !== null) jetty = game.docked;
  else {
    if (jetty !== null && gap(jetty) > HAIL.to) jetty = null;
    // The nearest, but no other while someone at this one is picked.
    if (!game.waiting.some((c) => c.picked && c.from === jetty)) {
      const near = docks.map((_, i) => i).filter((i) => game.waiting.some((c) => c.from === i) && gap(i) < HAIL.from).sort((a, b) => gap(a) - gap(b))[0];
      if (near !== undefined && near !== jetty && horizontalSpeed(boat) < HAIL.speed) jetty = near;
    }
  }
  if (jetty === was) return;
  listOpen = false;
  release(game, jetty);
}
/** Who to take at `jetty`: picked first, and nobody moves until the list is folded away. */
function takePanel(off: Panel['buttons']): Panel | null {
  const at = game.docked;
  const market: Panel['buttons'] = atTamu() && rig.hoard.basket.length ? [{ label: '🧺 Sell your catch', price: `${rig.hoard.basket.length}`, act: () => showCatch('basket') }] : [];
  const sells = !!market.length;
  market.push(...goodsButtons());
  const list = jetty === null ? [] : game.waiting.filter((c) => c.from === jetty).sort((a, b) => a.id - b.id);
  const free = jetty === null ? 0 : roomAt(game, jetty);
  const picked = list.filter((c) => c.picked);
  const wet = refusing(game);
  if (!list.length || (!free && !picked.length) || (wet && at === null)) return market.length ? { title: sells ? TAMU_DOCK : '📦 Goods to carry', note: sells ? 'They buy fish, junk and old things' : docks[at!].name, tray: true, buttons: [...market, ...off] } : null;
  const vests = at === null ? [] : vestButton();
  const rest = [...vests, ...market, ...off];
  // By touch the row is swiped along: the way ashore stays in sight beside it.
  const ways: Panel['buttons'] = isTouch ? off.map((b) => ({ ...b, label: b.label.split(' ')[0], price: 'Ashore', about: b.label, side: true })) : off;
  const heads = (of: Customer[]) => of.reduce((n, c) => n + headsOf(c), 0);
  if (!listOpen) {
    // One button for all there is to do here: a sign for each, and the list with everything in it behind them.
    const label = wet ? '☔ They want a roof' : picked.length ? `👥 ${heads(picked)} coming` : `👥 ${heads(list)} waiting`;
    const signs = [vests.length && '🦺', sells && '🧺', market.length > Number(sells) && '📦', off.length && '🚶'].filter(Boolean);
    return { title: '', tray: true, buttons: [{ label: [label, ...signs, '▴'].join('\u2002'), about: [label, ...rest.map((b) => b.label)].join(', '), act: () => { listOpen = true; } }] };
  }
  const calling = heads(picked.filter((c) => c.called === undefined));
  return {
    title: wet ? 'They will not board an open boat in the rain' : at === null ? docks[jetty!].name : 'Who to take?',
    note: wet ? 'Fit a roof at a workshop' : free ? `${free} seat${free > 1 ? 's' : ''} free` : 'no seats left',
    tray: true,
    open: true,
    buttons: [
      ...list.map((c) => ({
        label: `${c.picked ? '✓ ' : ''}${c.booked ? '📞 ' : ''}${c.party ? `👥 ${c.party} · ` : ''}${c.tour === undefined ? `${c.bomoh ? '🧿 Bomoh buaya, to ' : ''}${c.tourist ? '🧳 ' : ''}${bound(c)}` : `📷 ${TOURS[c.tour].name}`}`,
        price: cannotPay(game, c) ? 'berangan only' : !c.picked && free < headsOf(c) && free ? `needs ${headsOf(c)} seats` : `${c.cashless && game.cashless ? '🍌 ' : ''}${c.night ? '🌙 ' : ''}${bnd(quoted(c))} · ${metresTo(c, docks[jetty!].pos[0], docks[jetty!].pos[2])}\u00a0m${c.tourist && !net && !licensed() ? ' · ⚠️ licence' : ''}`,
        off: !c.picked && (free < headsOf(c) || wet || cannotPay(game, c)),
        on: !!c.picked,
        act: () => void pick(game, c.id),
      })),
      { label: calling ? `👋 Call ${calling}` : '▾ Hide', fold: true, act: () => {
        listOpen = false;
        call(game, jetty!, t);
      } },
      ...(!net && !licensed() && list.some((c) => c.tourist) ? [{ label: '⚠️ Tourists need a licence', act: () => openPhone('work') }] : []),
      ...(!wet && list.some((c) => cannotPay(game, c)) ? [{ label: 'No cash? Join berangan', act: () => openPhone('berangan') }] : []),
      ...vests,
      ...market,
      ...ways,
    ],
  };
}
// --- Who goes first --------------------------------------------------------------
/** Metres from (x, z) to where they want to be next, to the nearest ten. */
function metresTo(c: Customer, x: number, z: number): number {
  const [tx, , tz] = touring(c) ? [sightOf(c).x, 0, sightOf(c).z] : berthPoint(docks[c.to]);
  return Math.max(10, Math.round(Math.hypot(tx - x, tz - z) / 10) * 10);
}
const metresOff = (c: Customer) => metresTo(c, boat.pos[0], boat.pos[2]);
/** One of the passengers for each place those aboard want to go to. */
const stopsAboard = (): Customer[] => game.aboard.filter((c, i, all) => touring(c) || all.findIndex((o) => !touring(o) && o.to === c.to) === i);
/** The passenger he takes first; nobody chosen is whoever is nearest. */
let firstOff: number | null = null;
/** The list of them while it is open: in the order it opened in and with distances a few seconds old, so that nothing moves under a finger. */
let plan: { at: number; rows: { id: number; metres: number }[] } | null = null;
/** Until when he is told, once, that the line on top can be tapped. */
let tellPlan = Infinity;
function planPanel(): Panel | null {
  const stops = stopsAboard();
  if (!plan || stops.length < 2) return (plan = null);
  if (t - plan.at > 5) plan = { at: t, rows: plan.rows.map((r) => ({ ...r, metres: metresOff(stops.find((c) => c.id === r.id) ?? stops[0]) })) };
  return {
    title: 'Who goes first?',
    note: 'Distance from here',
    tray: true,
    open: true,
    buttons: [
      ...plan.rows.flatMap(({ id, metres }) => {
        const c = stops.find((o) => o.id === id);
        if (!c) return [];
        const n = (touring(c) ? [c] : game.aboard.filter((o) => !touring(o) && o.to === c.to)).reduce((k, o) => k + headsOf(o), 0);
        const on = firstOff === id;
        return [{ label: `${on ? '✓ ' : ''}${touring(c) ? `📷 ${sightOf(c).name}` : bound(c)}${n > 1 ? ` · ${n} people` : ''}`, price: `${metres}\u00a0m`, on, act: () => {
          firstOff = on ? null : id;
          plan = null;
        } }];
      }),
      { label: '▾ Hide', fold: true, act: () => { plan = null; } },
    ],
  };
}
document.getElementById('guide')!.addEventListener('click', () => {
  tellPlan = 0;
  plan = plan ? null : { at: t, rows: stopsAboard().map((c) => ({ id: c.id, metres: metresOff(c) })).sort((a, b) => a.metres - b.metres) };
  canvas.focus();
});

/** Someone is between the boat and the stairs. */
const crossing = () => game.moving.some((c) => c.phase === 'boarding' || c.phase === 'unloading');

function currentPanel(): Panel | null {
  if (!waved.has('elsewhere') && outOfDate()) {
    return { open: true, title: 'Playing in another tab', note: 'This one is no longer saving, so that it does not undo the other', buttons: [{ label: 'Carry on here', act: () => location.reload() }, { label: 'Play without saving', act: () => void waved.add('elsewhere') }] };
  }
  if (roomRace && roomRace.go === null && !waved.has('calling')) {
    const [{ name, craft }, me] = [COURSES[roomRace.course], roomRace.racers.some(([id]) => id === myId)];
    const why = me ? '' : raceBlocked();
    const who = roomRace.racers.map(([id]) => (id === myId ? 'you' : names.get(id) || 'a friend')).join(', ');
    return {
      title: `🏁 ${name}`,
      note: why || `${craft ? `Everyone is lent a ${HULLS[craft].name.toLowerCase()}. ` : ''}In: ${who}`,
      buttons: me ? [{ label: hosting ? 'Call it off' : 'Leave the race', act: () => (hosting ? net?.sendRace(null) : net?.sendEnter(false)) }]
        : [{ label: 'Join the race', off: !!why, act: () => net?.sendEnter(true) }, { label: 'Not now', no: true, act: () => void waved.add('calling') }],
    };
  }
  if (raceNews) return { title: 'Race finished', note: raceNews, buttons: [{ label: 'Close', no: true, act: () => { raceNews = ''; } }] };
  if (caught) {
    const { what, news } = caught;
    const { name, about, sort } = CATCHES[what.k];
    const [holds, full] = [basketOf(rig), rig.hoard.basket.length >= basketOf(rig)];
    const done = () => { caught = null; };
    return {
      title: `${news === 'first' ? '✨ ' : news === 'longest' ? '🏅 ' : ''}${name}${sort === 'fish' ? `, ${what.cm} cm` : ''}`,
      note: `${full ? `Your basket is full (${holds})` : news === 'first' ? 'Your first one!' : news === 'longest' ? 'Your longest yet!' : about}`,
      shot: pictureOf(what),
      low: true,
      open: true,
      buttons: [
        { label: '🧺 Keep it', price: bnd(worth(what)), off: full, act: () => {
          rig.hoard.basket.push(what);
          done();
          keepHoard();
        } },
        { label: sort === 'fish' ? '🌊 Let it go' : '🌊 Throw back', act: done },
      ],
    };
  }
  if (fishing.on) return null;
  if (bird) return Math.hypot(bird.x - boat.pos[0], bird.z - boat.pos[2]) < 14 && bird.y < 14 && !waved.has('perch') ? { title: bird.swim ? '🐊 Your boat' : '🐦 Your boat', low: true, buttons: [{ label: bird.swim ? '🛶 Be a boatman again' : '🛶 Land on her', act: land }, { label: bird.swim ? 'Swim on' : 'Fly on', no: true, act: () => void waved.add('perch') }] } : null;
  if (flight) return null;
  if (ashore?.town) return townPanel(ashore, ashore.town);
  if (ashore) {
    const { w } = ashore;
    const [near] = rig.owned.filter((k): k is HullKey => k in HULLS).map((k) => ({ k, d: Math.hypot(boardingSpot(k).u - w.u, boardingSpot(k).v - w.v) })).filter((q) => q.d < 2).sort((a, b) => a.d - b.d);
    return near ? { title: `🛶 ${HULLS[near.k].name}`, note: HULLS[near.k].about, buttons: [{ label: '🛶 Get in and set off', act: () => castOff(near.k) }, { label: '🏠 My boats', act: () => openPhone('garage') }] } : homePanel(ashore);
  }
  if (capsized > CAPSIZED_FOR) return null; // first things first: the phone, and Rescue on it
  const pump = rig.fuel <= 0 && serviceAt(boat.pos[0], boat.pos[2], horizontalSpeed(boat));
  if (pump && pump.kind === 'fuel') return servicePanel(pump); // even with the launch still there
  if (rig.fuel <= 0 && !rescue && !traffic.tow) {
    return { title: '⛽ Out of fuel', note: 'You can still paddle, very slowly. Or they tow you to the nearest station', buttons: [
      ...(rig.bottles ? [{ label: `🧴 Pour in a bottle, ${BOTTLE.litres} litres`, price: `${rig.bottles} left`, act: refuel }] : []),
      { label: '🛟 Call river assistance', price: 'free', act: () => callForHelp('fuel') },
    ] };
  }
  if (myFire()) return { title: '🔥 Your boat is on fire!', note: 'The fire boat is coming. Keep it down until then', low: true, buttons: [{ label: '🪣 Throw water on it', act: bucket }] };
  if (race || helped()) return null;
  const stopped = police && !net && !scope && suspects().find((s) => s.d < 16);
  if (stopped) return { title: `🚓 ${stopped.name}`, note: stopped.why || 'Stop them for a check?', low: true, buttons: [{ label: stopped.why ? `📝 Fine ${stopped.name}` : `🔎 Check ${stopped.name}`, act: () => checkBoat(stopped) }] };
  if (police && strayed() && isUp(croc) && Math.hypot(croc.x - boat.pos[0], croc.z - boat.pos[2]) < 16) {
    return { title: '🐊 Si Buaya, far from home', note: 'Send him back to Paya Bakau?', low: true, buttons: [{ label: '🪢 See him home', price: `+${bnd(ESCORT)}`, act: seeHome }] };
  }
  if (shoot || snaring) return null;
  const duty = dutyPanel();
  if (duty) return duty;
  if (ask) {
    const { c, name } = ask;
    return { title: '🤳 "Can you take one of us?"', note: `With ${name}. Catch them smiling`, low: true, buttons: [
      { label: '📸 Take their picture', price: `+${bnd(PORTRAIT.sen)} each`, off: horizontalSpeed(boat) > 2.5, act: () => pose(c) },
      { label: 'Sorry, no time', no: true, act: () => { ask = null; } },
    ] };
  }
  const off = stepOffButton();
  const post = serviceAt(boat.pos[0], boat.pos[2], horizontalSpeed(boat));
  if (post && isDuty(post.kind) && (serving() || !game.aboard.length)) return stationPanel(post.kind, post.name);
  if (serving()) return off.length ? { title: docks[atStair()!].name, low: true, buttons: off } : null; // on duty: no customers, no races, and the police see to their own boat
  const order = planPanel();
  if (order) return order;
  // The legend, told on arrival; it goes away with the boat, and is told again another time.
  const near = Math.hypot(boat.pos[0] - JONG_BATU.x, boat.pos[2] - JONG_BATU.z);
  if (near > 90) waved.delete('legend');
  if (near < 45 && !waved.has('legend')) return { title: '📖 The legend of Jong Batu', note: JONG_BATU_LEGEND, story: true, buttons: [{ label: 'Close', no: true, act: () => void waved.add('legend') }] };
  const alongJong = Math.hypot(boat.pos[0] - JONG.x, boat.pos[2] - JONG.z);
  if (alongJong > 110) waved.delete('jong');
  if (alongJong < 60 && !waved.has('jong')) return { title: '📖 The jong of Nakhoda Ragam', note: JONG_STORY, story: true, buttons: [{ label: 'Close', no: true, act: () => void waved.add('jong') }] };
  const holed = rig.hull < HOLED;
  if (!holed) waved.delete('holed');
  if (holed && !waved.has('holed') && game.docked === null && serviceAt(boat.pos[0], boat.pos[2], horizontalSpeed(boat))?.kind !== 'workshop') {
    return { title: '🔧 Your boat is damaged', note: slowed(), buttons: [{ label: '🛟 Tow to the workshop', price: 'free', act: () => callForHelp('workshop') }, { label: 'Not now', no: true, act: () => void waved.add('holed') }] };
  }
  if (atHome(boat.pos[0], boat.pos[2], horizontalSpeed(boat))) {
    const why = mooringBlocked();
    return { title: '🏠 Home', note: why || 'Moor to walk round your house and island', buttons: [{ label: '🚶 Moor and step ashore', off: !!why, act: moor }, { label: '🛶 My boats', act: () => openPhone('garage') }, { label: '🏘️ My village', act: () => openPhone('village') }] };
  }
  const takers = takePanel(off);
  if (takers && game.docked !== null) return takers;
  const speed = horizontalSpeed(boat);
  const course = net ? undefined : COURSES.find((c) => Math.hypot(boat.pos[0] - c.start.x, boat.pos[2] - c.start.z) < 24);
  if (course && speed < 5 && !waved.has('race')) {
    const why = raceBlocked();
    const best = bestTimes[course.name];
    return {
      title: `🏁 ${course.name}`,
      note: why || `${course.craft && rig.boat !== course.craft ? `You are lent a ${HULLS[course.craft].name.toLowerCase()}. ` : ''}${rivalsOf(course).length} rivals. Prizes ${prizesOf(course).map(bnd).join(', ')}${best ? ` · your best ${clockTime(best)}` : ''}`,
      buttons: [{ label: 'Join the race', off: !!why, act: () => startRace(course) }, { label: 'Not now', no: true, act: () => void waved.add('race') }],
    };
  }
  if (!course) waved.delete('race');
  const here = serviceAt(boat.pos[0], boat.pos[2], speed);
  if (here) return servicePanel(here);
  if (takers) return takers; // still on the way in: whatever is right here comes first
  const vests = vestButton();
  if (!vests.length) waved.delete('vests');
  if (vests.length && game.docked === null && !game.overboard.length && !capsized && !waved.has('vests')) return { title: 'Passengers without a vest', note: 'The river police fine for it', buttons: [...vests, { label: 'Not now', no: true, act: () => void waved.add('vests') }] };
  if (updateReady && speed < 3 && !game.aboard.length && !net && !waved.has('update')) {
    return { title: '✨ New version ready', note: 'It takes a few seconds. Your boats and money stay', buttons: [{ label: 'Update now', act: () => location.reload() }, { label: 'Later', no: true, act: () => void waved.add('update') }] };
  }
  if (speed < 3 && !game.aboard.length && nudging()) {
    return { title: '📲 Keep your boats and money safe', note: 'They are kept only in this browser. Install the game so they are not cleared', buttons: [{ label: 'Show me how', act: () => { nudged(); openPhone('install'); } }, { label: 'Not now', no: true, act: nudged }] };
  }
  if (off.length) return { title: docks[atStair()!].name, note: game.waiting.some((c) => c.from === game.docked) ? 'Boat full' : 'Nobody is waiting here just now', low: true, tray: true, buttons: off };
  return null;
}

function refuel(): void {
  if (!pour(rig)) return;
  noise('plop');
  saveCareer();
  say(`🧴 ${BOTTLE.litres} litres in the tank. ${rig.bottles ? `${rig.bottles} left` : 'That was the last bottle'}`, 5);
}
/** Take the money, if there is enough. */
const pay = (sen: number): boolean => {
  if (game.score < sen) return false;
  game.score -= sen;
  saveCareer();
  return true;
};

/** What can be done with the money in hand and, if that falls short, on a loan. */
function settle<T extends { cost: number }>(work: (loan: boolean) => T, much: (w: T) => number, label: (w: T) => string, done: (w: T) => void): Panel['buttons'] {
  const [cash, loan] = [work(false), work(true)];
  const button = (w: T, end: string) => ({ label: label(w) + end, price: bnd(w.cost), act: () => {
    done(w);
    game.score -= w.cost;
    saveCareer();
  } });
  return [...(much(cash) >= 0.5 ? [button(cash, '')] : []), ...(much(loan) > much(cash) + 0.5 ? [button(loan, ' on a loan')] : [])];
}
function servicePanel({ kind, name }: Service): Panel {
  if (isDuty(kind)) return stationPanel(kind, name);
  const purse = game.score < 0 ? `You owe ${bnd(-game.score)}` : `You have ${bnd(game.score)}`;
  if (kind === 'fuel') {
    const full = tankOf(rig) - rig.fuel < 0.5;
    return {
      title: `⛽ ${name}`,
      note: `${bnd(FUEL_PRICE)} a litre · tank ${Math.round(rig.fuel)} of ${tankOf(rig)} litres · ${purse}`,
      buttons: [...(full ? [{ label: 'Tank is full', off: true, act: () => {} }] : settle((loan) => fillUp(rig, game.score, loan), (w) => w.litres, (w) => `⛽ Fill ${Math.ceil(w.litres)} litres`, (w) => { rig.fuel += w.litres; })),
        rig.bottles < BOTTLE.most ? { label: `🧴 Spare bottle, ${BOTTLE.litres} l · ${rig.bottles}/${BOTTLE.most}`, price: bnd(BOTTLE.price), off: game.score < BOTTLE.price, act: () => { if (pay(BOTTLE.price)) { rig.bottles++; noise('plop'); saveCareer(); } } } : { label: `🧴 ${BOTTLE.most} spare bottles aboard`, off: true, act: () => {} },
      ],
    };
  }
  return {
    title: `🔧 ${name}`,
    note: `Hull ${Math.round(rig.hull)}% · ${purse}`,
    buttons: [
      ...(rig.hull > 99 ? [] : settle((loan) => mend(rig, game.score, loan), (w) => w.points, (w) => `🔧 Mend to ${Math.round(rig.hull + w.points)}%`, (w) => { rig.hull = Math.min(100, rig.hull + w.points); })),
      { label: '🎨 Fit out and paint her', act: () => openPhone('boat') },
    ],
  };
}

/** The title of the panel he has opened. */
let opened = '';
/** Nothing comes up over the river by itself: a panel is a button until he opens it, or its own button if that is all it has. */
function tucked(p: Panel | null): Panel | null {
  if (p?.title !== opened) opened = '';
  if (!p?.title || p.open) return p;
  const no = p.buttons.filter((b) => b.no);
  if (opened) return no.length ? p : { ...p, buttons: [...p.buttons, { label: '▾ Hide', fold: true, act: () => { opened = ''; } }] };
  if (p.low && p.buttons.length === 1 && !p.buttons[0].off && !p.preview) return { title: '', tray: true, buttons: p.buttons };
  return { title: '', tray: true, buttons: [{ label: `${p.title} ▴`, act: () => { opened = p.title; } }, ...no.map((b) => ({ ...b, label: '✕', about: b.label }))] };
}
function updatePanel() {
  hail();
  panel = showWas && orbit.pitch < -0.1 ? null : tucked(currentPanel()); // nothing in front of the show while he looks up at it
  // Rebuilt only when it changes, so a tap never lands on a button being replaced.
  const key = panel ? JSON.stringify(panel) : '';
  if (key === panelKey) return;
  panelKey = key;
  picker.hidden = !panel;
  document.body.classList.toggle('picking', !!panel);
  if (!panel) {
    pickerTitle.textContent = picker.dataset.what = '';
    return;
  }
  // The buttons come in one by one for a new panel, not each time a price on it changes.
  const what = panel.title || panel.buttons[0].label;
  picker.classList.toggle('fresh', picker.dataset.what !== what);
  picker.dataset.what = what;
  picker.classList.toggle('pill', !panel.title);
  picker.classList.toggle('story', !!panel.story);
  picker.classList.toggle('low', !!panel.low);
  picker.classList.toggle('tray', !!panel.tray);
  pickerTitle.textContent = panel.title;
  pickerNote.textContent = panel.note ?? '';
  picker.querySelector('canvas, img')?.remove();
  if (panel.shot) picker.insertBefore(studio.picture(panel.shot), pickerList);
  if (panel.preview) {
    const img = el('img', { alt: '', referrerPolicy: 'no-referrer', onerror: () => img.remove(), onclick: () => panel?.buttons[0].act() }); // no internet, no picture
    img.src = panel.preview;
    picker.insertBefore(img, pickerList);
  }
  const buttons = panel.buttons.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.disabled = !!p.off;
    if (p.on !== undefined) b.setAttribute('aria-pressed', String(p.on));
    b.classList.toggle('fold', !!p.fold || !!p.side);
    b.classList.toggle('side', !!p.side);
    if (p.about) b.setAttribute('aria-label', p.about);
    const [what, price] = [document.createElement('span'), document.createElement('b')];
    what.textContent = `${isTouch ? '' : `${i + 1}. `}${p.label}`;
    price.textContent = p.price ?? '';
    b.append(what, price);
    b.addEventListener('click', () => {
      panel?.buttons[i]?.act();
      canvas.focus();
    });
    return b;
  });
  pickerList.replaceChildren(...buttons.filter((b) => !b.classList.contains('fold')));
  picker.querySelectorAll(':scope > .fold').forEach((b) => b.remove());
  picker.append(...buttons.filter((b) => b.classList.contains('fold')));
}
addEventListener('keydown', (e) => {
  if (promptOpen || e.repeat || document.activeElement?.tagName === 'INPUT') return;
  const b = panel?.buttons[Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]) - 1];
  if (b && !b.off) b.act();
});

const gaugeBars = { fuel: document.getElementById('fuel-bar'), hull: document.getElementById('hull-bar') };
function gauge(which: keyof typeof gaugeBars, k: number) {
  const bar = gaugeBars[which];
  const text = `${Math.round(k * 100)}%`;
  // The hull keeps out of the way until it matters.
  if (which === 'hull') bar?.closest('.gauge')?.toggleAttribute('hidden', k > 0.4);
  if (!bar || bar.style.width === text) return;
  bar.style.width = text;
  bar.classList.toggle('low', k < (which === 'hull' ? HOLED / 100 : 0.25));
  bar.parentElement!.setAttribute('aria-valuenow', String(Math.round(k * 100)));
}

function updateHud(prompt: string) {
  drawMinimap();
  updatePanel();
  if (!hud.score) return;
  const away = (i: number) => {
    const [b, side, { yaw }] = [berthPoint(docks[i]), touchOf(boat, docks[i]).side, docks[i]];
    return Math.hypot(boat.pos[0] - b[0] - Math.cos(yaw) * side, boat.pos[2] - b[2] + Math.sin(yaw) * side);
  };
  const nearest = (ids: number[]) => ids.reduce((a, b) => (away(b) < away(a) ? b : a));
  const metres = (i: number) => `${Math.max(10, Math.round(away(i) / 10) * 10)}\u00a0m`;
  /** The one line on what to do now. Empty: nothing to do. */
  let job = '';
  let lens: Lens | null = null;
  /** What its arrow points at, if anywhere. */
  let aim: { x: number; z: number; look: '' | 'pickup' | 'race' | 'sos' | 'mine' } | null = null;
  const far = (x: number, z: number) => `${Math.max(10, Math.round(Math.hypot(boat.pos[0] - x, boat.pos[2] - z) / 10) * 10)}\u00a0m`;
  const toDock = (i: number, look: '' | 'pickup') => {
    const b = berthPoint(docks[i]);
    aim = { x: b[0], z: b[2], look };
    job = `${docks[i].name} · ${metres(i)}`;
  };
  const next = nextOff(game.aboard, firstOff, (c) => away(c.to));
  const swimmer = game.overboard[0];
  const sight = next && touring(next) ? sightOf(next) : null;
  /** The line is about the passengers, and there is a choice to make. */
  let choice = 0;
  const me = race?.racers[0];
  const gate = race && me ? race.course.gates[Math.min(me.gate, race.course.gates.length - 1)] : null;
  const sos = capsized > CAPSIZED_FOR && !helped() && !bird;
  document.body.classList.toggle('sos', sos);
  if (sos) {
    job = '🛟 Capsized! Open the phone and tap Rescue';
    prompt = '';
  } else if (bird?.swim) {
    const { down, breath } = bird.swim;
    const next = victims()[0];
    job = `🐊 Buaya 🩴 ${haul}${bestHaul ? ` (best ${bestHaul})` : ''} · ${down ? `🫧 ${Math.ceil(breath)} s of air` : next ? `${next.name} ${Math.max(1, Math.round(next.d))}\u00a0m` : 'nobody about'}`;
    if (next) aim = { x: next.x, z: next.z, look: 'pickup' };
  } else if (bird) {
    job = `🐦 Flying · ${Math.round(bird.y)} m up · boat ${Math.round(Math.hypot(bird.x - boat.pos[0], bird.z - boat.pos[2]) / 10) * 10}\u00a0m`;
    aim = { x: boat.pos[0], z: boat.pos[2], look: '' };
  } else if (fishing.on) {
    job = `🎣 ${fishing.place()} · 🧺 ${rig.hoard.basket.length}/${basketOf(rig)}`;
  } else if (ashore) {
    if (ashore.town) {
      const [x, z] = standing(ashore);
      job = `🚶 ${ashore.town.name} · boat ${Math.round(Math.hypot(x - boat.pos[0], z - boat.pos[2]) / 5) * 5}\u00a0m`;
      aim = { x: boat.pos[0], z: boat.pos[2], look: '' };
    } else job = '🏠 At home';
  } else if (race && me && gate) {
    const place = standings(race).indexOf(me);
    const last = race.course.gates[race.course.gates.length - 1];
    const where = race.course.lanes ? `${Math.max(0, Math.round(Math.abs(last.z - boat.pos[2]) / 10) * 10)} m to go` : `gate ${Math.min(me.gate + 1, race.course.gates.length)}/${race.course.gates.length}`;
    job = race.t < 0 ? 'Get ready' : me.finished !== null ? `Finished ${ORDINAL[place]} · ${clockTime(me.finished)}` : `${ORDINAL[place]} of ${race.racers.length} · ${where} · ${race.t.toFixed(0)}s${drafting() ? ' · 💨 In their wake' : ''}`;
    aim = { x: gate.x, z: gate.z, look: 'race' };
  } else if (roomRace && roomRace.go === null && roomRace.racers.some(([id]) => id === myId)) {
    job = `🏁 Race starts · ${Math.max(0, Math.ceil(roomRace.closes - sea))}s`;
  } else if (myFire()) {
    const [x, z] = traffic.brigade.v.at;
    job = `🔥 On fire! ${traffic.brigade.spraying ? 'The fire boat has its hoses on you' : `Fire boat ${far(x, z)}`} · hull ${Math.round(rig.hull)}%`;
    aim = null;
  } else if (rescue || traffic.tow) {
    job = traffic.tow?.phase === 'towing' ? `Under tow to ${traffic.tow.to.name} · ${far(...alongside(traffic.tow.to))}` : traffic.tow?.phase === 'righting' ? 'Hold on: turning your boat upright' : traffic.tow?.phase === 'done' ? (traffic.tow.right ? 'Upright again' : `At ${traffic.tow.to.name}`) : `River assistance is on the way${traffic.tow ? ` · ${far(...traffic.tow.v.at)}` : ''}`;
  } else if (swimmer) {
    const { x, z, at } = swimmer.fell!;
    job = `Overboard! Come slowly · ${far(x, z)} · ${Math.max(0, Math.ceil(SWIM_TIME - (t - at)))}s`;
    aim = { x, z, look: 'sos' };
  } else if (sight) {
    const c = next!;
    choice = stopsAboard().length;
    const d = Math.hypot(boat.pos[0] - sight.x, boat.pos[2] - sight.z);
    const n = c.pics ?? 0;
    aim = { x: sight.x, z: sight.z, look: '' };
    if (sight.wild && !net && d < 60) {
      const m = SHOTS[n].within;
      const doing = !isUp(croc) ? '🫧 Gone under: stop and wait' : croc.wary >= SHY.easy ? '😨 He is uneasy: slower' : croc.mode !== 'look' ? skyAt(hourNow()).day < 0.4 ? '👀 Two eyes shining in the dark?' : '🪵 Is that a log?' : d > m ? `🐌 Slowly, to within ${m} m` : '📸 Hold still…';
      job = `📷 ${n}/${SHOTS.length} · ${doing} · ${Math.round(d)}\u00a0m`;
      lens = { k: croc.wary, face: croc.wary >= SHY.easy ? '😨' : croc.wary > 0.25 ? '👀' : '😌', note: `under ${Math.round(quiet(d) * 3.6)} km/h`, bad: croc.wary >= SHY.easy };
    } else if (flight && sight.wild) job = `📷 ${sight.name} · ${far(sight.x, sight.z)} · land near him`;
    else if (flight && d <= ALOFT.within) {
      job = `📸 ${sight.name} · stay close for the pictures`;
      lens = { k: (n + (c.film ?? 0) / ALOFT.each) / PICTURES.count, face: '📸', note: `${n} of ${PICTURES.count}`, bad: false };
    } else if (!flight && !sight.wild && d <= sight.r) {
      const still = horizontalSpeed(boat) < PICTURES.still;
      job = `📸 ${sight.name} · ${still ? 'hold still for the pictures' : 'stop here for pictures'}`;
      lens = { k: (n + (c.film ?? 0) / PICTURES.each) / PICTURES.count, face: still ? '📸' : '🫨', note: `${n} of ${PICTURES.count}`, bad: !still };
    } else job = `📷 ${sight.name} · ${far(sight.x, sight.z)}`;
  } else if (police) {
    const next = rounds()[0];
    if (strayed() && (!next || Math.hypot(croc.x - boat.pos[0], croc.z - boat.pos[2]) < Math.hypot(next.x - boat.pos[0], next.z - boat.pos[2]))) {
      job = `🐊 Si Buaya is out, by ${HAUNTS[croc.haunt].name} · ${far(croc.x, croc.z)}`;
      aim = { x: croc.x, z: croc.z, look: '' };
    } else job = next ? `🚓 ${next.why ? `${next.name}: ${next.why}` : `Check ${next.name}`} · ${far(next.x, next.z)}` : '🚓 On patrol · all checked';
    if (next && !aim) aim = { x: next.x, z: next.z, look: next.why ? 'sos' : '' };
  } else if (fireman) {
    const next = alight();
    if (callout) {
      const near = Math.hypot(callout.at[0] - boat.pos[0], callout.at[1] - boat.pos[2]) < BESIDE.within;
      job = callout.kind === 'house' ? `🔥 House on fire, ${callout.where} · ${near ? (hosing ? 'aim at the flames' : 'turn the hoses on') : far(...callout.at)}`
        : callout.kind === 'kitten' ? `🐱 Kitten on a roof, ${callout.where} · ${near ? (horizontalSpeed(boat) < BESIDE.speed ? 'hold still, the ladder is going up' : 'stop here') : far(...callout.at)}`
        : `🐍 Snake in a house, ${callout.where} · ${near ? 'stop and go in' : far(...callout.at)}`;
      aim = { x: callout.at[0], z: callout.at[1], look: 'sos' };
      if (callout.fire && near) lens = { k: Math.max(0, callout.fire.heat), face: '🔥', note: `${Math.round(Math.max(0, callout.fire.heat) * 100)}%`, bad: true };
      if (callout.kind === 'kitten' && callout.up > 0) lens = { k: callout.up, face: callout.up < 0.5 ? '🪜' : '🐱', note: callout.up < 0.5 ? 'ladder up' : 'coming down', bad: false };
    } else {
      job = next ? `🚒 ${ownerOf(next.body)} is on fire · ${far(next.body.pos[0], next.body.pos[2])}` : '🚒 On call · all quiet just now';
      if (next) aim = { x: next.body.pos[0], z: next.body.pos[2], look: 'sos' };
    }
  } else if (rescuer) {
    const c = traffic.casualty;
    if (!c || c.done !== null) job = '🛟 On call · all quiet just now';
    else if (c.line !== null && c.to) {
      const [x, z] = alongside(c.to);
      job = `🪢 Tow ${c.v.name} to ${c.to.name} · ${far(x, z)}`;
      aim = { x, z, look: '' };
    } else {
      job = c.righting ? `🔄 Turning ${c.v.name}'s boat upright` : `🛟 ${c.v.name}: ${TROUBLE[c.trouble]} · ${far(...c.v.at)}`;
      aim = { x: c.v.at[0], z: c.v.at[1], look: 'sos' };
    }
  } else if (orders.length) {
    // Food will not wait: what is getting cold first, then what is still to be fetched.
    const hot = orders.filter((o) => o.taken !== null).sort((a, b) => heatOf(a, t) - heatOf(b, t) || away(a.to) - away(b.to))[0];
    const o = hot ?? orders.reduce((a, b) => (away(b.from) < away(a.from) ? b : a));
    toDock(hot ? o.to : o.from, hot ? '' : 'pickup');
    job = `${hot ? `🍱 ${DISHES[o.dish].name} to ${o.who}` : `🍱 Fetch ${DISHES[o.dish].name}`}: ${job}`;
    if (hot) {
      const heat = heatOf(o, t);
      lens = { k: heat, face: o.whole < 0.6 ? '🫗' : heat > 0.6 ? '🔥' : heat > 0.25 ? '🌡️' : '🧊', note: o.whole < 0.6 ? 'spilling' : heat > 0.6 ? 'hot' : heat > 0.25 ? 'cooling' : 'cold', bad: heat < 0.5 || o.whole < 0.6 };
    }
  } else if (next) {
    choice = stopsAboard().length;
    toDock(next.to, '');
    job = `${firstOff === next.id ? 'First' : 'Drop off'}: ${job}`;
  } else if (hold.length) {
    toDock(nearest(hold.map((l) => l.to)), '');
    job = `📦 Deliver: ${job}`;
  } else if (booking && booking.at - Date.now() < 150e3) {
    toDock(booking.from, 'pickup');
    job = `💬 Booked for ${hourOf(booking.at)}: ${job}`;
  } else if (game.waiting.length) {
    const first = game.waiting.find((c) => c.first);
    const from = first?.from ?? nearest(game.waiting.map((c) => c.from));
    toDock(from, 'pickup');
    const oldest = Math.min(...game.waiting.filter((c) => c.from === from && !c.first).map((c) => c.waitSince));
    const left = Math.max(0, Math.ceil(patience(game) - (t - oldest)));
    job = `${first ? 'First passenger' : 'Pick up'}: ${job}${left < 20 ? ` · ${left}s left` : ''}`;
  }
  // The player's own waypoint comes before the job.
  const [mine] = waypoints;
  if (mine && !bird && !ashore && !fishing.on && !sos && !race && !swimmer && !rescue && !traffic.tow) {
    aim = { ...mine, look: 'mine' };
    choice = 0;
    job = `📍 ${mine.name} · ${far(mine.x, mine.z)}`;
  }
  if (!prompt && !race && !sos && !ashore && !fishing.on && !panel && Math.hypot(boat.pos[0] - HOME_GATE.x, boat.pos[2] - HOME_GATE.z) < 28 && boat.vel[0] * (HOME.x - boat.pos[0]) + boat.vel[2] * (HOME.z - boat.pos[2]) > 0) prompt = 'Come in slowly beside the jetty to moor';
  if (!prompt && !race && !sos && !ashore && !fishing.on && !serving()) prompt = landingHint(docks.findIndex((_, i) => away(i) < 12));
  if (sos || bird || shoot) prompt = '';
  else if (flight) prompt = flight.landing ? `🛬 ${Math.round(flight.y)} m up, coming down on open water` : `🛩️ ${Math.round(flight.y)} m up. ${isTouch ? 'Tap Fly' : 'Press T'} again to land`;
  else if (rolling) prompt = '🛫 Full throttle: she lifts off by herself';
  else if (!prompt && firstTrip && !net && !panel) prompt = game.aboard.length ? 'Now follow the arrow and land them at their stairs' : `${isTouch ? '' : 'W to go, A and D to steer. '}Follow the arrow, slow down and touch the stairs`;
  else if (!prompt && booking && !serving() && booking.at - Date.now() >= 150e3) prompt = `💬 ${hourOf(booking.at)} at ${docks[booking.from].name}: visitors are expecting you`;
  else if (!prompt && canFly() && game.aboard.some((c) => c.tourist && !c.flown)) prompt = `🧳 Tourists pay ${ALOFT.fare} times as much if you take them up`;
  else if (!prompt && !rescue && !traffic.tow && rig.fuel < tankOf(rig) * 0.15) prompt = rig.fuel <= 0 ? '🛶 No fuel: paddling, very slowly' : rig.bottles ? `⛽ Fuel is low. Spare bottles: ${rig.bottles}` : '⛽ Fuel is low: a station is on the map';
  else if (!prompt && !race && !rescue && !traffic.tow && rig.hull < HOLED) prompt = `🔧 Damaged hull. ${slowed()}. Free tow: phone > Rescue`;
  gauge('fuel', rig.fuel / tankOf(rig));
  gauge('hull', rig.hull / 100);
  const status = !net ? '' : connected ? `online${remoteBoats.size ? ` (${remoteBoats.size + 1})` : ''}` : 'connecting…';
  showLens(shoot ? null : lens);
  showMoney();
  if (choice < 2) plan = null;
  else if (!prompt && !firstTrip && t < tellPlan) {
    tellPlan = Math.min(tellPlan, t + 8);
    prompt = `👆 ${isTouch ? 'Tap' : 'Click'} the line above to choose who goes first`;
  }
  const key = `${job}|${prompt}|${status}|${aim?.look}|${choice}`;
  // Speed changes every frame, so it updates outside the change gate; the rest
  // only touches the DOM when a displayed value actually differs.
  const kmh = Math.round((bird ? Math.abs(bird.speed) : horizontalSpeed(boat)) * 3.6);
  if (hud.speed && hud.speed.textContent !== String(kmh)) {
    hud.speed.textContent = String(kmh);
  }
  // The arrow points at the target relative to the camera, so "where to go" is
  // always on screen; yellow to deliver, green to pick up.
  if (aim) {
    camera.getWorldDirection(camDir);
    hud.guideArrow!.style.transform = `rotate(${Math.atan2(camDir.x, camDir.z) - Math.atan2(aim.x - self()[0], aim.z - self()[1])}rad)`;
  }
  if (key === lastHud) return;
  lastHud = key;
  hud.online!.textContent = status;
  hud.guide!.className = aim ? aim.look : sos ? 'still sos' : 'still';
  hud.guide!.hidden = !job;
  hud.guideText!.textContent = job;
  (hud.guide as HTMLButtonElement).disabled = choice < 2;
  document.getElementById('guide-more')!.textContent = choice < 2 ? '' : `👥 ${choice} ▾`;
  // A new job slides in; one that only counts down does not.
  const [what] = job.split(' · ');
  if (what !== lastJob) slideIn(hud.guide!);
  lastJob = what;
  if (hud.prompt!.textContent !== prompt) {
    hud.prompt!.textContent = prompt;
    if (prompt) slideIn(hud.prompt!);
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let lastJob = '';
const slideIn = (e: HTMLElement) => {
  if (!calm.matches) e.animate([{ opacity: 0, transform: 'translateY(-0.8rem)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' });
};
/** The money runs up or down to what it is, and what came or went floats off it. */
let [purse, counted] = [NaN, NaN];
function showMoney() {
  if (purse === game.score) return;
  if (Number.isNaN(purse)) purse = counted = game.score;
  if (counted !== game.score) {
    const chip = document.createElement('span');
    chip.className = game.score > counted ? 'gain' : 'gain spent';
    chip.textContent = `${game.score > counted ? '+' : ''}${bnd(game.score - counted)}`;
    chip.addEventListener('animationend', () => chip.remove());
    document.getElementById('hud-gains')!.append(chip);
    counted = game.score;
  }
  const left = game.score - purse;
  purse = calm.matches || Math.abs(left) < 6 ? game.score : purse + left * 0.14;
  hud.score!.textContent = bnd(Math.round(purse));
  hud.score!.classList.toggle('owed', game.score < 0);
}

let prompt = '';
/** Say something under the objective for a few seconds. */
function say(text: string, seconds = 3) {
  prompt = text;
  setTimeout(() => {
    if (prompt === text) prompt = '';
  }, seconds * 1000);
}
/** Where a customer is going, by the name of the place if it is one for visitors. */
function bound(c: Customer): string {
  const p = c.place === undefined ? null : PLACES[c.place];
  return p ? `${KINDS[p.kind].icon} ${p.name}${p.stairs ? `, ${docks[c.to].name}` : ''}` : docks[c.to].name;
}
let myFares = 0; // sen earned from passengers this session, for the taxi table
function applyEvents(events: GameEvent[]) {
  for (const e of events) {
    const { customer: c } = e;
    if (e.type === 'pickup') say(c.tour !== undefined ? `"The ${TOURS[c.tour].name.toLowerCase()}, please!" · ${bnd(quoted(c))}` : `${docks[c.from].name}: "${c.tourist ? 'Can you take us to' : 'Saya mahu pergi ke'} ${bound(c)}${c.tourist ? '?' : '.'}" · ${bnd(quoted(c))}`);
    else if (e.type === 'delivery') {
      myFares += e.fare - e.fee;
      if (firstTrip) {
        firstTrip = false;
        localStorage.removeItem(FIRST_KEY);
      }
      if (c.tour !== undefined) earned('tours');
      const app = c.cashless && game.cashless;
      carry(news, c.from, c.to);
      if (app) {
        receive(rig.berangan, { at: Date.now(), from: c.from, to: c.to, sen: e.fare, fee: e.fee });
        if (phonePage === 'berangan') paintBerangan();
      }
      if (c.bomoh) bless();
      say(`"${c.bomoh ? 'Buaya will leave you alone today 🧿' : c.robbed ? 'And my slipper?!' : c.soaked && c.hunted ? 'You saved me from the crocodile!' : c.soaked ? 'I am soaked!' : 'Terima kasih!'}" +${bnd(e.fare)}${app ? ` by berangan, less ${bnd(e.fee)}` : ''}`);
      saveCareer();
    } else if (e.type === 'picture') {
      noise('click');
      complain('picture', true, c);
      if (e.sen) say(`📸 ${['Got him!', 'A good one!', 'What a close-up!'][e.n - 1]} +${bnd(e.sen)}${e.n === e.of ? (c.startled ? '' : ', and he never minded you') : `. Now within ${SHOTS[e.n].within} m`}`, 5);
    } else if (e.type === 'sight') {
      say(`📷 ${e.left ? `Lovely! ${e.left} more to see` : `Lovely! Now back to ${docks[c.to].name}`}`, 5);
      if (e.portrait && !net) ask = { c, name: e.name, x: e.x, z: e.z };
    }
    else if (e.type === 'slipped') {
      slip(c);
      spread('fell');
      say(game.docked === null ? '😱 The boat left them: someone is in the river!' : '😱 Lost their footing! Keep her pressed to the stairs. Too tricky? Settings has an arcade mode', 6);
    }
    else if (e.type === 'rescued') {
      spread('saved');
      say(c.robbed ? 'Got them! Wet, one slipper short, and paying half' : c.hunted ? '🐊 Snatched from his jaws! They will pay extra for that' : 'Got them! Wet, cross, and paying half', 4);
      complain(c.robbed ? 'robbed' : 'soaked', true, c);
    }
    else if (e.type === 'lost') {
      game.score -= LOST_FINE;
      say(`The river patrol pulled your passenger out. Fined ${bnd(LOST_FINE)}`, 6);
    } else say(c.booked ? `📞 "We waited and waited!" Your visitors at ${docks[c.from].name} have left` : `A passenger at ${docks[c.from].name} gave up waiting`, c.booked ? 6 : 3);
  }
}

// --- The boat's keep -----------------------------------------------------------
// Fuel, hull and parts (shared/rig.ts), and the money, remembered on this device.
const CAREER_KEY = 'water-taxi:career';
/** The save as this page last read or wrote it: anything else in its place is another tab's. */
let careerText = localStorage.getItem(CAREER_KEY);
const career = (() => {
  try {
    return (JSON.parse(careerText ?? 'null') ?? {}) as { rig?: unknown; money?: unknown };
  } catch {
    return {};
  }
})();
const rig = readRig(career.rig);
/** Goods aboard, and what waits at the landings (shared/goods.ts). Like passengers they are forgotten with the page; alone only. */
const hold: Load[] = [];
const quayside: Load[] = [];
/** Food to fetch and bring (shared/food.ts), and the orders on the phone he has not answered yet. */
const orders: Order[] = [];
const offers: { o: Order; until: number }[] = [];
restockGoods(quayside, docks);
/** Sen in a new boatman's pocket. */
const FLOAT = 3000;
/** A race won or a tour finished: count it, and say which sticker it brings. */
function earned(what: 'wins' | 'tours') {
  const locked = (Object.keys(STICKERS) as StickerKey[]).filter((k) => stickerNeeds(k, rig));
  rig[what]++;
  const won = locked.find((k) => !stickerNeeds(k, rig));
  if (won) setTimeout(() => say(`New sticker: ${STICKERS[won].name}! Put it on at a workshop`, 7), 3500);
}
game.score = typeof career.money === 'number' && Number.isFinite(career.money) ? Math.round(career.money) : FLOAT;
// The police look into a balance too big, once, at some moment in the first few minutes; a modest one passes at once.
if (game.score <= AUDIT_KEEP) audit(rig, game.score);
let auditAt = 30 + Math.random() * 150;
function meetAuditor() {
  if (rig.audited || t < auditAt) return;
  const fine = audit(rig, game.score);
  game.score -= fine;
  saveCareer();
  if (fine) say(`🚓 Polis: "Duit dari mana sabanyak ani?" Fined ${bnd(fine)}`, 10);
}
// A brand new player: one fare waits at the village stairs across from home, for the next village
// along, and the lines on screen say what to do until someone has been landed.
const FIRST_KEY = 'water-taxi:firsttrip';
if (careerText === null) localStorage.setItem(FIRST_KEY, '1');
let firstTrip = localStorage.getItem(FIRST_KEY) === '1';
const firstStairs = docks.findIndex((d) => d.name === FIRST_START.stairs);
if (firstTrip) {
  const [x, , z] = berthPoint(docks[firstStairs]);
  const away = (i: number) => Math.hypot(berthPoint(docks[i])[0] - x, berthPoint(docks[i])[2] - z);
  const next = docks.map((_, i) => i).filter((i) => i !== firstStairs && !docks[i].land).reduce((i, k) => (away(k) < away(i) ? k : i));
  firstFare(game, firstStairs, next, docks, layouts, 0);
}
/** The game has been played on in another tab since: saving from here would undo that. */
function outOfDate(): boolean {
  const kept = localStorage.getItem(CAREER_KEY);
  return kept !== null && kept !== careerText;
}
function saveCareer() {
  try {
    if (outOfDate()) return;
    careerText = JSON.stringify({ rig: ownRig(), money: game.score });
    localStorage.setItem(CAREER_KEY, careerText);
  } catch { /* best-effort */ }
}
/** What of the rig belongs to the boat in use, kept here while a race (Course.craft) or the police lend another: the save never hears of the loan. */
const OF_BOAT = ['boat', 'engine', 'roof', 'inside', 'style', 'fuel', 'hull'] as const;
let ownBoat: Pick<Rig, (typeof OF_BOAT)[number]> | null = null;
/** The rig as it is hers, whatever she is lent. */
const ownRig = (): Rig => (ownBoat ? { ...rig, ...ownBoat } : rig);
/** `fit` is how the police boat is fitted out; a race ends his time with the police. */
function borrow(craft: HullKey | undefined, fit?: Pick<Rig, 'engine' | 'roof' | 'style'>) {
  if (serving() && !fit) become('taxi');
  if (!craft || ownBoat) return;
  const { style } = craft === rig.boat ? rig : parkedOf(rig, craft);
  ownBoat = Object.fromEntries(OF_BOAT.map((k) => [k, rig[k]])) as unknown as NonNullable<typeof ownBoat>;
  Object.assign(rig, { boat: craft, roof: 'none', inside: insideOf(craft), style, fuel: tankOf(rig), hull: 100, ...fit });
  dressUp();
  showLook();
  frameBoat();
}
function giveBack() {
  if (!ownBoat) return;
  Object.assign(rig, ownBoat);
  ownBoat = null;
  dressUp();
  showLook();
  frameBoat();
}
/** Something at the workshop held up against her, not paid for: `on` is the rig with it fitted. */
let trial: { good: Good; on: Rig } | null = null;
/** What she is shown with. Only for looks: the rig itself is what sails. */
const fitted = (): Rig => trial?.on ?? rig;
/** The boat herself, from the rig: hull, engine, roof and everything about her looks. */
function dressUp() {
  taxi.wear(lookOf(fitted()));
  boat.hull = HULLS[rig.boat].shape;
  atHelm(boatman, fitted().boat);
  spotlight.position.set(...aboard(bigLamp() ? SPOT : LAMP, fitted().boat));
  spotlight.angle = bigLamp() ? 0.42 : 0.32;
  home.berth(rig);
  game.roof = hasRoof(rig);
  game.cashless = rig.berangan.joined;
  game.treat = treatOf(rig);
  stow();
  neonGlow.set(fitted().style.neon || '#000000').multiplyScalar(0.9);
  document.getElementById('tune-btn')!.hidden = !rig.style.props.includes('speaker');
}
/** Who carries goods up and down the steps, and what they have put down on the landing, until the boat is away. */
const porters: Porter[] = [];
const landed: { dock: number; look: Porter['look'] }[] = [];
const bearers: { who: Person; load: THREE.Group }[] = [];
const shape = new Map<Porter['look'], THREE.Mesh>();
const pile = new THREE.Group();
scene.add(pile);
let piled = '';
/** A spot on the landing: metres beside the middle of the steps' head, and back from it. */
const onLanding = (dock: number, beside: number, back: number): THREE.Vector3 => {
  const { yaw } = docks[dock];
  return waitPoint(dock).add(new THREE.Vector3(Math.cos(yaw) * beside - Math.sin(yaw) * back, 0, -Math.sin(yaw) * beside - Math.cos(yaw) * back));
};
/** What waits by the nearest landing, in two stacks with the way between them kept clear. */
function drawPile(): void {
  const dock = nearestDock(boat.pos[0], boat.pos[2]);
  const near = !net && Math.hypot(boat.pos[0] - docks[dock].pos[0], boat.pos[2] - docks[dock].pos[2]) < 90;
  const waiting = near ? [...quayside, ...hold.filter((l) => l.left)].filter((l) => l.from === dock) : [];
  const looks = [
    ...waiting.flatMap((l) => Array.from({ length: Math.max(0, (l.left ?? GOODS[l.good].seats) - porters.filter((q) => q.load === l.id && q.way === 'in' && q.p < 2).length) }, () => GOODS[l.good].look)),
    ...landed.filter((q) => near && q.dock === dock).map((q) => q.look),
  ];
  const key = `${dock} ${looks}`;
  if (key === piled) return;
  piled = key;
  for (const m of pile.children.splice(0) as THREE.Mesh[]) m.geometry.dispose();
  if (!looks.length) return;
  pile.position.copy(waitPoint(dock));
  pile.rotation.y = docks[dock].yaw;
  pile.add(goodsMesh(looks.map((look, i) => [i % 2 ? -1.6 : 1.6, Math.floor(i / 6) * 0.5, -2.2 - (Math.floor(i / 2) % 3) * 0.85, look])));
}
function drawPorters(): void {
  drawPile();
  for (const [i, b] of bearers.entries()) if (!porters.some((q) => q.who === i)) b.who.root.visible = b.load.visible = false;
  let built = false;
  for (const q of porters) {
    while (bearers.length <= q.who && !built) {
      const who = buildPerson('man', ['#3f6fa8', '#b5533c', '#4d8a5a', '#8a6a3f'][bearers.length], { seed: 11 + bearers.length * 4 });
      const load = new THREE.Group();
      scene.add(who.root, load);
      bearers.push({ who, load });
      built = true; // one a frame
    }
    const b = bearers[q.who];
    if (!b) continue;
    const down = q.p < 1;
    const k = down ? q.p : q.p < 2 ? 1 : 3 - q.p;
    // Down on one side, up on the other.
    const lane = down ? 0.45 : q.p < 2 ? 0.45 - 0.9 * (q.p - 1) : -0.45;
    const path = [onLanding(q.dock, lane, 2.7), onLanding(q.dock, lane, 0), onStair(q.dock, stem.top, (q.dock === game.docked ? gangway(q.dock).side : 0) + lane)];
    const first = path[0].distanceTo(path[1]);
    const went = k * (first + path[1].distanceTo(path[2]));
    const { root } = b.who;
    root.visible = true;
    if (went < first) root.position.lerpVectors(path[0], path[1], went / first);
    else root.position.lerpVectors(path[1], path[2], (went - first) / path[1].distanceTo(path[2]));
    const yaw = docks[q.dock].yaw + (q.p < 2 ? 0 : Math.PI);
    root.rotation.y = yaw;
    b.who.stride(q.p < 0.99 || q.p >= 2 ? went : null);
    const handing = q.p >= 1 && q.p < 2;
    b.load.visible = carries(q) || handing;
    if (carries(q) || handing) b.who.carry();
    if (!b.load.visible) continue;
    if (b.load.userData.look !== q.look) {
      b.load.clear();
      if (!shape.has(q.look)) shape.set(q.look, goodsMesh([[0, 0, 0, q.look]]));
      b.load.add(shape.get(q.look)!.clone());
      b.load.userData.look = q.look;
    }
    const hands = new THREE.Vector3(Math.sin(yaw) * 0.5, 0.92, Math.cos(yaw) * 0.5).add(root.position);
    // Passed over the rail to its place in the boat, or out of it.
    const over = handing ? (q.way === 'in' ? q.p - 1 : 2 - q.p) : 0;
    b.load.position.copy(hands).lerp(new THREE.Vector3(...stowedAt(q.load, q.piece)).applyQuaternion(boatGroup.quaternion).add(boatGroup.position), over);
    b.load.position.y += Math.sin(over * Math.PI) * 0.5;
    b.load.rotation.y = yaw;
    b.load.scale.setScalar(0.62 + 0.38 * over);
  }
}
const cargoAboard = new THREE.Group();
boatGroup.add(cargoAboard);
let stowed = '';
/** The goods in her hold and, past that, in the last of her seats, and the seats that leaves. */
function stow(): void {
  game.seats = seatsIn(rig) - Math.max(0, seatsOfGoods(hold) - holdIn(rig));
  const bags = porters.filter((q) => q.load === MEAL);
  const meals = !fixed(rig.boat) && (bags.some((q) => q.way === 'out' && q.p < 1) || (orders.some((o) => o.taken !== null) && !bags.some((q) => q.way === 'in' && q.p < 2)));
  const key = `${rig.boat} ${rig.inside} ${meals} ${hold.map((l) => `${l.id}:${aboardOf(l)}`)}`;
  if (key === stowed) return;
  stowed = key;
  for (const m of cargoAboard.children.splice(0) as THREE.Mesh[]) m.geometry.dispose();
  const at: Parameters<typeof goodsMesh>[0] = hold.flatMap((l) => Array.from({ length: aboardOf(l) }, (_, i) => [...stowedAt(l.id, i), GOODS[l.good].look] as [number, number, number, 'box' | 'sack' | 'crate']));
  if (meals) at.push([...stowedAt(MEAL, 0), 'meal']);
  if (at.length) cargoAboard.add(goodsMesh(at));
}
/** Where the piece `i` of that load lies in her. */
function stowedAt(load: number, i: number): [number, number, number] {
  const { beam, length } = HULLS[rig.boat].shape;
  const before = hold.slice(0, Math.max(0, hold.findIndex((l) => l.id === load)));
  const spots = [...holdSpots(rig.boat, rig.inside), ...seatsOf(rig.boat, rig.inside).reverse().map(([x, y, z]): [number, number, number] => [x * 0.75, y - 0.02, z])];
  return (load === MEAL ? undefined : spots[seatsOfGoods(before) + i]) ?? [0.42 * beam * 0.6, 0.14, -2.35 * length];
}
/** Spaces for goods: in the hold, and on seats nobody has or is coming for. */
const spaceLeft = (): number => Math.max(0, holdIn(rig) - seatsOfGoods(hold)) + seatsFree(game) - game.waiting.reduce((n, c) => n + (c.picked ? headsOf(c) : 0), 0);
/** What a load pays in this boat. */
const haulage = (l: Load): number => Math.round((l.sen * haulageOf(rig)) / 10) * 10;
/** What the others have last been told of her. */
let shown = '';
function showLook() {
  const look = lookOf(rig);
  const text = JSON.stringify(look);
  if (!connected || text === shown) return;
  shown = text;
  net?.sendLook(look);
}
const neonGlow = new THREE.Color();
// The lamp on the bow, which is all the light she has after dark; the big one costs money.
const bigLamp = () => fitted().style.props.includes('spot');
const spotlight = new THREE.SpotLight(0xfff0cc, 0, 90, 0.32, 0.6, 1.2);
spotlight.target.position.set(0, 0.4, 24);
boatGroup.add(spotlight, spotlight.target);
dressUp();
home.show(rig.hoard);

const SERVICE_ICON: Record<Service['kind'], string> = { fuel: '⛽', workshop: '🔧', police: CAREERS.police.icon, fire: CAREERS.fire.icon, rescue: CAREERS.rescue.icon };
/** What is worth finding by its name as one sails past. */
const LANDMARKS = [
  ...SERVICES.map((s) => ({ text: `${SERVICE_ICON[s.kind]} ${s.name.split(',')[0]}`, x: s.x, y: 8, z: s.z })),
  ...PLACES.map((p) => ({ text: `${KINDS[p.kind].icon} ${p.name}`, x: p.x, y: 8, z: p.z })),
  { text: '🏠 Home', x: HOME.x, y: 11, z: HOME.z },
];
const SERVICE_COLOR: Partial<Record<Service['kind'], string>> = { police: '#27488f', fire: '#b3281f', rescue: '#d9641c' };
/** Places the player has marked on the map: the guide arrow takes them in order. */
let waypoints: { name: string; x: number; z: number }[] = [];
const MAX_WAYPOINTS = 9;

/** The point of the player's hull furthest towards (dx, dz): where a blow from there lands. */
function hullEdge(dx: number, dz: number): [number, number] {
  const [f, l] = [new THREE.Vector3(0, 0, 1).applyQuaternion(boatGroup.quaternion), new THREE.Vector3(1, 0, 0).applyQuaternion(boatGroup.quaternion)];
  const at = HULLS[rig.boat].shape.outline.map(([x, z]): [number, number] => [boat.pos[0] + l.x * x + f.x * z, boat.pos[2] + l.z * x + f.z * z]);
  return at.reduce((m, p) => (p[0] * dx + p[1] * dz > m[0] * dx + m[1] * dz ? p : m));
}
/** Water thrown up where something hits, and a pat of the hull going into a wave. */
function splashAt(x: number, z: number, force: number, wide?: number) {
  splash.burst(x, waterAt(x, z, sea, wake, 0).height + 0.1, z, force, wide);
}

/** Someone is thrown out, unless one has been in the last `rest` seconds. */
let spilledAt = -9;
function overboard(why: string, rest = 5) {
  if (t - spilledAt < rest) return;
  const c = spill(game, boat.pos[0], boat.pos[2], t);
  if (!c) return;
  spilledAt = t;
  const seat = seatOf(c, boatGroup);
  // Over the side they are flung to; if to neither, the one they sit on.
  const side = Math.sign(Math.abs(grip.felt[0]) > 2 ? grip.felt[0] : seat[0]) || 1;
  const rider = passengers.get(c.id);
  const [ahead, , along] = rotate(boat.q, [0, 0, 1]);
  const heading = Math.atan2(ahead, along);
  if (rider) rider.fall = fallFrom(seat, heading + facing(seat), side, capsized ? 1 : 3.1);
  complain('gone', true);
  say(why, 4);
}
const mySway = newSway();
/** The boatman himself, once she is over: he swims beside her until she is righted. */
let mySwim: { fall: Fall | null; at: { x: number; z: number } } | null = null;
function driverOut(): void {
  const over = capsized > 0.3 && !ashore && !bird;
  if (over !== !!mySwim) {
    if (over && fishing.on) stopFishing();
    mySwim = over ? { fall: fallFrom(helmOf(rig.boat), 0, Math.random() < 0.5 ? -1 : 1, 1), at: { x: boat.pos[0], z: boat.pos[2] } } : null;
    driver.visible = !over;
    walker.stride(null);
  }
  if (!mySwim) return;
  if (mySwim.fall && !tumble(mySwim.fall, walker.root, walker, mySwim.at)) mySwim.fall = null;
  if (!mySwim.fall) swim(walker.root, walker, mySwim.at);
}
/** The hull hits something at `impact` m/s. */
function crash(impact: number, what: string) {
  for (const o of orders) shakeUp(o, impact);
  const loss = knock(rig, impact);
  if (loss < 0.5) return;
  thud(impact);
  say(`${what} Hull -${Math.ceil(loss)}%`);
  complain('crash', true);
  if (impact > 2.5) spread('crashed');
  if (impact > 3.5) overboard(`${what} Someone went over the side!`);
  if (!net && !race && !serving() && !helped() && !HULLS[rig.boat].jet && catches(impact)) catchFire();
}

// --- Fire (shared/fire.ts) ------------------------------------------------------
// Offline only, like the traffic whose fire boat puts it out.
const myFire = () => fireOn(traffic, boat);
/** Black from a fire, and smoking, until the workshop has mended her. */
let charred = false;
function catchFire() {
  if (myFire()) return;
  ignite(traffic, boat);
  say('🔥 Fire! The fire boat is on its way', 6);
  complain('fire', true);
}
function bucket() {
  const f = myFire();
  if (!f) return;
  douse(f, BUCKET);
  noise('plop');
  splash.jet([boat.pos[0], boat.pos[1] + 1.4, boat.pos[2]], [boat.pos[0], boat.pos[1] + 0.4, boat.pos[2]], true, 0.12);
}
/** What a fire does to her while it lasts, and where she goes after it. */
function stepMyFire() {
  const f = myFire();
  if (!f) return;
  charred = true;
  rig.hull = Math.max(Math.min(rig.hull, CHARS.floor), rig.hull - CHARS.rate * f.heat * STEP);
  if (f.heat > 0) return;
  traffic.fires.splice(traffic.fires.indexOf(f), 1);
  rig.hull = Math.min(rig.hull, CHARS.after);
  neonGlow.set(rig.style.neon || '#000000').multiplyScalar(0.9);
  callForHelp('workshop');
  say('💦 The fire is out! You are being towed to the workshop', 7);
}
/** Whose boat that is. */
const ownerOf = (body: Body) => traffic.taxis.find((x) => x.v.body === body)?.v.name ?? 'A boat';
/** The fire nearest the player, for the fire brigade. */
const alight = () => traffic.fires.filter((f) => f.body !== boat).sort((a, b) => Math.hypot(a.body.pos[0] - boat.pos[0], a.body.pos[2] - boat.pos[2]) - Math.hypot(b.body.pos[0] - boat.pos[0], b.body.pos[2] - boat.pos[2]))[0];
let hosing = false;
/** Where the water lands, and the fire it lands on, while he aims the hoses himself (aimHose). */
let jet: { at: V3; on: Fire | null } = { at: [0, 0, 0], on: null };
/** What the brigade is called to in the villages (shared/calls.ts), and the kitten's place on the roof. */
let callout: Call | null = null;
const perch = new THREE.Vector3();
/** When the next call comes in, for the fire brigade and the assistance alike. */
let alarm = 0;
const ROTA: (CallKind | 'boat')[] = ['kitten', 'house', 'boat', 'snake'];
let turn = Math.floor(Math.random() * ROTA.length);
const whereabouts = (x: number, z: number) => docks[nearestDock(x, z)].name;
/** A task done: paid, counted, and a while until the next. */
function finish(duty: Duty, sen: number, text: string, rest = 20): void {
  game.score += sen;
  rig.papers.done[duty]++;
  alarm = t + rest;
  noise('win');
  saveCareer();
  say(`${text} +${bnd(sen)}`, 6);
}
/** The next call comes in over the radio. */
function dispatch(): void {
  alarm = t + 8;
  const what = ROTA[turn++ % ROTA.length];
  if (what === 'boat') {
    const about = traffic.taxis.filter((x) => !x.charred && x.state === 'going');
    if (!about.length) return;
    const { v } = about[Math.floor(Math.random() * about.length)];
    ignite(traffic, v.body);
    return say(`🚨 Fire call! ${v.name}'s boat is burning`, 6);
  }
  const from: [number, number] = [boat.pos[0], boat.pos[2]];
  callout = newCall(what, from, traffic.grid, whereabouts, (at) => !!findPath(traffic.grid, from, at, 2.2));
  if (!callout) return;
  if (what === 'kitten') findPerch(callout);
  noise('bite');
  say(what === 'house' ? `🚨 A house is on fire at ${callout.where}!` : what === 'kitten' ? `🚨 "Kucing ku di bumbung!" A kitten is stuck at ${callout.where}` : `🚨 "Ada ular dalam rumah!" A snake in a house at ${callout.where}`, 7);
}
/** On the boat's side of the roof, near its edge: looked for from outside in, on the village as it is drawn from furthest off, which is quick. */
function findPerch(c: Call): void {
  const [dx, dz] = [c.at[0] - c.x, c.at[1] - c.z];
  const long = Math.hypot(dx, dz);
  perch.set(c.x, c.top, c.z);
  const roofs: THREE.Object3D[] = [];
  townRoot?.traverse((o) => { if (o instanceof THREE.LOD && Math.hypot(o.position.x - c.x, o.position.z - c.z) < 90) roofs.push(o.children[o.children.length - 1]); });
  for (let r = Math.min(long - 2, 5); r >= 0; r -= 0.7) {
    const from = new THREE.Vector3(c.x + (dx / long) * r, 40, c.z + (dz / long) * r);
    const [hit] = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0)).intersectObjects(roofs);
    if (hit && hit.point.y > DECK_Y + 2 && hit.point.y < c.top + 0.5) return void perch.copy(hit.point);
  }
}
/** The player as the fire brigade: calls come in, and water goes where he aims it. */
function stepFireman() {
  traffic.brigade.off = fireman;
  if (!fireman || net) return;
  const burning = alight();
  if (!callout && !burning) {
    if (t > alarm) dispatch();
    return;
  }
  if (hosing && jet.on) douse(jet.on, HOSE.douse * STEP);
  if (burning && burning.heat <= 0 && jet.on === burning) return finish('fire', PAY.boat, `🚒 Fire out! ${ownerOf(burning.body)}: "Tarima kasih banar!"`);
  if (!callout) return;
  const { kind, at, fire } = callout;
  if (fire) {
    if (stepFire(fire, STEP)) return;
    callout = null;
    if (jet.on === fire) return finish('fire', PAY.house, '🏠 The house is saved!');
    alarm = t + 15;
    return say('🏚️ The house has burnt out. Quicker next time', 6);
  }
  const beside = Math.hypot(at[0] - boat.pos[0], at[1] - boat.pos[2]) < BESIDE.within && horizontalSpeed(boat) < BESIDE.speed;
  if (kind !== 'kitten') return;
  callout.up = Math.max(0, callout.up + ((beside ? 1 : -2) * STEP) / (2 * BESIDE.ladder));
  if (callout.up < 1) return;
  callout = null;
  finish('fire', PAY.kitten, '🐱 "Meow!" The kitten is safe and sound');
}
function setHosing(on: boolean): void {
  if (on === hosing) return;
  hosing = on;
  setEyes(false);
  Object.assign(orbit, { yaw: 0, pitch: on ? 0.04 : orbitControl.home.pitch });
  sights3d(on ? 'gun' : null);
  if (on) say('💦 Drag to aim. Keep the water on the flames', 5);
}
/** Flames, smoke and water on the river. */
function drawFires(dt: number) {
  const near = (x: number, z: number, m = 260) => Math.hypot(x - camera.position.x, z - camera.position.z) < m;
  const yawOf = ({ q }: Body) => { const [x, , z] = rotate(q, [0, 0, 1]); return Math.atan2(x, z); };
  if (net || dt <= 0) return;
  for (const { body, heat } of traffic.fires) if (heat > 0 && near(body.pos[0], body.pos[2])) splash.blaze(body.pos[0], body.pos[1], body.pos[2], yawOf(body), 5.5 * (body.hull?.length ?? 1), heat, dt);
  const smoulder = [...traffic.taxis.filter((x) => x.charred).map((x) => x.v.body), ...(charred && rig.hull <= CHARS.after ? [boat] : [])];
  for (const body of smoulder) if (!fireOn(traffic, body) && near(body.pos[0], body.pos[2], 160) && Math.random() < dt * 5) splash.drop(body.pos[0], body.pos[1] + 0.6, body.pos[2], 0.6, 1.3 + Math.random(), 0.2, 0.4, 2.6, 2);
  if (rig.hull > CHARS.after) charred = false;
  const { brigade: b } = traffic;
  if (b.spraying && b.target && brigadeCraft.root.visible) play(brigadeCraft.guns!, b.target.body, true, dt);
  if (fireman && hosing && !ashore && !bird) for (const from of playHoses(fireEngine.guns, jet.at)) splash.jet(from, jet.at, !!jet.on, dt);
  if (callout?.fire && near(callout.x, callout.z)) {
    // Out through the roof, and out of the windows on the side the boat lies.
    const { x, z, top, at: [bx, bz], fire: { heat, body } } = callout;
    const k = 4.2 / Math.max(1, Math.hypot(bx - x, bz - z));
    splash.blaze(x, top - 0.7, z, yawOf(body), 5, heat, dt);
    splash.blaze(x + (bx - x) * k, DECK_Y + 1, z + (bz - z) * k, Math.atan2(bx - x, bz - z) + Math.PI / 2, 5, heat * 0.8, dt);
  }
  drawKitten();
  const mine = myFire();
  if (mine) neonGlow.set('#ff7a1f').multiplyScalar(mine.heat * (0.8 + 0.25 * Math.sin(t * 17) * Math.sin(t * 7.3)));
}
const kitten = new THREE.Group();
{
  // The ship's cat, set on her own four feet and grown to be seen from the river.
  const cat = propAlone('cat', { ...newStyle(), name: '' });
  const box = new THREE.Box3().setFromObject(cat);
  cat.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  kitten.add(cat);
  kitten.scale.setScalar(1.7);
  kitten.visible = false;
  scene.add(kitten);
}
const foot = new THREE.Vector3();
/** On the roof until the ladder is up; then down it into the boat. */
function drawKitten(): void {
  kitten.visible = fireman && callout?.kind === 'kitten' && Math.hypot(callout.x - camera.position.x, callout.z - camera.position.z) < 220;
  ladder.root.visible = kitten.visible && callout!.up > 0;
  if (!kitten.visible) return;
  boatGroup.localToWorld(foot.set(0, 1.95, -0.6));
  const down = Math.max(0, callout!.up * 2 - 1);
  kitten.position.lerpVectors(perch, foot, down);
  kitten.rotation.y = Math.atan2(boat.pos[0] - perch.x, boat.pos[2] - perch.z);
  ladder.span(foot, perch, Math.min(1, callout!.up * 2));
}
function play(guns: THREE.Group[], { pos: [x, y, z] }: Pick<Body, 'pos'>, hot: boolean, dt: number) {
  for (const from of playHoses(guns, [x, y + 0.6, z])) splash.jet(from, [x, y + 0.4, z], hot, dt);
}
// --- Pictures (PORTRAIT in shared/tours.ts) ----------------------------------------
interface Lens { k: number; face: string; note: string; bad: boolean }
const lensBox = document.getElementById('lens')!;
let lensWas = '';
/** The bar under the job: how far they are with their pictures, or how uneasy the crocodile is. */
function showLens(l: Lens | null): void {
  const key = l ? `${l.k.toFixed(2)} ${l.face} ${l.note} ${l.bad}` : '';
  if (key === lensWas) return;
  lensWas = key;
  lensBox.hidden = !l;
  if (!l) return;
  lensBox.classList.toggle('bad', l.bad);
  document.getElementById('lens-face')!.textContent = l.face;
  document.getElementById('lens-note')!.textContent = l.note;
  document.getElementById('lens-bar')!.style.scale = `${Math.min(1, l.k).toFixed(2)} 1`;
}
/** They want a picture of themselves at the sight they have just seen. */
let ask: { c: Customer; name: string; x: number; z: number } | null = null;
/** Looking at one of them through the camera: good ones so far, tries, the face made now and until when; `after` is the look at the last one. */
let shoot: { c: Customer; name: string; x: number; z: number; good: number; tries: number; face: string; until: number; sober: number; after: boolean } | null = null;
const SMILE = '😁';
const FACES: [string, string][] = [['😐', 'Ready…'], ['🥱', 'A yawn'], ['🤧', 'Bless you!'], ['😑', 'Eyes shut'], ['🫣', 'Hair in the way'], ['🗣️', 'Still talking']];
const shootBox = document.getElementById('shoot')!;
const [faceText, noteText, dots] = ['shoot-face', 'shoot-note', 'shoot-dots'].map((id) => document.getElementById(id)!);
function pose(c: Customer): void {
  if (!ask) return;
  shoot = { ...ask, c, good: 0, tries: 0, face: '😐', until: t + 1.6, sober: 0, after: false };
  ask = null;
  noteText.textContent = 'Press when they smile 😁';
  faceText.textContent = '😐';
  dots.textContent = '⚪'.repeat(PORTRAIT.want);
  shootBox.hidden = false;
  document.body.classList.add('shooting');
  letGo();
}
function endShoot(): void {
  if (!shoot) return;
  const { good, tries, c } = shoot;
  shoot = null;
  driver.visible = !mySwim && !ashore;
  shootBox.hidden = true;
  document.body.classList.remove('shooting');
  const perfect = good === PORTRAIT.want && tries === good;
  const sen = good * PORTRAIT.sen + (perfect ? PORTRAIT.perfect : 0);
  c.extra = (c.extra ?? 0) + sen;
  say(sen ? `🤳 ${perfect ? 'Every one perfect!' : good === PORTRAIT.want ? 'They love them!' : 'Well, some came out.'} +${bnd(sen)} on the fare` : '🤳 "Never mind, we have the memory"', 5);
}
/** Indoors after a snake (shared/calls.ts), with the camera's own buttons: a hand instead of the shutter. */
let snaring = false;
const SNAKE = { hides: ['🪴', 'It is hiding…'], looks: ['🐍', 'It is looking at you. Wait!'], turns: ['💨', 'Its back is turned: grab it!'] } as const;
const goBtn = document.getElementById('shoot-go')!;
function goIn(): void {
  if (!callout?.snake) return;
  snaring = true;
  Object.assign(callout.snake, { mood: 'hides', until: t + 1.2 });
  shootBox.hidden = false;
  shootBox.classList.add('snare');
  document.body.classList.add('shooting');
  goBtn.textContent = '🫳';
  goBtn.setAttribute('aria-label', 'Grab the snake');
  letGo();
}
function goOut(): void {
  snaring = false;
  shootBox.hidden = true;
  shootBox.classList.remove('snare');
  document.body.classList.remove('shooting');
  goBtn.textContent = '📸';
  goBtn.setAttribute('aria-label', 'Take the picture');
}
function stepSnare(): void {
  if (!snaring) return;
  if (!fireman || !callout?.snake || capsized) return goOut();
  const s = callout.snake;
  stepSnake(s, t);
  if (s.mood === 'hides' && s.until - t > 0.7 && noteText.textContent!.startsWith('🤏')) return; // the word on the last grab
  const [face, words] = SNAKE[s.mood];
  if (faceText.textContent !== face) [faceText.textContent, noteText.textContent] = [face, words];
  dots.textContent = '🟢'.repeat(s.got) + '⚪'.repeat(GRABS - s.got);
}
function snatchSnake(): void {
  const how = grab(callout!.snake!, t);
  noise(how === 'bit' ? 'snap' : 'click');
  shootBox.classList.remove('flash');
  void shootBox.offsetWidth;
  if (how === 'bit') shootBox.classList.add('flash');
  faceText.textContent = how === 'bit' ? '😱' : '💪';
  noteText.textContent = how === 'bit' ? '🤏 Hisss! Too soon, it slipped away' : '🤏 Got hold of it. Again!';
  if (how !== 'caught') return;
  callout = null;
  goOut();
  finish('fire', PAY.snake, '🐍 Caught, and in the sack! It goes back to the forest');
}
function shutter(): void {
  if (snaring) return snatchSnake();
  if (!shoot || shoot.after) return;
  const hit = shoot.face === SMILE;
  shoot.tries++;
  if (hit) shoot.good++;
  Object.assign(shoot, { after: true, until: t + 1.4 });
  noise(hit ? 'win' : 'click');
  shootBox.classList.remove('flash');
  void shootBox.offsetWidth; // so that it starts again
  shootBox.classList.add('flash');
  noteText.textContent = hit ? 'A lovely one! 💛' : shoot.face === '😐' ? 'Too soon: nobody is smiling' : `${shoot.face} Oh no. Delete that one!`;
  dots.textContent = '🟡'.repeat(shoot.good) + '⚪'.repeat(PORTRAIT.want - shoot.good);
}
document.getElementById('shoot-go')!.addEventListener('pointerdown', (e) => { e.preventDefault(); shutter(); });
document.getElementById('shoot-go')!.addEventListener('click', (e) => { if (!e.detail) shutter(); }); // from a keyboard or a screen reader
document.getElementById('shoot-quit')!.addEventListener('click', () => (snaring ? goOut() : endShoot()));
const [seatAt, lensAt] = [new THREE.Vector3(), new THREE.Vector3()];
function stepShoot(): void {
  const gone = (c: Customer) => !game.aboard.includes(c) || race || helped() || capsized || !!myFire();
  if (ask && (gone(ask.c) || Math.hypot(ask.x - boat.pos[0], ask.z - boat.pos[2]) > 60)) ask = null;
  if (!shoot) return;
  if (gone(shoot.c)) return endShoot();
  if (t > shoot.until) {
    if (shoot.after && (shoot.good === PORTRAIT.want || shoot.tries >= PORTRAIT.tries)) return endShoot();
    shoot.after = false;
    // A smile after one to three other faces, each a little shorter than the last.
    const smile = shoot.face !== SMILE && (shoot.sober >= 3 || (shoot.sober > 0 && Math.random() < 0.45));
    const [face, words] = smile ? [SMILE, 'NOW!'] : FACES.filter(([f]) => f !== shoot!.face)[Math.floor(Math.random() * (FACES.length - 1))];
    Object.assign(shoot, { face, sober: smile ? 0 : shoot.sober + 1, until: t + (smile ? 1.15 - 0.12 * shoot.good : 0.8 + Math.random() * 0.8) });
    faceText.textContent = face;
    noteText.textContent = words;
  }
  // From the far side of them, so that the sight is behind; and they turn to the camera.
  const rider = passengers.get(shoot.c.id);
  if (!rider) return;
  rider.root.getWorldPosition(seatAt);
  const away = Math.atan2(seatAt.x - shoot.x, seatAt.z - shoot.z);
  const [fx, , fz] = rotate(boat.q, [0, 0, 1]);
  rider.root.rotation.y = away - Math.atan2(fx, fz);
  lensAt.set(seatAt.x + Math.sin(away) * 2.3, seatAt.y + 0.85, seatAt.z + Math.cos(away) * 2.3);
  camera.position.copy(lensAt);
  camera.lookAt(seatAt.x, seatAt.y + 0.72, seatAt.z);
  driver.visible = driver.getWorldPosition(new THREE.Vector3()).distanceTo(lensAt) > 1.3;
}

// --- Si Buaya (shared/croc.ts) ----------------------------------------------------
// Offline only, like the rest of the traffic.
const croc = newCroc();
const buaya = buildBuaya();
scene.add(buaya.root);
/** Where he was last seen, for the map. */
const sighted = { x: croc.x, z: croc.z };
let hornAt = -9;
/** When he was last called a log, and sen for seeing him home. */
let blinked = -99;
const ESCORT = 2000;
/** The bomoh has spoken to him: until midnight he bothers nobody. */
const BLESSED_KEY = 'water-taxi:bomoh';
let blessed = Number(localStorage.getItem(BLESSED_KEY)) || 0;
function bless(): void {
  blessed = new Date().setHours(24, 0, 0, 0);
  localStorage.setItem(BLESSED_KEY, String(blessed));
}
/** Someone ashore cries out. */
let scream: { text: string; x: number; y: number; z: number; at: number } | null = null;
const strayed = () => !net && !bird?.swim && croc.haunt !== 0;
function seeHome(): void {
  sendHome(croc);
  splashAt(croc.x, croc.z, 5);
  game.score += ESCORT;
  saveCareer();
  say(`🐊 Off home he goes, grumbling. +${bnd(ESCORT)}`, 5);
}
const onCrocTour = (c: Customer) => c.tour !== undefined && TOURS[c.tour].stops.some((s) => s.wild);
function stepBuaya(input: BoatInput): void {
  if (bird?.swim) return; // the player is him
  const [x, z] = self();
  const fan = game.aboard.find((c) => onCrocTour(c) && touring(c));
  const bomoh = game.aboard.find((c) => c.bomoh);
  const speed = horizontalSpeed(boat);
  const free = !ashore && !bird && !flight;
  const calm = !!bomoh || Date.now() < blessed;
  const e = stepCroc(croc, {
    boat: [x, z],
    speed,
    revs: free ? Math.abs(input.throttle) : 0,
    idle: free && speed < 1 && game.docked === null && !fishing.on && !race && !helped() && !capsized && !myFire() && !serving(),
    loud: free && (t - hornAt < 0.4 || (!fan && Math.abs(input.throttle) > 0.6 && speed > 3.5)),
    guests: !!fan || police,
    home: !!fan,
    calm,
    swimmers: game.overboard.filter((c) => !c.robbed).map((c) => ({ id: c.id, x: c.fell!.x, z: c.fell!.z })),
    fish: fishing.fish(),
  }, STEP);
  const d = Math.hypot(croc.x - x, croc.z - z);
  if (isUp(croc) && d < 60) [sighted.x, sighted.z] = [croc.x, croc.z];
  if (fan && d > 150) waved.delete('shy');
  if (fan && d < 95 && touring(fan) && TOURS[fan.tour!].stops[fan.stop ?? 0].wild && !waved.has('shy')) {
    waved.add('shy');
    say('🤫 Slow down now: he is shy. Come close bit by bit, and wait when he gets uneasy', 8);
  }
  if (!e) return;
  const prey = game.overboard.find((c) => c.id === croc.prey);
  if (e === 'blink' && !fan && t - blinked > 90) {
    blinked = t;
    say('👀 Did that log just blink?', 4);
  } else if (e === 'sank') splashAt(croc.x, croc.z, 2);
  else if (e === 'greets') {
    if (bomoh) complain('bomoh', true, bomoh);
    say('🐊 Si Buaya comes to say hello. He is in a good mood today', 5);
  } else if (e === 'hunting' && prey) {
    prey.hunted = true;
    birds.flush(croc.x, croc.z);
    say('🐊 Si Buaya heard the splash! Reach them first. The horn keeps him off for a while', 7);
    complain('buaya', true);
  } else if (e === 'stole' && prey) {
    prey.robbed = true;
    splashAt(croc.x, croc.z, 8);
    noise('bite');
    say('🩴 Ngap! He has a slipper, and he is very pleased with it', 5);
  } else if (e === 'scared') {
    splashAt(croc.x, croc.z, 5);
    say('🐊 That scared him off. For now', 4);
  } else if (e === 'spooked') {
    splashAt(croc.x, croc.z, 6);
    for (const c of game.aboard) if (onCrocTour(c)) c.startled = true;
    say('🐊 You frightened him! Stop, wait quietly, and he will come up', 5);
  } else if (e === 'stalks') {
    birds.flush(croc.x, croc.z);
    complain('buaya', true);
    say('🐊 Something is following you… Sound the horn, or go!', 6);
  } else if (e === 'bump') nudge(x - croc.x, z - croc.z);
  else if (e === 'grab') fishing.snatched();
}
/** He knocks the boat, from below and to one side. */
function nudge(dx: number, dz: number): void {
  const d = Math.hypot(dx, dz) || 1;
  const before: V3 = [...boat.vel];
  const k = HULLS[rig.boat].jet ? 0.5 : 1;
  boat.vel = [boat.vel[0] + (dx / d) * 1.3 * k, boat.vel[1] + 0.9 * k, boat.vel[2] + (dz / d) * 1.3 * k];
  const side = rotate(boat.q, [1, 0, 0]);
  boat.omega = v3.add(boat.omega, v3.scale(rotate(boat.q, [0, 0, 1]), (side[0] * dx + side[2] * dz > 0 ? -0.8 : 0.8) * k));
  shake(before);
  rig.hull = Math.max(1, rig.hull - 2);
  splashAt(boat.pos[0] - (dx / d) * 1.4, boat.pos[2] - (dz / d) * 1.4, 7);
  thud(3);
  complain('buaya', true);
  say('🐊 DUM! He wants you out of his water', 5);
}

/** Being him: slippers so far, the most ever, whom he has frightened lately, and until when the police look away. */
const HAUL_KEY = 'water-taxi:selipar';
let haul = 0;
let bestHaul = Math.max(0, Math.floor(Number(localStorage.getItem(HAUL_KEY)) || 0));
const wary = new Map<object, number>();
let [snapped, pardoned] = [-9, 0];
interface Victim { name: string; x: number; z: number; d: number; reach: number; fright: () => number }
/** Whoever has slippers to lose, the nearest first. */
function victims(): Victim[] {
  const [x, z] = self();
  const add = (name: string, key: object, [vx, vz]: readonly [number, number], reach: number, fright: () => number): Victim[] =>
    t < (wary.get(key) ?? 0) ? [] : [{ name, x: vx, z: vz, d: Math.hypot(vx - x, vz - z), reach, fright: () => (wary.set(key, t + 40), fright()) }];
  return [
    ...traffic.taxis.filter((q) => q.crew.some((c) => c.phase === 'aboard')).flatMap((q) => add(q.v.name, q, q.v.at, 9, () => {
      const { vel } = q.v.body;
      q.v.body.vel = [vel[0] * 1.5, vel[1] + 0.8, vel[2] * 1.5];
      cry(BUAYA, q.v.at[0], q.v.body.pos[1] + 3.7, q.v.at[1]);
      return q.crew.length;
    })),
    ...traffic.fishers.flatMap((f) => add('A fisherman', f, f.at, 9, () => {
      cry(['Ikan ku! 🐟😭', 'Buaya mancuri! 🐊'], f.at[0], f.body.pos[1] + 3, f.at[1]);
      return 1;
    })),
    ...docks.flatMap((k, i) => {
      if (!game.waiting.some((c) => c.from === i)) return [];
      const foot = onStair(i, 0);
      return add(k.name, k, [foot.x, foot.z], 11, () => {
        const top = waitPoint(i);
        cry(BUAYA, top.x, top.y + 1.8, top.z);
        return scareOff(game, i, layouts, t) ? 1 : 0;
      });
    }),
  ].sort((a, b) => a.d - b.d);
}
function cry(list: string[], x: number, y: number, z: number): void {
  scream = { text: list[Math.floor(Math.random() * list.length)], x, y, z, at: t };
}
/** The jaws. From below, before anyone has seen him, they frighten twice as well. */
function ngap(): void {
  if (!bird?.swim || t - snapped < 0.7) return;
  snapped = t;
  const { swim } = bird;
  const sudden = swim.up < 2.5;
  swim.down = false;
  noise('bite');
  splashAt(bird.x + Math.sin(bird.yaw) * 2, bird.z + Math.cos(bird.yaw) * 2, sudden ? 9 : 5);
  const [v] = victims();
  if (!v || v.d > v.reach) return say(v ? `Ngap! Nothing but water. ${v.name} is ${Math.round(v.d)} m away` : 'Ngap! Nothing but water', 2);
  const got = v.fright() * (sudden ? 2 : 1);
  haul += got;
  if (haul > bestHaul) localStorage.setItem(HAUL_KEY, String((bestHaul = haul)));
  say(`🩴 +${got}${sudden ? ' Surprise! Double!' : ''} ${v.name} will not forget that`, 3);
}
function submerge(): void {
  const s = bird?.swim;
  if (!bird || !s) return;
  if (!s.down && s.breath < 3) return say('Breathe first', 2);
  s.down = !s.down;
  splashAt(bird.x, bird.z, 3);
}
/** The player's own swimming, and the police, who take half of what he has when they see him. */
function stepPaddle(b: Bird, dt: number, throttle: number, steer: number): void {
  const swim = b.swim!;
  stepSwim(b, swim, throttle, steer, dt);
  b.y = waterAt(b.x, b.z, sea, wake, 0).height;
  if (Math.hypot(b.x - boat.pos[0], b.z - boat.pos[2]) > 30) waved.delete('perch');
  if (swim.depth > 0.5 || t < pardoned || !haul || !traffic.police.some((v) => Math.hypot(v.at[0] - b.x, v.at[1] - b.z) < 13)) return;
  pardoned = t + 15;
  const lost = Math.ceil(haul / 2);
  haul -= lost;
  say(`🚓 Polis Marin saw you! They take back ${lost} slipper${lost > 1 ? 's' : ''}. Dive!`, 5);
}
let [lids, gape] = [0, 0];
function drawBuaya(dt: number, day: number): void {
  const swim = bird?.swim;
  const at = swim ? bird! : croc;
  const near = !net && Math.hypot(at.x - camera.position.x, at.z - camera.position.z) < 240;
  buaya.root.visible = near && !(swim && eyes);
  if (!near) return;
  const loot = swim ? haul > 0 : croc.loot > 0;
  const depth = swim ? swim.depth : croc.depth;
  const bites = swim ? t - snapped < 0.5 : croc.mode === 'hooked' || croc.loot > 13;
  lids += ((swim || croc.mode !== 'log' ? 1 : 0) - lids) * (1 - Math.exp(-dt * 6));
  gape += ((bites ? 0.55 + 0.45 * Math.sin(t * 13) : loot ? 0.16 : 0) - gape) * (1 - Math.exp(-dt * 16));
  const water = waterAt(at.x, at.z, sea, wake, 0).height;
  buaya.pose({ x: at.x, z: at.z, yaw: at.yaw, roll: swim ? bird!.roll : 0, depth, speed: Math.abs(at.speed), eyes: lids, jaws: gape, loot }, water, t, day);
  // Bubbles give him away.
  if (depth > 0.15 && Math.random() < dt * 9) splash.drop(at.x + (Math.random() - 0.5) * 0.7, water + 0.03, at.z + (Math.random() - 0.5) * 0.7, 0, 0.5, 0, 0.12 + Math.random() * 0.14, 0.7);
}

/** What the last step did to those aboard: they sway, then lose their hold, then go. */
function shake(before: V3): void {
  const was = grip.lost;
  const slipped = stepGrip(grip, jolt(boat.q, before, boat.vel, STEP), STEP, holdOf(rig));
  if (!game.aboard.length) grip.lost = 0;
  else if (capsized > 0.3) overboard('Capsized! Everyone is in the water', 0.35);
  else if (slipped) overboard('Shaken too hard: someone went over the side!');
  else if (was < 0.4 && grip.lost >= 0.4) say('Too rough! They are losing their grip');
  // Nobody drowns waiting for the launch.
  if (capsized || helped()) for (const c of game.overboard) c.fell!.at += STEP;
}

/** Help on its way without a launch to watch (online, or nowhere to sail one): when it lands. */
let rescue: { at: number; kind: Help } | null = null;
/** What a damaged hull is doing to the boat, in words. */
const slowed = () => `Engine power down ${Math.round((1 - soundness(rig.hull)) * 100)}%`;
function callForHelp(kind: Help) {
  if (flight) return say('Land first', 3);
  if (ashore) castOff(); // they come for the boat, and whoever sails her
  endRace();
  if (!net && callTow(traffic, [boat.pos[0], boat.pos[2]], kind)) return say('River assistance is on the way', 5);
  rescue = { at: t + (kind === 'fuel' ? 20 : 12), kind };
  say('River assistance is on the way', 5);
}
function towed({ name }: Service) {
  saveCareer();
  say(`Towed to ${name}. No charge`, 6);
}
const UPRIGHT = 'River assistance turned your boat upright. No charge';
/** The launch, and the rope to it. True while the rope is on. */
function runTow(): boolean {
  const { tow } = traffic;
  if (!tow) return false;
  const was = tow.phase;
  if (!stepTow(traffic, boat, STEP, sea, riverWater)) {
    rescue = { at: t + 6, kind: tow.right ? 'right' : (tow.to.kind as Help) };
    say('The launch cannot get through: another one is coming', 5);
  } else if (was === 'towing' && tow.phase === 'done') towed(tow.to);
  else if (was === 'righting' && tow.phase === 'done') say(UPRIGHT, 5);
  return tow.phase === 'towing';
}

// The weather turns by itself (shared/sky.ts), unless the phone says otherwise. Local, like the clock, and
// alone on the river it moves the water too; online everyone's boat rides the same waves.
const WEATHER_KEY = 'water-taxi:weather';
const RAIN_KEY = 'water-taxi:rain'; // what it was before there was more to it than rain
let weatherMode: WeatherKey | 'auto' = WEATHER_KEYS.find((k) => k === localStorage.getItem(WEATHER_KEY)) ?? (({ dry: 'clear', rain: 'rain' } as const)[localStorage.getItem(RAIN_KEY) ?? ''] ?? 'auto');
let weather: WeatherKey = weatherMode === 'auto' ? 'clear' : weatherMode;
let turnsAt = 120 + Math.random() * 120;
const air: Air = airOf(weather);
const lightning = { at: 12, lit: 0 };
/** The waves as a share of the ordinary ones. */
const seaShare = () => (net ? 1 : air.sea * (calmWater ? 0.45 : 1));
function stepWeather(dt: number) {
  if (weatherMode !== 'auto') weather = weatherMode;
  else if (t > turnsAt && !firstTrip) {
    weather = nextWeather(weather, hourNow(), Math.random());
    const { lasts: [least, most], news } = WEATHERS[weather];
    turnsAt = t + least + Math.random() * (most - least);
    say(weather === 'rain' ? `${news} ${game.roof ? 'They will be glad of your roof' : 'Nobody boards a boat without a roof'}` : news, 5);
  }
  stepAir(air, WEATHERS[weather], dt);
  setAir(air);
  game.rain = air.rain > 0.4;
  if (!net) {
    const share = seaShare();
    setSea(share, lightWater);
    setSwell(share);
  }
  // Lightning: a flicker, and the thunder after it.
  lightning.lit = Math.max(0, lightning.lit - dt * 3.2);
  if (air.rain > 0.85 && air.wind > 0.8 && t > lightning.at) {
    lightning.at = t + 7 + Math.random() * 16;
    lightning.lit = 1;
    if (audio && !muted) boom(audio.ctx, 0.5 + Math.random() * 3, 0.9, false);
  }
  setFlash(calm.matches ? 0 : lightning.lit * (0.55 + 0.45 * Math.sin(lightning.lit * 21)));
}

// --- The other boats -----------------------------------------------------------
// shared/traffic.ts moves them; offline only, as the server owns every boat online.
const world = { pillars: pillarColliders, walls: stairWalls };
const traffic = createTraffic(docks, navGrid({ ...world, walls: [...stairWalls, ...reserved()] }), world);
/** How each boatman is with the player while he works for himself. */
const GREED = traffic.taxis.map((x) => x.greed);
/** What a hull bumps of the player's village, among the other walls. */
let kampongWalls: Wall[] = [];

/** The village as it is now, to be seen, walked on and bumped into; online there is none, since the host knows nothing of it. */
function showKampong(): void {
  const c = net ? null : rig.company;
  for (const w of kampongWalls) stairWalls.splice(stairWalls.indexOf(w), 1);
  stairWalls.push(...(kampongWalls = settleIn(c)));
  kampong.show(c ?? newCompany(), myName);
  traffic.taxis.forEach((x, i) => {
    const mine = rig.company.staff.includes(i);
    x.greed = mine ? 0 : GREED[i];
    const root = taxiCrafts[i].root;
    const old = root.getObjectByName('company');
    if (old) {
      old.removeFromParent();
      old.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    if (mine) root.add(companyFlag(rig.company.drawing, rig.company.roof));
  });
}
const fleet: { v: Vessel; craft: Craft; tag: THREE.Sprite | null; wake: Wake | null }[] = [];
function launch(kind: CraftKind, i: number, v: Vessel, named: boolean) {
  const craft = buildCraft(kind, i);
  scene.add(craft.root);
  fleet.push({ v, craft, tag: named ? makeNameTag() : null, wake: kind === 'fisher' ? null : createWake() });
  return craft;
}
const taxiCrafts = traffic.taxis.map((x, i) => launch('taxi', i, x.v, true));
traffic.fishers.forEach((v, i) => launch('fisher', i, v, false));
traffic.police.forEach((v, i) => launch('police', i, v, false));
const brigadeCraft = launch('bomba', 0, traffic.brigade.v, false);
/** What a burnt boat is painted with. */
const CHARRED = PAINT.clone();
CHARRED.color.set('#4a423c');
const regattaCraft = launch('regatta', 0, traffic.regatta.v, true);
/** Strokes her crew has made, how hard they pull, and whether they were out when last seen. */
const paddling = { strokes: 0, power: 0, out: false };
traffic.cargo.forEach((v, i) => launch('cargo', i + 1, v, false));
const launchCraft = buildCraft('launch', 0);
/** The boat the player, as the river assistance, is called to. */
const wreckCraft = buildCraft('wreck', 2);
wreckCraft.root.visible = false;
scene.add(wreckCraft.root);
const launchWake = createWake();
const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#e8dcb8' }));
rope.frustumCulled = false;
const { root: ship, stream: flyFlag } = buildShip(traffic.ship.name);
/** How far her bow was down last frame, and when it last threw spray. */
const plunge = { pitch: 0, at: 0 };
const shipWake = createWake();
scene.add(launchCraft.root, rope, ship);
/** The rivals sitting at each start line, waiting for someone to race. */
const waitingRacers = COURSES.flatMap((course, k) => rivalsOf(course).slice(0, 3).map((r, i) => {
  const s = gridSlot(course, i + 1);
  const craft = buildCraft(course.craft ?? 'racer', k + i);
  scene.add(craft.root);
  const tag = makeNameTag();
  setNameTag(tag, r.name);
  return { course, craft, tag, v: { body: createBoat([s.x, 0, s.z], s.yaw, course.craft && HULLS[course.craft].shape), yaw: s.yaw } };
}));
/** Boats further off than this are lost in the haze. */
/** Flags that fly as cloth, by how good the picture is: on the lightest they keep their shape. */
const FLAGS = [0, 2, 6, 8];
const sight = () => (isLight() ? 200 : 380);

const bump: Hit = { x: 0, z: 0, impact: 0 };
/** Bumping into the others; the ship does not give way. */
function meetTraffic() {
  collideWalls(boat, [shipWall(traffic)]);
  const near = (b: Body) => Math.abs(b.pos[0] - boat.pos[0]) < 15 && Math.abs(b.pos[2] - boat.pos[2]) < 15;
  for (const v of smallBoats(traffic)) {
    if (!near(v.body) || !collideBoat(boat, v.body, bump)) continue;
    if (bump.impact > 1.2) splashAt(bump.x, bump.z, bump.impact, 0.8);
    const x = traffic.taxis.find((o) => o.v === v);
    if (x && bump.impact > 1) spread('bump', x.v.name);
  }
  for (const body of [...(race ? [] : waitingRacers.map((w) => w.v.body)), ...home.moored().map((m) => m.body)]) if (near(body)) {
    const [pos, q] = [[...body.pos] as Body['pos'], body.q];
    if (collideBoat(boat, body, bump) && bump.impact > 1.2) splashAt(bump.x, bump.z, bump.impact, 0.8);
    Object.assign(body, { pos, q, vel: [0, 0, 0], omega: [0, 0, 0] }); // anchored
  }
}

/** When the player, as the police, last checked each boat, and whom he has seen breaking the law from afar. */
const checked = new Map<Vessel, number>();
const wanted = new Set<Vessel>();
const poaching = (v: Vessel) => v === traffic.poacher.v && traffic.poacher.zone !== null;
/** What can be seen to be wrong with her: permits only from alongside. */
const offence = (v: Vessel): string => (poaching(v) ? 'fishing in closed water' : ((n) => (n ? `${n} without a vest` : ''))(faultsOf(traffic, v).bare));
interface Suspect { v: Vessel; name: string; d: number; why: string }
const suspectOf = (v: Vessel): Suspect => ({ v, name: v.name || 'Fisherman', d: Math.hypot(v.at[0] - boat.pos[0], v.at[1] - boat.pos[2]), why: wanted.has(v) || poaching(v) ? offence(v) : '' });
const patrolled = () => [...traffic.taxis.map((x) => x.v), ...traffic.fishers, ...traffic.cargo];
/** Boats due for a check, nearest first, and any caught in the act. */
const suspects = (): Suspect[] => (net ? [] : patrolled().filter((v) => wanted.has(v) || poaching(v) || t - (checked.get(v) ?? -Infinity) > 120).map(suspectOf).sort((a, b) => a.d - b.d));
/** Where the police are to go, first things first: whoever was seen at it, a report from closed water, then anybody. */
function rounds(): { name: string; why: string; x: number; z: number }[] {
  return suspects().sort((a, b) => Number(!!b.why) - Number(!!a.why) || a.d - b.d)
    .map(({ v, name, why }) => ({ name, why: poaching(v) && !wanted.has(v) ? `reported fishing by ${CLOSED[traffic.poacher.zone!].name}` : why, x: v.at[0], z: v.at[1] }));
}
function checkBoat({ v, name }: Suspect): void {
  checked.set(v, t);
  wanted.delete(v);
  const { bare, permits } = faultsOf(traffic, v);
  const goods = traffic.cargo.includes(v);
  const found = [
    ...(poaching(v) ? [{ what: 'fishing in closed water', sen: PAY.poach }] : []),
    ...(bare ? [{ what: `${bare} without a life vest`, sen: bare * PAY.vest }] : []),
    ...(permits ? [{ what: goods ? 'no cargo licence' : 'tourists, but no licence or insurance', sen: PAY.permit }] : []),
  ];
  if (poaching(v)) sendOff(traffic, t);
  for (const c of traffic.taxis.find((x) => x.v === v)?.crew ?? []) c.vest = true;
  if (goods) v.permits = Math.random() < 0.6; // as he sails next time
  finish('police', found.reduce((n, f) => n + f.sen, 0) || PAY.check, found.length ? `📝 ${name}: ${found.map((f) => f.what).join(', ')}. Fined!` : `👍 ${name}: vests and permits in order`);
}
// Binoculars: a steady view from above the roof, far closer. Whoever is held in the middle for a moment is made out.
let scope: { yaw: number; pitch: number; on: Vessel | null; held: number } | null = null;
/** Nothing but water between him and there: no houses to look through. */
function inSight([x, z]: readonly [number, number]): boolean {
  const [dx, dz] = [x - boat.pos[0], z - boat.pos[2]];
  const n = Math.ceil(Math.hypot(dx, dz) / 4);
  for (let i = 1; i < n; i++) if (costAt(traffic.grid, [boat.pos[0] + (dx * i) / n, boat.pos[2] + (dz * i) / n]) >= 6) return false;
  return true;
}
const scopeBox = document.getElementById('scope')!;
const scopeNote = document.getElementById('scope-note')!;
/** The round glass of the binoculars, the ring the hoses are aimed by, or neither. */
function sights3d(what: 'glass' | 'gun' | null): void {
  scopeBox.hidden = !what;
  scopeBox.classList.toggle('gun', what === 'gun');
  document.body.classList.toggle('scoping', what === 'glass');
  document.body.classList.toggle('hosing', what === 'gun');
  if (what === 'glass') letGo(); // by touch the levers are put away meanwhile
  scopeNote.textContent = '';
}
function toggleScope(on = !scope): void {
  if (on === !!scope) return;
  if (on && (bird || ashore || net)) return say(net ? 'Nothing to look for online' : 'Not from here');
  setEyes(false);
  scope = on ? { yaw: camHeading + orbit.yaw, pitch: 0.03, on: null, held: 0 } : null;
  Object.assign(orbit, { yaw: 0, pitch: on ? 0 : orbitControl.home.pitch });
  camera.fov = on ? 12 : CHASE_FOV;
  camera.updateProjectionMatrix();
  sights3d(on ? 'glass' : null);
  if (!on) return;
  // Start on whoever is worth a look.
  const about = suspects().filter((s) => s.d < sight() && s.d > 15 && inSight(s.v.at));
  const near = about.find((s) => traffic.taxis.some((x) => x.v === s.v && x.crew.length)) ?? about[0];
  if (near) scope!.yaw = Math.atan2(near.v.at[0] - boat.pos[0], near.v.at[1] - boat.pos[2]) + 0.1;
}
document.getElementById('scope-quit')!.addEventListener('click', () => { toggleScope(false); setHosing(false); canvas.focus(); });
/** What is made out of her through the glass. */
function describe(v: Vessel): string {
  const crew = traffic.taxis.find((x) => x.v === v)?.crew.filter((c) => c.phase === 'aboard') ?? [];
  const why = offence(v);
  if (why) return `🚨 ${why}! Go alongside`;
  if (traffic.fishers.includes(v)) return '🎣 fishing where he may';
  if (traffic.cargo.includes(v)) return '📦 goods: check the licence alongside';
  return crew.length ? `🦺 ${crew.length} aboard, all in vests${crew.some((c) => c.tourist) ? '. Tourists: check the licence' : ''}` : 'nobody aboard';
}
function lookThrough(q: NonNullable<typeof scope>): void {
  // The drag the orbit has taken since last frame, far finer at this power.
  q.yaw += orbit.yaw * camera.fov * 0.014;
  q.pitch = Math.max(-0.25, Math.min(0.35, q.pitch + orbit.pitch * camera.fov * 0.014));
  orbit.yaw = orbit.pitch = 0;
  camera.position.set(boat.pos[0], 3.4 + (boat.pos[1] - 0.2) * 0.25, boat.pos[2]);
  camera.rotation.set(-q.pitch, q.yaw + Math.PI, 0, 'YXZ');
  let best: { s: Suspect; off: number } | null = null;
  for (const v of patrolled()) {
    const s = suspectOf(v);
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(v.at[0] - boat.pos[0], v.at[1] - boat.pos[2]) - q.yaw), Math.cos(Math.atan2(v.at[0] - boat.pos[0], v.at[1] - boat.pos[2]) - q.yaw)));
    if (s.d < sight() && off < Math.max(0.025, 3 / s.d) && (!best || off < best.off) && inSight(v.at)) best = { s, off };
  }
  const v = best?.s.v ?? null;
  q.held = v && v === q.on ? q.held + frameTime : 0;
  q.on = v;
  // Closer in on whoever he has found, the further off the more.
  const fov = best ? Math.max(3.2, Math.min(12, 480 / best.s.d)) : 12;
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-frameTime * 4));
  camera.updateProjectionMatrix();
  const text = !best ? 'Drag to look about for boats' : `${best.s.name} · ${Math.round(best.s.d / 5) * 5} m · ${q.held < 1 ? 'keep them in the middle…' : describe(best.s.v)}`;
  if (scopeNote.textContent !== text) scopeNote.textContent = text;
  if (!v || q.held < 1 || wanted.has(v) || !offence(v)) return;
  wanted.add(v);
  noise('bite');
}
const [ray, muzzleAt] = [new THREE.Vector3(), new THREE.Vector3()];
/** Over the roof gun: the water goes to whatever is in the ring, a fire, a wall of fire, or the river. */
function aimHose(heading: number): void {
  const yaw = heading + orbit.yaw;
  orbit.pitch = Math.max(-0.7, Math.min(0.5, orbit.pitch));
  muzzleAt.set(0, 3.5, -2.6).applyQuaternion(boatGroup.quaternion).add(boatGroup.position);
  camera.position.copy(muzzleAt);
  camera.rotation.set(-orbit.pitch, yaw + Math.PI, 0, 'YXZ');
  camera.getWorldDirection(ray);
  const fires = [...(callout?.fire ? [{ f: callout.fire, x: callout.x, z: callout.z, r: 5, top: callout.top + 1.5 }] : []), ...traffic.fires.map((f) => ({ f, x: f.body.pos[0], z: f.body.pos[2], r: 3, top: 4 }))];
  jet.on = null;
  let d = 3;
  for (; d < HOSE.reach + 2.6; d += 0.4) {
    const [x, y, z] = [muzzleAt.x + ray.x * d, muzzleAt.y + ray.y * d, muzzleAt.z + ray.z * d];
    const hit = fires.find((q) => y < q.top && Math.hypot(x - q.x, z - q.z) < q.r);
    if (hit) jet.on = hit.f;
    if (hit || y < 0.1) break;
  }
  jet.at = [muzzleAt.x + ray.x * d, Math.max(0.1, muzzleAt.y + ray.y * d), muzzleAt.z + ray.z * d];
  scopeBox.classList.toggle('hit', !!jet.on);
  const text = jet.on ? `💦 ${Math.max(0, Math.round(jet.on.heat * 100))}% left to put out` : fires.some((q) => Math.hypot(q.x - boat.pos[0], q.z - boat.pos[2]) < HOSE.reach) ? 'Drag the ring onto the flames' : 'Nothing burning in reach';
  if (scopeNote.textContent !== text) scopeNote.textContent = text;
}

// --- River assistance ---------------------------------------------------------------
const TROUBLE: Record<Trouble, string> = { flipped: 'boat upside down', holed: 'damaged boat', dry: 'out of fuel' };
let mishap = Math.floor(Math.random() * 3);
/** Boats in trouble, one after another, while the player is on duty for them. */
function stepRescuer(): void {
  if (!rescuer) {
    traffic.casualty = null;
    return;
  }
  const c = traffic.casualty;
  if (!c || c.done !== null) {
    if (t < alarm) return void stepCasualty(traffic, boat, STEP);
    alarm = t + 6;
    const trouble = (['flipped', 'dry', 'holed'] as const)[mishap++ % 3];
    if (!strand(traffic, [boat.pos[0], boat.pos[2]], trouble)) return;
    const { v } = traffic.casualty!;
    noise('bite');
    return say(`🚨 ${v.name} near ${whereabouts(...v.at)}: ${TROUBLE[trouble]}!`, 7);
  }
  const { v, to, from } = c;
  const how = stepCasualty(traffic, boat, STEP);
  if (how === 'upright') finish('rescue', PAY.upright, `🔄 Upright again! ${v.name}: "Tarima kasih, bang!"`);
  if (how === 'delivered' && to) finish('rescue', Math.round((PAY.tow + PAY.perMetre * Math.hypot(from[0] - v.at[0], from[1] - v.at[1])) / 10) * 10, `🪢 ${v.name} is safe at ${to.name}.`);
}
/** The rope: made fast to whoever is close enough, or let go. */
function workRope(): void {
  const c = traffic.casualty;
  if (c?.line != null) {
    c.line = null;
    return say('Rope let go');
  }
  if (!c || c.done !== null) return say('Nobody to tow just now');
  if (Math.hypot(c.v.at[0] - boat.pos[0], c.v.at[1] - boat.pos[2]) > HELP.reach) return say('Come closer first');
  helpHer(traffic, boat);
  say(c.trouble === 'flipped' ? '🔄 Over she comes…' : '🪢 Made fast. Tow her gently', 4);
}
/** What there is to do for whoever is on duty, here. */
function dutyPanel(): Panel | null {
  if (net) return null;
  if (fireman && callout?.kind === 'snake' && Math.hypot(callout.at[0] - boat.pos[0], callout.at[1] - boat.pos[2]) < BESIDE.within) {
    return { title: '🐍 Snake in the house', low: true, buttons: [{ label: '🐍 Go in after the snake', off: horizontalSpeed(boat) > BESIDE.speed, act: goIn }] };
  }
  const c = rescuer ? traffic.casualty : null;
  if (c && c.done === null && c.line === null && !c.righting && Math.hypot(c.v.at[0] - boat.pos[0], c.v.at[1] - boat.pos[2]) < HELP.reach) {
    return { title: `🛟 ${c.v.name}`, low: true, buttons: [{ label: c.trouble === 'flipped' ? '🔄 Turn the boat upright' : '🪢 Make the tow rope fast', act: workRope }] };
  }
  return null;
}
/** Places a call has come from, for the map and the beacons. */
const errands = (): { x: number; z: number; icon: string }[] => [
  ...(fireman && callout ? [{ x: callout.at[0], z: callout.at[1], icon: { house: '🔥', kitten: '🐱', snake: '🐍' }[callout.kind] }] : []),
  ...(traffic.casualty && traffic.casualty.done === null && traffic.casualty.line === null ? [{ x: traffic.casualty.v.at[0], z: traffic.casualty.v.at[1], icon: '🛟' }] : []),
  ...(police && !net && traffic.poacher.zone !== null ? [{ x: traffic.poacher.v.at[0], z: traffic.poacher.v.at[1], icon: '🎣' }] : []),
];

// --- Training and permits (shared/careers.ts) -------------------------------------------
const isDuty = (k: Service['kind']): k is Duty => k in CAREERS;
const onDutyAs = (): Duty | null => (police ? 'police' : fireman ? 'fire' : rescuer ? 'rescue' : null);
const licensed = () => holds(rig.papers, 'tourist', Date.now()) && holds(rig.papers, 'insurance', Date.now());
const hourOf = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** Why he cannot change over now, in the game's own words, or ''. */
const jobBlocked = (role: Role) => (roleBlocked(role) ? (race ? 'Finish the race first' : hold.length ? 'Deliver your goods first' : orders.some((o) => o.taken !== null) ? 'Deliver the food first' : game.aboard.length || crossing() ? 'Drop your passengers off first' : 'Not just now') : '');
function changeJob(role: 'taxi' | Duty): void {
  if (jobBlocked(role)) return;
  openPhone(null);
  become(role);
}
function train(kind: Duty): void {
  if (rig.papers.certified.includes(kind) || !pay(CAREERS[kind].price)) return;
  rig.papers.certified.push(kind);
  saveCareer();
  noise('win');
  say(`🎓 Trained and certified: you are a ${CAREERS[kind].what} now!`, 6);
}
/** At a station: training, and on and off duty. */
function stationPanel(kind: Duty, name: string): Panel {
  const { icon, price, tasks, what } = CAREERS[kind];
  const mine = rig.papers.certified.includes(kind);
  const why = mine ? jobBlocked(kind) : '';
  return {
    title: `${icon} ${name}`,
    note: mine ? why || `${tasks}. Tasks done: ${rig.papers.done[kind]}` : `${tasks}. You have ${bnd(game.score)}`,
    buttons: [
      !mine ? { label: `🎓 Train as a ${what}`, price: bnd(price), off: game.score < price, act: () => train(kind) }
        : onDutyAs() === kind ? { label: '🛶 Off duty, back to my taxi', act: () => changeJob('taxi') } : { label: `${icon} Go on duty`, off: !!why, act: () => changeJob(kind) },
    ],
  };
}

// --- Visitors who ring to be fetched (BOOKING) --------------------------------------------
interface Ring { from: number; tour: number; party: number; at: number; /** Heard until then, and on the phone to be answered a while longer. */ rings: number; until: number; who: string; beep: number; chat: Thread }
let ring: Ring | null = null;
let booking: { id: number; from: number; at: number; chat: Thread } | null = null;
const soon = ([least, most]: readonly [number, number]) => least + Math.random() * (most - least);
let nextRing = Date.now() + soon(BOOKING.first);
function stepBookings(): void {
  const now = Date.now();
  if (booking && !game.waiting.some((c) => c.id === booking!.id)) { // aboard, or tired of waiting
    write(booking.chat, game.aboard.some((c) => c.id === booking!.id) || game.moving.some((c) => c.id === booking!.id) ? ABOARD : MISSED);
    booking = null;
    nextRing = now + soon(BOOKING.every);
  }
  const free = !net && !race && !serving() && !bird && !flight && !firstTrip && !helped() && !capsized && licensed();
  if (ring) {
    if (now > ring.beep && now < ring.rings && phonePage !== 'chat') {
      noise('ring');
      ring.beep = now + 7000;
    }
    if (free && now < ring.until) return;
    write(ring.chat, MISSED);
    if (now >= ring.until) say(`💬 ${ring.who} found another boat`, 5);
    ring = null;
    nextRing = now + soon(BOOKING.every);
    return summon();
  }
  if (now < nextRing || booking) return;
  if (!free || phonePage || shoot || fishing.on || crossing()) return void (nextRing = now + 15e3);
  const city = docks.flatMap((d, i) => (d.land && layouts[i].buildings.length ? [i] : []));
  const tours = toursNow({ night: game.night, croc: true });
  const at = Math.ceil((now + soon(BOOKING.notice) * 60e3) / 60e3) * 60e3;
  const who = VISITORS[Math.floor(Math.random() * VISITORS.length)];
  const chat: Thread = { who, icon: '🧳', lines: [], said: [] };
  ring = { from: city[Math.floor(Math.random() * city.length)], tour: tours[Math.floor(Math.random() * tours.length)], at, party: game.seats >= PARTY.from && Math.random() < 0.75 ? partyFor(game.seats) : 1, rings: now + BOOKING.rings, until: now + BOOKING.keeps, who, beep: 0, chat };
  // The last few are kept, above mama.
  threads.unshift(chat);
  threads.splice(4, threads.length - 5);
  write(chat, offerText(offerOf(ring), Math.random()));
  summon('contacts', BOOKING.rings / 1000);
}
const VISITORS = ['Emily', 'Mr Tanaka', 'Priya', 'Herr Weber', 'Mei Ling', 'The Garcias', 'Aisha', 'Lars'];
const offerOf = ({ tour, from, at, party }: Pick<Ring, 'tour' | 'from' | 'at' | 'party'>): Offer => ({ tour: TOURS[tour].name, dock: docks[from].name, at: hourOf(at), party });
/** The player answers a visitor by a tap; they write back. */
function answerVisitor(chat: Thread, r: Reply): void {
  const [asking, agreed] = [ring?.chat === chat ? ring : null, booking?.chat === chat ? booking : null];
  if (!asking && !agreed) return;
  chat.said.push(r);
  write(chat, REPLIES[r], true);
  if (asking) {
    asking.until = Math.max(asking.until, Date.now() + 60e3);
    if (r === 'later') asking.at += 5 * 60e3;
    const reply = answerTo(r, offerOf(asking), BOOKING.pay, Math.random());
    if (r === 'yes') {
      const { from, tour, at, party } = asking;
      const c = bookTour(game, from, tour, (at - Date.now() + BOOKING.waits) / 1000, docks, layouts, t, party);
      if (c) booking = { id: c.id, from, at, chat };
    }
    if (r === 'yes' || r === 'no') {
      ring = null;
      if (!booking) nextRing = Date.now() + soon(BOOKING.every);
    }
    setTimeout(() => write(chat, reply), 900);
  } else if (agreed) {
    const c = game.waiting.find((w) => w.id === agreed.id);
    if (c && r === 'delay') c.waitSince += 120;
    setTimeout(() => write(chat, answerTo(r, { tour: '', dock: '', at: '', party: 1 }, BOOKING.pay, Math.random())), 900);
  }
  summon();
}
/** A request to be answered, on a page of the phone. */
const request = (title: string, about: string, yes: string, accept: () => void, refuse: () => void) => {
  const answer = (act: () => void) => () => {
    act();
    summon();
  };
  return el('div', { className: 'race-card request' }, el('b', {}, title), el('span', {}, about), el('div', { className: 'pair' },
    el('button', { type: 'button', onclick: answer(accept) }, `✅ ${yes}`), el('button', { type: 'button', className: 'ghost', onclick: answer(refuse) }, '❌ No')));
};
/** The page the phone shakes for, and until when (`t`): picked up meanwhile, it opens there. */
let shaking: { page: 'contacts' | 'food'; until: number } | null = null;
/** Something new to answer on `page`, or, without one, something answered or gone: the badges, and the page if he is on it. */
function summon(page?: 'contacts' | 'food', secs = 0): void {
  if (page) shaking = { page, until: t + secs };
  const n = { contacts: ring ? 1 : 0, food: offers.length };
  if (shaking && !n[shaking.page]) shaking = null;
  const badge = (at: Element | null, of: number) => (of ? at?.setAttribute('data-count', String(of)) : at?.removeAttribute('data-count'));
  badge(phoneBtn, n.contacts + n.food);
  phoneBtn.setAttribute('aria-label', n.contacts + n.food ? `Phone, ${n.contacts + n.food} to answer` : 'Phone');
  for (const app of ['contacts', 'food'] as const) badge(phone.querySelector(`[data-app='${app}'] i`), n[app]);
  if (phonePage === 'contacts') paintContacts();
  if (phonePage === 'chat') paintChat();
  if (phonePage === 'food') paintFood();
}
const shakePhone = () => {
  if (shaking && (t > shaking.until || phonePage)) shaking = null;
  phoneBtn.classList.toggle('shaking', !!shaking);
};
const pickUp = () => {
  if (!phonePage && shaking?.page === 'contacts' && ring) return openChat(ring.chat);
  openPhone(phonePage ? null : shaking?.page ?? 'home');
};

// --- Goods to carry (shared/goods.ts) ---------------------------------------------------
/** What waits at these stairs to be loaded. */
function goodsButtons(): Panel['buttons'] {
  if (net || serving() || race || game.docked === null) return [];
  return quayside.filter((l) => l.from === game.docked).map((l) => {
    const { name, seats, trade } = GOODS[l.good];
    const room = spaceLeft() >= seats;
    const papers = !trade || holds(rig.papers, 'cargo', Date.now());
    return { label: `${name} to ${docks[l.to].name}`, price: `${bnd(haulage(l))} · ${room ? '' : 'needs '}${seats} space${seats > 1 ? 's' : ''}${papers ? '' : ' · ⚠️ licence'}`, off: !room, act: () => load1(l) };
  });
}
function load1(l: Load): void {
  quayside.splice(quayside.indexOf(l), 1);
  hold.push(Object.assign(l, { left: GOODS[l.good].seats }));
  stow();
  restockGoods(quayside, docks);
  say(`${GOODS[l.good].name} to ${docks[l.to].name}: hold her at the stairs while they load${GOODS[l.good].trade && !holds(rig.papers, 'cargo', Date.now()) ? ', and mind the police: no cargo licence' : ''}`, 5);
}
function stepGoods(dt: number): void {
  const working = [...porters];
  const { loaded, landed: here } = stepPorters(porters, hold, game.docked, crossing(), dt);
  for (const q of working) if (q.way === 'out' && q.load !== MEAL && !porters.includes(q)) landed.push({ dock: q.dock, look: q.look });
  drawPorters();
  if (landed.length && Math.hypot(boat.pos[0] - docks[landed[0].dock].pos[0], boat.pos[2] - docks[landed[0].dock].pos[2]) > 60) landed.length = 0;
  if (working.length) stow();
  if (!hold.length) return;
  if (capsized > CAPSIZED_FOR) {
    hold.length = porters.length = 0;
    stow();
    return say('📦 The goods have gone to the bottom', 5);
  }
  for (const l of loaded) {
    noise('plop');
    say(`${GOODS[l.good].name} aboard. To ${docks[l.to].name}`, 5);
  }
  // Gone before it was all aboard: they want it back.
  for (const l of hold.filter((o) => o.left && Math.hypot(boat.pos[0] - docks[o.from].pos[0], boat.pos[2] - docks[o.from].pos[2]) > 20)) {
    hold.splice(hold.indexOf(l), 1);
    for (const q of porters.filter((o) => o.load === l.id)) porters.splice(porters.indexOf(q), 1);
    delete l.left;
    quayside.push(l);
    stow();
    say(`📦 You left before it was all aboard. It is back at ${docks[l.from].name}`, 5);
  }
  if (!here.length) return;
  for (const l of here) hold.splice(hold.indexOf(l), 1);
  const sen = here.reduce((n, l) => n + haulage(l), 0);
  game.score += sen;
  myFares += sen;
  stow();
  saveCareer();
  noise('win');
  say(`${here.map((l) => GOODS[l.good].name).join(', ')} delivered! +${bnd(sen)}`, 5);
}

// --- laparku, the food delivery (shared/food.ts) ----------------------------------------
const FEED = 'laparku';
const kitchen = (i: number) => `the kitchen at ${docks[i].name}`;
const starsOf = (n: number) => (n ? `⭐ ${n.toFixed(1)}` : '⭐ new');
let nextOrder = soon(CARRY.first);
function stepFood(): void {
  const { food } = rig.papers;
  if (!orders.length && !offers.length && !food.on) return;
  if (capsized > CAPSIZED_FOR && orders.some((o) => o.taken !== null)) {
    for (const o of orders.filter((q) => q.taken !== null)) orders.splice(orders.indexOf(o), 1);
    stow();
    say('🍱 The food has gone to the fish', 5);
  }
  const at = game.docked;
  if (at !== null && !serving()) {
    const fetched = orders.filter((o) => o.taken === null && o.from === at);
    for (const o of fetched) o.taken = t;
    const carry = (way: Porter['way']) => {
      const who = [0, 1, 2, 3].find((w) => !porters.some((q) => q.who === w));
      if (who !== undefined && !fixed(rig.boat)) porters.push({ who, load: MEAL, look: 'meal', way, dock: at, p: 0, piece: 0 });
    };
    if (fetched.length) {
      carry('in');
      noise('plop');
      say(`🍱 ${fetched.map((o) => `${o.n} × ${DISHES[o.dish].name}`).join(', ')} aboard. Quick, but gently!`, 5);
    }
    for (const o of orders.filter((q) => q.taken !== null && q.to === at)) {
      orders.splice(orders.indexOf(o), 1);
      carry('out');
      const { sen, stars } = handOver(o, t, food);
      game.score += sen;
      myFares += sen;
      saveCareer();
      noise('win');
      say(`${o.who}: "${stars > 4 ? 'Panas lagi! Terima kasih!' : stars > 2 ? 'Terima kasih!' : heatOf(o, t) < 0.4 ? 'Sejuk sudah nasi ku!' : 'Apa ni, tumpah!'}" ${'⭐'.repeat(stars)} +${bnd(sen)}`, 6);
    }
    stow();
  }
  const left = offers.filter((q) => food.on && !net && t < q.until);
  if (left.length < offers.length) {
    offers.splice(0, offers.length, ...left);
    summon();
  }
  if (t < nextOrder) return;
  const free = food.on && !net && !race && !serving() && !bird && !flight && !ashore && !firstTrip && !helped() && !capsized && !fixed(rig.boat);
  if (!free || phonePage || ring || shoot || fishing.on || crossing() || orders.length + offers.length >= CARRY.most) return void (nextOrder = t + 5);
  offers.push({ o: newOrder(docks, boat.pos[0], boat.pos[2], food, rig.style.props.includes('hotbox')), until: t + CARRY.keeps });
  nextOrder = t + soon(CARRY.every);
  noise('ring');
  summon('food', CARRY.rings);
}
function offerCard(q: (typeof offers)[number]): Node {
  const { o } = q;
  const gone = () => {
    offers.splice(offers.indexOf(q), 1);
    nextOrder = t + soon(CARRY.every);
  };
  return request(`${o.n} × ${DISHES[o.dish].name}`, `For ${o.who}. ${docks[o.from].name} to ${docks[o.to].name}`, `${bnd(o.sen)} + tip`, () => {
    gone();
    orders.push(o);
    say(`🍱 Fetch it from ${kitchen(o.from)}`, 5);
  }, gone);
}
/** The app: open for orders or not, how he is doing, and what he has to bring. */
function paintFood(): void {
  const { food } = rig.papers;
  const why = net ? 'Orders come in only when you play alone.' : serving() ? 'You are on duty: change back to your taxi under Work.' : fixed(rig.boat) ? 'There is nowhere to put food on this boat.' : '';
  const card = (title: string, about: string, ...more: Node[]) => el('div', { className: 'race-card' }, el('b', {}, title), el('span', {}, about), ...more);
  const go = el('button', { type: 'button', className: food.on ? 'ghost' : '', onclick: () => {
    food.on = !food.on;
    nextOrder = t + soon(CARRY.first);
    saveCareer();
    paintFood();
  } }, food.on ? 'Stop taking orders' : 'Start taking orders');
  document.getElementById('food')!.replaceChildren(
    el('div', { className: 'food-card' }, el('b', {}, FEED), el('span', {}, food.on ? '🟢 Open for orders' : '⚪ Closed'), el('strong', {}, starsOf(food.stars)), el('small', {}, `${food.done} brought${food.stars >= TOP.stars && food.done ? ` · top rider: ${Math.round((TOP.pay - 1) * 100)}% more` : ''}`)),
    ...(why ? [el('p', { className: 'hint' }, why)] : []),
    go,
    ...(offers.length ? [el('h3', {}, 'New orders'), ...offers.map(offerCard)] : []),
    ...(orders.length ? [el('h3', {}, 'Your orders')] : []),
    ...orders.map((o) => {
      const to = o.taken === null ? o.from : o.to;
      return card(`${o.n} × ${DISHES[o.dish].name}`, `${o.taken === null ? `Fetch at ${docks[o.from].name}, then to` : `${Math.round(heatOf(o, t) * 100)}% hot, to`} ${o.who}, ${docks[o.to].name} · ${bnd(o.sen)} + tip`, el('button', { type: 'button', onclick: () => guideTo(docks[to].name, berthPoint(docks[to])[0], berthPoint(docks[to])[2]) }, 'Guide me'));
    }),
    el('p', { className: 'hint' }, `Your phone shakes for a new order, and keeps it here a few minutes. Up to ${CARRY.most} at once. Touch the stairs of the kitchen, then of the customer: food goes on and off by itself and takes no seats, so passengers can come too. The tip is for hot food in one piece: be quick, and do not bump. A hot food box from a workshop helps. From ${TOP.stars} stars you earn more.`),
    el('p', { className: 'hint' }, `${FEED} is made up for this game.`));
}

let ticket = 0;
/** When a passing patrol next thinks of looking at his papers. */
let papersAt = 60;
/** A police boat close by looks for life vests, and now and then at his permits. */
function meetPolice() {
  if (flight || t < ticket || serving() || !traffic.police.some((p) => Math.hypot(p.at[0] - boat.pos[0], p.at[1] - boat.pos[2]) < 24)) return;
  const [bare, due] = [inspect(game.aboard), t > papersAt && !firstTrip];
  const aboard = { tourists: game.aboard.some((c) => c.tourist), trade: hasTrade(hold) };
  const look = due && (aboard.tourists || aboard.trade) && Math.random() < CHECK.chance;
  if (due) papersAt = t + (look ? CHECK.every : 20);
  const missing = look ? lacking(rig.papers, aboard, Date.now()) : [];
  const fine = bare + missing.length * PERMIT_FINE;
  if (!fine) return look ? say('🚓 Polis Marin: "Licence and insurance? All in order. Jalan!"', 5) : undefined;
  ticket = t + 5;
  game.score -= fine;
  saveCareer();
  say(`🚓 Polis Marin: ${[...(bare ? [`${bare / VEST_FINE} without a life vest`] : []), ...missing.map((k) => `no ${PERMITS[k].name.toLowerCase()}`)].join(', ')}. Fined ${bnd(fine)}${missing.length ? '. Permits are under Work on the phone' : ''}`, 7);
}

function drawTraffic(dt: number) {
  const show = !net;
  setWind(sea, air.wind);
  lay(jong, JONG.x, JONG.z, JONG.yaw, JONG, sea);
  const at = (v: Pick<Vessel, 'body'>) => waterAt(v.body.pos[0], v.body.pos[2], sea, wake, 0);
  const seen = (v: Pick<Vessel, 'body'>, reach = sight()) => show && Math.hypot(v.body.pos[0] - camera.position.x, v.body.pos[2] - camera.position.z) < reach;
  for (const { v, craft, tag, wake: trail } of fleet) {
    craft.root.visible = seen(v);
    if (tag) {
      tag.visible = !scope && seen(v, 60);
      setNameTag(tag, v.name);
      tag.position.set(v.body.pos[0], v.body.pos[1] + 2.9, v.body.pos[2]);
    }
    if (craft.root.visible) {
      craft.beacon?.(v === traffic.brigade.v && traffic.brigade.phase === 'out');
      ride(craft.root, v.body);
    }
    if (trail && show) emitWake(trail, v.at[0], v.at[1], v.speed, sea);
  }
  traffic.taxis.forEach((x, i) => { taxiCrafts[i].hull!.material = x.charred ? CHARRED : PAINT; });
  drawFires(dt);
  const { regatta } = traffic;
  paddling.power += ((regatta.out ? Math.min(1, Math.abs(regatta.v.throttle) * 1.3) : 0) - paddling.power) * (1 - Math.exp(-dt * 3));
  paddling.strokes += dt * paddling.power;
  if (regattaCraft.root.visible) regattaCraft.stroke!(paddling.strokes, paddling.power);
  if (regatta.out !== paddling.out) {
    paddling.out = regatta.out;
    if (regatta.out && show && !race && !ashore) say('🛶 The regatta crew is out practising along the city front', 6);
  }
  for (const w of waitingRacers) {
    w.craft.root.visible = seen(w.v) && race?.course !== w.course;
    w.tag.visible = w.craft.root.visible && seen(w.v, 60);
    if (!w.craft.root.visible) continue;
    float(w.craft.root, w.v, at(w.v));
    w.tag.position.set(w.v.body.pos[0], w.v.body.pos[1] + 2.4, w.v.body.pos[2]);
  }
  ship.visible = show;
  if (show) {
    const { ship: s } = traffic;
    const { heave, pitch } = lay(ship, s.at[0], s.at[1], s.yaw, SHIP, sea);
    s.body.pos[1] = heave;
    flyFlag(s);
    // Her bow throws the river aside each time it comes down.
    if (pitch > plunge.pitch && pitch > 0.004 && sea - plunge.at > 1.6 && seen(s, 150)) {
      plunge.at = sea;
      const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
      for (const e of [-1, 1]) splashAt(s.at[0] + sin * 14.6 + cos * e * 0.7, s.at[1] + cos * 14.6 - sin * e * 0.7, 2, 0.7);
    }
    plunge.pitch = pitch;
    emitWake(shipWake, s.at[0] - Math.sin(s.yaw) * 14, s.at[1] - Math.cos(s.yaw) * 14, s.speed * 2, sea);
  }
  const { tow } = traffic;
  launchCraft.root.visible = show && !!tow;
  const lame = show ? traffic.casualty : null;
  wreckCraft.root.visible = !!lame && seen(lame.v);
  if (lame && wreckCraft.root.visible) {
    ride(wreckCraft.root, lame.v.body);
    wreckCraft.mask!.visible = rotate(lame.v.body.q, [0, 1, 0])[1] > 0.3;
  }
  rope.visible = show && (tow?.phase === 'towing' || tow?.phase === 'righting' || lame?.line != null);
  if (lame?.line != null && !tow) layRope(boat, lame.v.body);
  if (tow) {
    ride(launchCraft.root, tow.v.body);
    launchCraft.root.updateMatrixWorld();
    launchCraft.beacon!(true);
    emitWake(launchWake, tow.v.at[0], tow.v.at[1], tow.v.speed, sea);
    if (rope.visible) {
      layRope(tow.v.body, boat);
    }
  }
}
/** The rope from the stern of `a` to the bow of `b`. */
function layRope(a: Body, b: Body): void {
  const p = rope.geometry.attributes.position as THREE.BufferAttribute;
  ropeEnds(a, b).forEach(([x, y, z], i) => p.setXYZ(i, x + (i ? b : a).pos[0], y + [1.05, 0.8][i] + (i ? b : a).pos[1], z + (i ? b : a).pos[2]));
  p.needsUpdate = true;
}
const ride = (root: THREE.Object3D, { pos, q }: Body) => {
  root.position.set(...pos);
  root.quaternion.set(...q);
};
const trafficWakes = () => (net ? [] : [...fleet.flatMap((f) => (f.wake ? [f.wake] : [])), shipWake, ...(traffic.tow ? [launchWake] : [])]);

// Drag to orbit, wheel or pinch to zoom, double-click to reset. Shared with the
// Storybook stories via client/ocean.ts.
const LOCK_KEY = 'water-taxi:view-lock';
let viewLocked = localStorage.getItem(LOCK_KEY) === '1';
// Only at the helm: on foot, fishing and in the workshop, dragging is how one looks round.
const orbitControl = attachOrbit(canvas, { yaw: 0, pitch: 0.33, distance: 15 }, {}, () => viewLocked && !ashore && !bird && !fishing.on && !shoot && !orbitWas && !scope && !hosing);
const orbit = orbitControl.state;
/** The camera comes in closer behind a jet ski or a board. */
function frameBoat() {
  orbitControl.home.distance = HULLS[rig.boat].jet ? 9 : HULLS[rig.boat].wings ? 18 : 15;
  if (!ashore && !fishing.on) orbit.distance = orbitControl.home.distance;
}
let camHeading = 0;

// --- Multiplayer -----------------------------------------------------------
// Offline by default: the boat is simulated right here. Settings switches to online play
// when the build has a server, and Friends on the phone opens or joins a room that runs in one
// player's browser (client/peer.ts), the "server" of everything below. Then the server owns the world: this client sends only its input; every boat,
// including this player's, is drawn from the snapshots the server broadcasts,
// interpolated between the SNAPSHOT_HZ updates so motion reads smoothly. Passengers
// and score stay local (players just share the water). While the server cannot be
// reached the game carries on with the local simulation.
interface RemoteBoat {
  id: number;
  boat: Boat;
  driver: Person;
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
const looks = new Map<number, BoatLook>();
const predictor = new Predictor();

function makeRemoteBoat(id: number): RemoteBoat {
  const group = new THREE.Group();
  // As its owner has done it up; until that is known, and for rivals, a livery by number.
  const look = looks.get(id);
  const [boat, driver] = [buildBoat(look ? optionsOf(look) : { paint: LIVERIES[id % LIVERIES.length], name: '' }), makeDriver()];
  atHelm(driver, boat.options.hull);
  group.add(boat.root, driver.root);
  scene.add(group);
  const tag = makeNameTag();
  tag.position.y = 2.2; // above the driver's head
  return { id, boat, driver, group, tag, buf: [], pose: { t: 0, pos: [0, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0] }, wake: createWake() };
}

function dropRemote(id: number) {
  const remote = remoteBoats.get(id);
  if (!remote) return;
  removeBoat(remote);
  remoteBoats.delete(id);
}

function removeBoat(remote: RemoteBoat) {
  remote.group.removeFromParent();
  remote.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  remote.tag.removeFromParent();
  remote.tag.material.map?.dispose();
  remote.tag.material.dispose();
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
    remote.boat.stroke(sea * 0.9, Math.min(1, Math.hypot(p.vel[0], p.vel[2]) / 4));
    emitWake(remote.wake, p.pos[0], p.pos[2], Math.hypot(p.vel[0], p.vel[2]), sea);
  }
}

// --- Racing ------------------------------------------------------------------
// Against AI boatmen (shared/race.ts), offline: online the server owns every boat.
/** On foot, at home (`moor`) or in a village or the city (`stepOff`); null aboard. */
interface Ashore {
  /** Where: in the home's axes there, in the world's anywhere else. */
  w: Walker;
  /** Which way they face, in the same axes. */
  yaw: number;
  /** Away from home: the steps she left by, and where the boat lies at them. */
  town: (Landing & { name: string; boat: [number, number] }) | null;
  /** Metres walked, for the stride, and the height drawn, which eases over steps. */
  gone: number;
  y: number;
  /** 0 walking to 1 running, eased. */
  run: number;
}
let ashore: Ashore | null = null;
const homeOnFoot = () => (ashore && !ashore.town ? ashore : null);
/** The turn from the axes she walks in to the world's, and where she stands in it. */
const axes = (a: Ashore) => (a.town ? 0 : HOME.yaw);
const standing = (a: Ashore): [number, number] => (a.town ? [a.w.u, a.w.v] : toWorld(a.w.u, a.w.v));
/** Under her own roof, where the view is through her own eyes. */
const inHouse = () => { const a = homeOnFoot(); return !!a && indoors(a.w.u, a.w.v); };
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
let race: Race | null = null;
let rivals: RemoteBoat[] = [];
let raceNews = '';
const BEST_KEY = 'water-taxi:best';
const bestTimes: Record<string, number> = (() => {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
})();
const clockTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** Remember the time if it is the best so far. */
function keepBest({ name }: Course, time: number): boolean {
  if (time >= (bestTimes[name] ?? Infinity)) return false;
  bestTimes[name] = time;
  try { localStorage.setItem(BEST_KEY, JSON.stringify(bestTimes)); } catch { /* best-effort */ }
  return true;
}

/** The fare agreed as they board: tourists take it that a seaplane flies. */
const quoted = (c: Customer): number => quoteFor({ ...c, flown: canFly() }, docks);

/** Why a race cannot start now, or ''. */
function raceBlocked(): string {
  if (game.aboard.length || game.moving.some((c) => c.phase === 'boarding')) return 'Drop your passengers off first.';
  return hold.length ? 'Deliver your goods first.' : '';
}

function startRace(course: Course) {
  if (net || raceBlocked()) return;
  if (ashore) castOff();
  endRace();
  borrow(course.craft);
  place(gridSlot(course, 0));
  camHeading = course.start.yaw;
  Object.assign(orbit, { yaw: 0 });
  // They bring an engine to match yours.
  race = createRace(course, boat, myName || 'You', traffic.grid, Math.max(1, powerOf(rig)));
  raceNews = '';
  rivals = race.racers.slice(1).map((r, i) => {
    const b = makeRemoteBoat(i + 1);
    if (course.craft) {
      b.boat.wear({ ...lookOf(newRig()), boat: course.craft, style: { ...newStyle(), paint: { ...HULLS[course.craft].paint, ...TEAMS[i % TEAMS.length] } } });
      atHelm(b.driver, course.craft);
    }
    setNameTag(b.tag, r.name);
    b.tag.visible = true;
    return b;
  });
  offTheLine(course);
}
/** The rivals' colours where the boats are lent. */
const TEAMS = [{ strake: '#d8342a', band: '#15171b', stripe: '#ffd23f' }, { strake: '#f2c41d', band: '#1c3f94', stripe: '#ffffff' }, { strake: '#2f9e5f', band: '#0f3f2a', stripe: '#f4f5f6' }];

/** On the grid, whoever the race is against. */
function offTheLine(course: Course) {
  stopFishing();
  openPhone(null);
  crew = course.craft === 'regatta' ? newCrew() : null;
  crewBox.hidden = !crew;
  document.body.classList.toggle('paddling', !!crew);
  if (crew) say(matchMedia('(any-pointer: fine)').matches ? 'Space on every beat · Q and E change the pace · A and D steer' : 'Tap the drum on every beat. Slide right to steer', 8);
  else if (course.craft === 'jetski') say('Hit the ramps straight and land upright for a boost', 6);
}

// A race among friends (shared/room.ts): the room keeps the time and the gates, and this shows it
// as the race it would be offline, with the others' boats where they are.
let roomRace: RaceState | null = null;
function onRace(state: RaceState | null) {
  const was = roomRace;
  roomRace = state;
  if (!state || was?.course !== state.course) waved.delete('calling');
  if (!state) {
    if (race && was) {
      raceNews = `${race.course.name}: ${standings(race).map((r, i) => `${i + 1}. ${r.name} ${r.finished === null ? 'did not finish' : clockTime(r.finished)}`).join(' · ')}`;
      endRace();
    }
    return;
  }
  if (state.go === null) return;
  if (!state.racers.some(([id]) => id === myId)) return race ? endRace() : undefined;
  const course = COURSES[state.course];
  if (!race) {
    borrow(course.craft);
    place(gridSlot(course, state.racers.findIndex(([id]) => id === myId)));
    camHeading = course.start.yaw;
    orbit.yaw = 0;
    raceNews = '';
    race = { course, t: sea - state.go, racers: [] };
    offTheLine(course);
  }
  const mine = race.racers[0]?.finished ?? null;
  const racer = ([id, gate, finished]: RaceState['racers'][number]): Racer => ({ name: id === myId ? myName || 'You' : names.get(id) || 'A friend', boat: id === myId ? boat : (race!.racers.find((r) => r.id === id)?.boat ?? createBoat([course.start.x, 0, course.start.z])), gate, finished, ai: null, id });
  race.racers = [...state.racers].sort((a, b) => Number(b[0] === myId) - Number(a[0] === myId)).map(racer);
  const [me] = race.racers;
  if (mine === null && me.finished !== null) {
    say(`🏁 ${ORDINAL[standings(race).indexOf(me)]} in ${clockTime(me.finished)}${keepBest(course, me.finished) ? ', your best time!' : ''}`, 6);
  }
}
function stepRoomRace(r: Race) {
  r.t = sea - roomRace!.go!;
  for (const o of r.racers.slice(1)) {
    const seen = remoteBoats.get(o.id!)?.pose;
    if (seen) o.boat.pos = seen.pos;
  }
}

// The regatta boat goes by the drum (shared/regatta.ts).
let crew: Crew | null = null;
const crewBox = document.getElementById('crew')!;
const [drumRing, drumCall, paceName] = ['drum-ring', 'drum-call', 'pace-name'].map((id) => document.getElementById(id)!);
const crewBars = { unison: document.getElementById('crew-unison')!, breath: document.getElementById('crew-breath')! };
const CALLS = { perfect: 'Perfect!', good: 'Good', early: 'Too early', late: 'Too late', missed: 'Missed' };
function beatDrum() {
  if (!crew || !race || race.t < 0 || phonePage) return;
  noise(strike(crew) === 'perfect' ? 'nibble' : 'click');
}
function changePace(by: number) {
  if (crew) crew.pace = Math.max(0, Math.min(PACES.length - 1, crew.pace + by));
}
document.getElementById('drum')!.addEventListener('pointerdown', (e) => { e.preventDefault(); beatDrum(); });
document.getElementById('pace-down')!.addEventListener('click', () => changePace(-1));
document.getElementById('pace-up')!.addEventListener('click', () => changePace(1));
/** The drum goes from a little before the signal, to get the beat in one's ears. */
function stepDrum(r: Race) {
  if (!crew || r.t < -3 || r.racers[0].finished !== null) return;
  if (stepCrew(crew, STEP)) noise('drum');
  if (r.t < 0) Object.assign(crew, { unison: 0.5, call: null, strokes: 0, breath: 1 });
}
let called = 0;
function drawCrew() {
  if (!crew) return;
  const k = crew.phase - Math.floor(crew.phase); // 1 on the beat
  drumRing.style.transform = `scale(${1 + (1 - k) * 0.85})`;
  drumRing.style.opacity = String(0.25 + 0.75 * k);
  crewBars.unison.style.transform = `scaleX(${crew.unison})`;
  crewBars.breath.style.transform = `scaleX(${crew.breath})`;
  crewBars.breath.classList.toggle('low', crew.breath < 0.25);
  if (paceName.textContent !== PACES[crew.pace].name) paceName.textContent = PACES[crew.pace].name;
  if (called === crew.strokes) return;
  called = crew.strokes;
  drumCall.textContent = crew.call ? CALLS[crew.call] : '';
  drumCall.className = crew.call ?? '';
  if (crew.call && !calm.matches) drumCall.animate([{ opacity: 0, transform: 'translateY(0.4rem)' }, { opacity: 1, transform: 'none' }], { duration: 140 });
}

function endRace() {
  if (race && roomRace && connected && roomRace.racers.some(([id]) => id === myId)) net?.sendEnter(false);
  race = null;
  crew = null;
  crewBox.hidden = true;
  document.body.classList.remove('paddling');
  giveBack();
  for (const b of rivals) removeBoat(b);
  rivals = [];
}

/** One step of the race on the water: the rivals' boats and wakes, and who has finished. */
function stepRivals(r: Race) {
  const done = stepRace(r, STEP, sea, (i) => (x, z, time) => waterAt(x, z, time, rivals[i - 1].wake, 1), { pillars: pillarColliders, walls: [...stairWalls, shipWall(traffic)] });
  r.racers.slice(1).forEach(({ boat: b }, i) => emitWake(rivals[i].wake, b.pos[0], b.pos[2], horizontalSpeed(b), sea));
  if (!done.includes(r.racers[0])) return;
  const spot = standings(r).indexOf(r.racers[0]);
  const prize = prizesOf(r.course)[spot] ?? 0;
  const time = r.racers[0].finished!;
  const best = keepBest(r.course, time);
  game.score += prize;
  if (spot === 0) {
    earned('wins');
    spread('won');
  }
  saveCareer();
  raceNews = `${r.course.name}: ${ORDINAL[spot]} in ${clockTime(time)}${prize ? `, +${bnd(prize)}` : ''}${best ? ' · best time!' : ''}`;
  setTimeout(() => {
    if (race === r) endRace();
  }, 3500);
}

/** Hoops over the next gate and the one after, square to the way through. */
function gateHoops(r: Race): Hoop[] {
  if (r.course.lanes) return []; // a line across the river, with its own posts
  const at = r.racers[0].gate;
  return r.course.gates.slice(at, at + 2).map((g, k) => {
    const from = r.course.gates[at + k - 1] ?? r.course.start;
    return { ...g, yaw: Math.atan2(g.x - from.x, g.z - from.z), kind: k ? 'later' : 'next' };
  });
}

const raceCount = document.getElementById('race-count')!;
function drawRivals() {
  const n = race ? Math.ceil(-race.t) : 0;
  const word = !race || race.t > 1 ? '' : race.t >= 0 ? 'Go!' : n > 3 ? 'Ready' : String(n);
  if (raceCount.textContent !== word) {
    raceCount.textContent = word;
    if (word && !calm.matches) raceCount.animate([{ opacity: 0, transform: 'scale(2.4)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 1, transform: 'scale(1)' }], { duration: 600, easing: 'ease-out' });
  }
  if (race) rivals.forEach((v, i) => {
    const { boat: b, ai } = race!.racers[i + 1];
    if (ai?.crew) v.boat.stroke(ai.crew.phase, race!.t < 0 ? 0 : 0.9);
    v.pose = { t: sea, pos: b.pos, q: b.q, vel: b.vel };
    v.group.position.set(...b.pos);
    v.group.quaternion.set(...b.q);
    v.tag.position.set(b.pos[0], b.pos[1] + 2.2, b.pos[2]);
  });
}

function setConnected(next: boolean) {
  connected = next;
  if (!next && roomRace) {
    endRace();
    roomRace = null;
  }
  predictor.reset();
  if (!next) {
    // A disconnect drops all remote boats; this player's boat just carries on here.
    for (const id of [...remoteBoats.keys()]) dropRemote(id);
    names.clear();
    looks.clear();
    shown = '';
  }
}

const netHandlers: NetHandlers = {
  onWelcome: (id) => {
    myId = id;
    lastInput = ''; // the server has not heard the held throttle yet
    // Re-send a remembered name on every (re)connect.
    if (myName) net?.sendName(myName);
    shown = '';
    showLook();
    // The server owns the boat, so ask it to put ours where it is here.
    savePose();
    place(savedPose() ?? HOME_GATE);
  },
  onSnapshot,
  onNames: (list) => {
    list.forEach(([id, name]) => names.set(id, name));
    paintFriends();
  },
  onLooks: (list) => list.forEach(([id, look]) => {
    looks.set(id, look);
    const remote = remoteBoats.get(id);
    remote?.boat.wear(look);
    if (remote) atHelm(remote.driver, look.boat);
  }),
  onLeft: (id) => {
    looks.delete(id);
    names.delete(id);
    paintFriends();
    dropRemote(id);
  },
  onBusy: () => {
    setOnline(false);
    if (onlineBtn) onlineBtn.textContent = 'Multiplayer: server full, try later';
  },
  onStatus: setConnected,
  onRace,
};

// --- Saved position --------------------------------------------------------
// The boat's last pose is remembered in localStorage and restored on join, so a
// page reload drops you back where you left off.
const POSE_KEY = 'water-taxi:pose2'; // 2: the river as it is in life; a place kept from before it may be on land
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
  if (flight) return; // from up there she could come back in somebody's kitchen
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
  if (bird) land(); // wherever she is taken, he is aboard
  flight = null;
  rolling = false;
  Object.assign(boat, createBoat([p.x, 0, p.z], p.yaw));
  containBoat(boat);
  if (!connected) return;
  predictor.reset(Infinity); // what the server says until it has moved the boat is old news
  net?.sendSpawn(p, (at) => predictor.reset(at));
}
/** Level the boat in place, keeping its x/z and its heading, for when it is flipped or rolled. */
function levelBoat() {
  const { q, pos } = boat;
  place({ x: pos[0], z: pos[2], yaw: Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[0] * q[0])) });
  capsized = 0;
}
const [firstX, , firstZ] = berthPoint(docks[firstStairs]);
place(savedPose() ?? { ...FIRST_START, yaw: Math.atan2(firstX - FIRST_START.x, firstZ - FIRST_START.z) }); // a new player: by their house, facing the first fare
const saveAll = () => {
  if (!outOfDate()) savePose();
  saveCareer();
};
setInterval(saveAll, 3000);
// Phones close a page without a word: the last sure moment is when it goes out of sight.
addEventListener('pagehide', saveAll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveAll();
  else if (outOfDate() && !net) location.reload(); // back to an old tab: take up the newer game
});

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
const settingsName = document.getElementById('settings-name') as HTMLInputElement | null;
const settingsSave = document.getElementById('settings-save');

/** Set the player's name everywhere: memory, storage, the server and the tag. */
function applyName(raw: string): void {
  const value = raw.trim().slice(0, 16);
  if (!value) return;
  myName = value;
  localStorage.setItem(NAME_KEY, value);
  net?.sendName(value);
  home.setName(value);
  showKampong();
}
home.setName(myName);
showKampong();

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
document.getElementById('name-restore')!.addEventListener('click', () => {
  closePrompt();
  openPhone('keep');
});
document.getElementById('name-install')!.addEventListener('click', () => {
  openPhone('install');
});
nameInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submitPrompt();
});

// The phone: everything that is not driving lives in it, one page per app. null is put away.
type Page = 'home' | 'friends' | 'map' | 'race' | 'ranks' | 'time' | 'settings' | 'help' | 'feedback' | 'report' | 'rescue' | 'boat' | 'garage' | 'keep' | 'install' | 'inbox' | 'notice' | 'ad' | 'hull' | 'contacts' | 'chat' | 'catch' | 'waktu' | 'berangan' | 'work' | 'food' | 'village';
let phonePage: Page | null = null;
const phone = document.getElementById('phone')!;
const phoneBtn = document.getElementById('phone-btn')!;
const phoneTitle = document.getElementById('phone-title')!;
const TITLES: Record<Page, string> = { home: '', friends: 'Play with friends', map: 'Map', race: 'Boat races', ranks: 'Taxis today', time: 'Time and weather', settings: 'Settings', help: 'How to play', feedback: 'Feedback', report: 'Your message', rescue: 'River rescue', boat: 'Workshop', garage: 'My boats', keep: 'Keep my progress', install: 'Install the app', inbox: 'Inbox', notice: 'Message', ad: 'Advertisement', hull: 'My boats', contacts: 'Messages', chat: 'mama', catch: 'Fishing', waktu: 'Waktu Sembahyang', berangan: 'berangan', work: 'Work', food: 'laparku', village: 'My village' };
function openPhone(page: Page | null): void {
  if ((page === 'boat') !== (phonePage === 'boat')) visitYard(page === 'boat');
  phonePage = page;
  document.getElementById('waktu')!.replaceChildren(); // left open, the site would go on running
  phone.hidden = !page;
  if (!page) {
    canvas.focus();
    return;
  }
  if (phone.dataset.on !== page) phone.querySelector('.phone-screen')!.scrollTop = 0;
  phoneTitle.textContent = TITLES[page];
  phone.dataset.on = page;
  if (page !== 'map') phone.classList.remove('spread');
  for (const p of phone.querySelectorAll<HTMLElement>('[data-page]')) p.hidden = p.dataset.page !== page;
  if (page === 'settings' && settingsName) settingsName.value = myName;
  if (page === 'boat') paintYard();
  if (page === 'garage') paintGarage();
  if (page === 'catch') paintCatch();
  if (page === 'waktu') paintWaktu();
  if (page === 'berangan') paintBerangan();
  if (page === 'work') paintWork();
  if (page === 'contacts') paintContacts();
  if (page === 'chat') paintChat();
  if (page === 'food') paintFood();
  if (page === 'village') paintVillage();
  if (page === 'hull') paintHull();
  if (page === 'keep') {
    keepSay('');
    void paintInstall();
  }
  if (page === 'install') void paintInstall();
  if (page === 'inbox') paintInbox();
  if (page === 'race') paintRaces();
  if (page === 'friends') paintFriends();
  if (page === 'rescue') paintRescue();
  if (page === 'ranks') paintRanks();
  mapDrawn = 0;
}
/** Brunei's prayer times: our own site, at work inside the phone. */
function paintWaktu(): void {
  const url = new URL('https://wsb-next.netlify.app/');
  const title = document.createElement('button');
  title.type = 'button';
  title.textContent = `${TITLES.waktu} ↗`;
  title.setAttribute('aria-label', `${TITLES.waktu}: open in a new tab`);
  title.addEventListener('click', () => askToLeave(url));
  phoneTitle.replaceChildren(title);
  const host = document.getElementById('waktu')!;
  if (!navigator.onLine) {
    host.textContent = 'No internet. Prayer times need a connection.';
    return;
  }
  const site = document.createElement('iframe');
  site.title = TITLES.waktu;
  site.setAttribute('sandbox', 'allow-scripts allow-same-origin'); // it cannot take the game's tab elsewhere
  site.src = url.href;
  host.append(site);
}
phoneBtn.addEventListener('click', pickUp);
document.getElementById('phone-close')?.addEventListener('click', () => openPhone(null));
document.getElementById('phone-back')?.addEventListener('click', () => openPhone(phonePage === 'report' ? 'feedback' : phonePage === 'notice' ? 'inbox' : phonePage === 'hull' ? 'garage' : phonePage === 'chat' ? 'contacts' : phonePage === 'boat' || phonePage === 'ad' ? null : 'home'));
document.getElementById('phone-home')?.addEventListener('click', () => openPhone(phonePage === 'home' ? null : 'home'));
for (const b of phone.querySelectorAll<HTMLElement>('[data-app]')) b.addEventListener('click', () => openPhone(b.dataset.app as Page));
for (const b of phone.querySelectorAll<HTMLElement>('[data-to]')) b.addEventListener('click', () => openPhone(b.dataset.to as Page));

// Billboards: a tap on one, as against a drag to look round, opens it on the phone.
setUpLeaving();
const adBody = document.getElementById('ad-body')!;
const adDots = document.getElementById('ad-dots')!;
let ads: Ad[] = [];
/** The adverts side by side, the one tapped first: the browser's own sideways scrolling is the swipe. */
function openAds(list: Ad[]): void {
  ads = list;
  adBody.replaceChildren(...ads.map(({ html, gift }) => {
    const page = document.createElement('div');
    showHtml(page, html);
    if (gift) addButton(page, gift.line, () => accept(gift.boat));
    return page;
  }));
  adDots.replaceChildren(...ads.map(() => document.createElement('i')));
  openPhone('ad');
  adBody.scrollLeft = 0;
  showAd();
}
const adAt = () => Math.round((adBody.scrollLeft * ads.length) / (adBody.scrollWidth || 1));
function showAd(): void {
  if (phonePage !== 'ad') return;
  const n = adAt();
  phoneTitle.textContent = ads[n]?.title ?? TITLES.ad;
  [...adDots.children].forEach((dot, i) => dot.classList.toggle('on', i === n));
}
adBody.addEventListener('scroll', showAd, { passive: true });
/** The buttons go round, for a mouse and for whoever is at the last one. */
const turnAd = (by: number) => adBody.scrollTo({ left: ((adAt() + by + ads.length) % ads.length) * (adBody.scrollWidth / ads.length), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
document.getElementById('ad-back')!.addEventListener('click', () => turnAd(-1));
document.getElementById('ad-next')!.addEventListener('click', () => turnAd(1));
/** A boat given to the player: hers for good, and under her at once where she can change over. */
function accept(k: HullKey): void {
  const label = HULLS[k].name.toLowerCase();
  if (!rig.owned.includes(k)) rig.owned.push(k);
  openPhone(null);
  const busy = net || race || roomRace || serving() || ashore || bird || flight || rolling || shoot || fishing.on || capsized || helped() || myFire() || game.moving.length || game.overboard.length || boatBlocked(k);
  if (rig.boat === k) say(`🎁 You are on it already: enjoy your ${label}!`, 4);
  else if (busy) {
    home.berth(rig);
    say(`🎁 The ${label} is yours! It waits at your jetty: change over there or at a workshop`, 7);
  } else {
    takeOut(rig, k);
    dressUp();
    showLook();
    frameBoat();
    place({ x: boat.pos[0], z: boat.pos[2], yaw: camHeading });
    splashAt(boat.pos[0], boat.pos[2], 6);
    say(`🎁 The ${label} is yours! Your other boat waits at your jetty: change back there or at a workshop`, 7);
  }
  saveCareer();
}
const pointing = new THREE.Raycaster();
let pressed: { id: number; x: number; y: number; at: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { pressed = pressed ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }; }); // two fingers are a pinch
canvas.addEventListener('pointercancel', () => { pressed = null; });
canvas.addEventListener('pointerup', (e) => {
  const p = pressed;
  pressed = null;
  if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10 || e.timeStamp - p.at > 500) return;
  pointing.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  if (!PORTAL && homeOnFoot() && home.onTv(pointing)) return openGames();
  const up = billboards.hit(pointing);
  if (up) openAds(up);
});

// The inbox (client/news.ts), and the banner that drops in for the newest message not read yet.
let notices: Notice[] = [];
const banner = document.getElementById('banner')!;
const markUnread = () => document.body.classList.toggle('unread', notices.some((n) => !isRead(n)));
function paintInbox(): void {
  document.getElementById('inbox-list')!.replaceChildren(...notices.map((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ghost mail${isRead(n) ? '' : ' new'}`;
    const [icon, title, date] = [document.createElement('i'), document.createElement('b'), document.createElement('span')];
    icon.textContent = n.icon;
    title.textContent = n.title;
    date.textContent = `${isRead(n) ? '' : 'New · '}${new Date(`${n.date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    b.append(icon, title, date);
    b.addEventListener('click', () => openNotice(n));
    return b;
  }));
}
function openNotice(n: Notice): void {
  banner.hidden = true;
  markRead(n.id);
  markUnread();
  showHtml(document.getElementById('notice-body')!, `<h2></h2>${n.html}`);
  document.getElementById('notice-body')!.shadowRoot!.querySelector('h2')!.textContent = n.title;
  const go = document.getElementById('notice-go')!;
  go.hidden = !n.go;
  go.textContent = n.go?.label ?? '';
  go.onclick = () => openPhone(n.go!.page);
  openPhone('notice');
  phone.querySelector('.phone-screen')!.scrollTop = 0;
}
async function setUpInbox(): Promise<void> {
  notices = (await loadNotices().catch(() => [])).filter((n) => !PORTAL && !(installed && n.id === INSTALL_ID));
  markUnread();
  const fresh = notices.find((n) => !isRead(n));
  if (!fresh) return;
  banner.querySelector('i')!.textContent = fresh.icon;
  document.getElementById('banner-text')!.textContent = fresh.title;
  banner.onclick = () => openNotice(fresh);
  const drop = () => {
    if (promptOpen || phonePage || firstTrip) return void setTimeout(drop, 1500); // not over the welcome, the phone or the first lesson
    banner.hidden = false;
    setTimeout(() => { banner.hidden = true; }, 9000);
  };
  setTimeout(drop, 2500);
}

// Messages: mama, who gives money when asked (client/mama.ts), and visitors with an offer (shared/visitors.ts),
// who are answered by tapping a reply.
// ponytail: the chats are forgotten with the page; upgrade path is keeping them beside the read messages.
interface Thread { who: string; icon: string; lines: { text: string; mine: boolean }[]; said: Reply[] }
const MAMA: Thread = { who: 'mama', icon: '👩', lines: [], said: [] };
const threads: Thread[] = [MAMA];
let chatting = MAMA;
const chatLog = document.getElementById('chat-log')!;
const chatForm = document.getElementById('chat-form')!;
const chatText = document.getElementById('chat-text') as HTMLInputElement;
function write(chat: Thread, text: string, mine = false): void {
  chat.lines.push({ text, mine });
  if (phonePage === 'chat') paintChat();
  if (phonePage === 'contacts') paintContacts();
}
const bubble = (text: string, mine: boolean) => write(MAMA, text, mine);
function openChat(chat: Thread): void {
  chatting = chat;
  openPhone('chat');
}
function paintContacts(): void {
  document.getElementById('contact-list')!.replaceChildren(...threads.map((c) => el('button', { type: 'button', className: `ghost mail${ring?.chat === c ? ' new' : ''}`, onclick: () => openChat(c) },
    el('i', {}, c.icon), el('b', {}, c.who), el('span', {}, c.lines.at(-1)?.text ?? 'Tap to chat'))));
}
function paintChat(): void {
  const mine = chatting === MAMA;
  phoneTitle.textContent = chatting.who;
  chatForm.hidden = !mine;
  chatLog.replaceChildren(...chatting.lines.map((l) => el('p', { className: l.mine ? 'mine' : '' }, l.text)));
  const [asking, agreed] = [ring?.chat === chatting, booking?.chat === chatting];
  document.getElementById('chat-replies')!.replaceChildren(...(asking || agreed ? repliesTo(agreed, chatting.said) : []).map((r) => el('button', { type: 'button', onclick: () => answerVisitor(chatting, r) }, REPLIES[r])));
  chatLog.scrollTop = chatLog.scrollHeight;
}
let told = 0;
document.getElementById('chat-form')!.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatText.value.trim();
  if (!text) return;
  chatText.value = '';
  bubble(text, true);
  const { reply, sen, become: role, show } = askMama(text, told++);
  setTimeout(() => {
    const why = role ? roleBlocked(role) : '';
    bubble(why || reply, false);
    if (role && !why) setTimeout(() => {
      if (roleBlocked(role)) return;
      openPhone(null);
      become(role);
    }, 1100);
    if (show) setTimeout(() => {
      openPhone(null);
      asked = { kind: show, from: Date.now() };
      turnTo = true;
    }, 1100);
    game.score += sen;
    saveCareer();
  }, 900);
});
chatText.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // typing is not driving

// Feedback: a form on the phone, posted to GitHub by a Worker (server/feedback.ts) so nobody needs an account.
// Without one (VITE_FEEDBACK empty, as in dev) the buttons stay links to GitHub's own forms.
const FEEDBACK: string = import.meta.env.VITE_FEEDBACK ?? '';
const report = document.getElementById('report') as HTMLFormElement;
let reporting: FormKind | null = null;
if (!FEEDBACK) document.getElementById('feedback-hint')!.textContent = 'These open a form on GitHub, where you need a free account. What you post is public.';
for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-form]')) a.addEventListener('click', (e) => {
  if (!FEEDBACK) return;
  e.preventDefault();
  if (reporting !== a.dataset.form) buildReport(a.dataset.form as FormKind, a.href); // else keep what was written
  openPhone('report');
});
report.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // typing is not driving
function buildReport(kind: FormKind, onGitHub: string): void {
  reporting = kind;
  const note = document.createElement('div');
  note.setAttribute('role', 'status');
  const rows = FORMS[kind].fields.map((f) => {
    const label = document.createElement('label');
    label.textContent = f.label + (f.optional ? ' (optional)' : '');
    const box = document.createElement(f.options ? 'select' : f.short ? 'input' : 'textarea');
    box.name = f.id;
    box.required = !f.optional;
    if (box instanceof HTMLSelectElement) box.append(new Option('Choose…', ''), ...f.options!.map((o) => new Option(o)));
    else box.maxLength = lengthOf(f);
    label.append(box);
    return label;
  });
  const trap = document.createElement('input'); // hidden from people, not from bots
  trap.name = 'website';
  trap.className = 'trap';
  trap.tabIndex = -1;
  trap.autocomplete = 'off';
  trap.setAttribute('aria-hidden', 'true');
  const send = document.createElement('button');
  send.textContent = 'Send';
  report.replaceChildren(...rows, trap, send, note);
  report.onsubmit = async (e) => {
    e.preventDefault();
    const { website, ...answers } = Object.fromEntries(new FormData(report));
    const agent = (re: RegExp) => re.exec(navigator.userAgent)?.[0] ?? 'other';
    const device = `${agent(/Android|iPhone|iPad|Windows|Mac OS|Linux/)}, ${agent(/Firefox|SamsungBrowser|Edg|OPR|CriOS|Chrome|Safari/)}, ${screen.width}x${screen.height}, graphics ${gfx}, ${net ? 'online' : 'offline'}, version ${VERSION}`;
    send.disabled = true;
    note.textContent = 'Sending…';
    const status = await fetch(FEEDBACK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, answers, device, website }), signal: AbortSignal.timeout(15_000) }).then((r) => r.status, () => 0);
    send.disabled = false;
    if (status === 200) {
      reporting = null;
      note.textContent = 'Thank you! Your message was sent.';
      report.replaceChildren(note);
      return;
    }
    const link = document.createElement('a');
    link.href = onGitHub;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'post it on GitHub';
    note.replaceChildren(status === 429 ? 'Too many messages just now. Try again in a minute, or ' : 'That did not send. Your words are still here: try again later, or ', link, '.');
    note.scrollIntoView({ block: 'end' });
  };
}

/** Point the guide arrow at a place, and put the phone away. */
function guideTo(name: string, x: number, z: number): void {
  setWaypoints([{ name, x, z }, ...waypoints.filter((w) => w.name !== name)].slice(0, MAX_WAYPOINTS));
  openPhone(null);
}
function goHome(): void {
  if (!homeOnFoot()) return guideTo('Home', HOME_GATE.x, HOME_GATE.z);
  openPhone(null);
  say('You are home');
}
/** Change the marked places, and the list of them under the map. */
function setWaypoints(list: typeof waypoints): void {
  waypoints = list;
  mapDrawn = 0;
  document.getElementById('waypoint-hint')!.textContent = list.length ? 'The arrow takes them in order. Tap one to remove it.' : 'Drag to move, pinch or scroll to zoom. Tap to set a waypoint.';
  document.getElementById('waypoint-list')!.replaceChildren(...list.map((w, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ghost';
    b.textContent = `${i + 1}. ${w.name}  ✕`;
    b.setAttribute('aria-label', `Remove waypoint ${i + 1}, ${w.name}`);
    b.addEventListener('click', () => setWaypoints(waypoints.filter((o) => o !== w)));
    return b;
  }));
  document.getElementById('waypoint-clear')!.hidden = list.length < 2;
}
document.getElementById('waypoint-clear')?.addEventListener('click', () => setWaypoints([]));
/** A tap on the map: take away the waypoint there, or mark the place, by name if it has one. */
function markMap(e: PointerEvent): void {
  const [x, z] = mapPoint(e);
  const reach = 16 * mapMetres; // a fingertip, in metres
  const near = <T extends { x: number; z: number }>(list: T[]): T | undefined =>
    list.map((q) => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter((o) => o.d < reach).sort((a, b) => a.d - b.d)[0]?.q;
  const old = near(waypoints);
  if (old) return setWaypoints(waypoints.filter((w) => w !== old));
  if (waypoints.length >= MAX_WAYPOINTS) return;
  const known = near([
    ...docks.map((d) => ({ name: d.name, x: berthPoint(d)[0], z: berthPoint(d)[2] })),
    { name: 'Jong Batu', ...JONG_BATU_VIEW },
    { name: 'Jong Nakhoda Ragam', x: JONG.x - 24, z: JONG.z + 26 },
    { name: 'Home', x: HOME_GATE.x, z: HOME_GATE.z },
    ...SERVICES.map((v) => ({ name: v.name, x: alongside(v)[0], z: alongside(v)[1] })),
    ...(net ? [] : COURSES.map((c) => ({ name: c.name, x: c.start.x, z: c.start.z }))),
  ]);
  setWaypoints([...waypoints, known ?? { name: 'Marked place', x, z }]);
}
for (const b of phone.querySelectorAll<HTMLElement>('[data-go]')) {
  b.addEventListener('click', () => {
    if (b.dataset.go === 'home') return goHome();
    const s = nearestService(b.dataset.go as Service['kind'], boat.pos[0], boat.pos[2]);
    guideTo(s.name, ...alongside(s));
  });
}

// --- The workshop -------------------------------------------------------------
// Everything for sale, a tab for each kind and a picture of each thing. A tap holds it up against the
// boat herself (`trial`), with its price to say yes or no to; what is hers already goes straight on.
// The page sits beside or below her and the camera comes round to look.
const studio = makeStudio(renderer, () => calm.matches);
let orbitWas: typeof orbit | null = null;
let atNight = false;
/** At the workshop: seen from the helm, and where the camera is on its way round to. */
let fromHelm = false;
let comeRound: number | null = null;
canvas.addEventListener('pointerdown', () => { comeRound = null; });
const helmBtn = document.getElementById('yard-helm')!;
const nightBtn = document.getElementById('yard-night')!;
function visitYard(on: boolean): void {
  setEyes(false);
  fromHelm = false;
  comeRound = null;
  if (on) {
    // Out of a village workshop's garage first, or its walls hide her.
    const s = nearestService('workshop', boat.pos[0], boat.pos[2]);
    if (s.house && (boat.pos[0] - s.x) * s.house.face < BENGKEL.x + 3) {
      const [x, z] = alongside(s);
      place({ x, z, yaw: 0 });
      camHeading = 0;
    }
    orbitWas = { ...orbit };
    Object.assign(orbit, { yaw: clearSide(2.35), pitch: 0.3, distance: yardDistance() });
  } else {
    dropTrial();
    if (orbitWas) Object.assign(orbit, orbitWas);
    orbitWas = null;
    atNight = false;
    paintTime();
    saveCareer();
    showLook();
  }
  for (const b of [helmBtn, nightBtn]) b.setAttribute('aria-pressed', 'false');
  document.body.classList.toggle('yard', on);
  frameYard();
}
/** Room for all of her, whatever her length. */
const yardDistance = () => (innerWidth < innerHeight ? 14 : 9.5) * Math.max(HULLS[fitted().boat].wings ? 1.35 : 1, HULLS[fitted().boat].shape.length * 0.92);
/** That way round, or the same from her other side if the workshop itself is in the way. */
function clearSide(yaw: number): number {
  const s = nearestService('workshop', boat.pos[0], boat.pos[2]);
  const off = (y: number) => Math.hypot(boat.pos[0] - Math.sin(camHeading + y) * 10 - s.x, boat.pos[2] - Math.cos(camHeading + y) * 10 - s.z);
  return off(yaw) >= off(-yaw) ? yaw : -yaw;
}
/** Keep the boat in the part of the screen the page leaves free. */
function frameYard(): void {
  const [w, h] = [innerWidth, innerHeight];
  if (!orbitWas) camera.clearViewOffset();
  else if (w < h) camera.setViewOffset(w, h, 0, h * 0.27, w, h);
  else camera.setViewOffset(w, h, w * 0.2, 0, w, h);
}
helmBtn.addEventListener('click', () => {
  fromHelm = !fromHelm;
  helmBtn.setAttribute('aria-pressed', String(fromHelm));
});
nightBtn.addEventListener('click', () => {
  atNight = !atNight;
  nightBtn.setAttribute('aria-pressed', String(atNight));
  paintTime();
});
document.getElementById('yard')!.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // typing is not driving

/** Something to have: `fit` puts it on, or takes it off if it is on already. */
interface Good {
  key: string;
  name: string;
  price: number;
  on: boolean;
  fit: (r: Rig) => void;
  /** What paying makes hers for good; left out when it is used up, or free. */
  buys?: string;
  about?: string;
  /** Why she cannot have it yet, or ''. */
  no?: string;
  shot?: Shot | HTMLCanvasElement;
  /** Where the camera goes to look at it, and how many times as far off as usual. */
  view?: number;
  back?: number;
}
const hers = (g: Good) => !g.price || (!!g.buys && rig.owned.includes(g.buys));
const purseNote = () => (game.score < 0 ? `You owe ${bnd(-game.score)}` : `You have ${bnd(game.score)}`);
/** Hold it up against her: on a copy of the rig, so that nothing is spent or saved. */
function holdUp(good: Good): void {
  const on = structuredClone(rig);
  if (good.buys && !on.owned.includes(good.buys)) on.owned.push(good.buys);
  good.fit(on);
  trial = { good, on };
}
function dropTrial(): void {
  if (!trial) return;
  trial = null;
  dressUp();
  paintDeal();
}
/** Anything about the rig has changed: put it on her, and keep it. */
function refit(): void {
  if (trial && trial.on.boat === rig.boat) holdUp(trial.good);
  else trial = null; // paint is for the boat she has
  dressUp();
  saveCareer();
  paintDeal();
}
function tap(good: Good): void {
  if (trial?.good.key === good.key) dropTrial();
  else if (hers(good) && !good.no) {
    trial = null;
    good.fit(rig);
    refit();
  } else {
    holdUp(good);
    dressUp();
    paintDeal();
  }
  const { view } = good;
  if (view !== undefined) comeRound = clearSide(view);
  if (orbitWas && !eyes) orbit.distance = yardDistance() * (good.back ?? 1);
  paintYard();
  document.querySelector('#yard .trying')?.scrollIntoView({ block: 'nearest' });
}
/** The question under the page: buy what is on trial, or not. */
function paintDeal(): void {
  const bar = document.getElementById('deal')!;
  bar.hidden = !trial;
  if (!trial) return;
  const { good } = trial;
  const short = hers(good) ? 0 : good.price - game.score;
  document.getElementById('deal-name')!.textContent = good.name;
  document.getElementById('deal-note')!.textContent = good.no ? `Only a look: ${good.no}` : short > 0 ? `${purseNote()}, ${bnd(short)} short` : `${purseNote()}, ${bnd(-short)} after`;
  const yes = document.getElementById('deal-yes') as HTMLButtonElement;
  yes.disabled = !!good.no || short > 0;
  yes.textContent = hers(good) ? 'Fit it' : `Buy for ${bnd(good.price)}`;
}
document.getElementById('deal-no')!.addEventListener('click', () => {
  dropTrial();
  paintYard();
});
document.getElementById('deal-yes')!.addEventListener('click', () => {
  if (!trial) return;
  const { good } = trial;
  if (good.no || !pay(good.price)) return;
  trial = null;
  if (good.buys) rig.owned.push(good.buys);
  good.fit(rig);
  refit();
  paintYard();
});

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
};
/** A picture drawn flat, for what is not a model. */
function flat(draw: (x: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = el('canvas', { width: 300, height: 200 });
  draw(c.getContext('2d')!);
  return c;
}
const emblem = (icon: string) => flat((x) => {
  x.font = '110px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(icon, 150, 108);
});
/** Her as she would look with this done to her. */
const shotOf = (change: (r: Rig) => void, more: Partial<Shot> = {}): Shot => {
  const r = structuredClone(rig);
  change(r);
  const look = lookOf(r);
  return { key: JSON.stringify([look, more]), look, ...more };
};
/** How any boat of hers looks, or a new one. */
const lookFor = (k: HullKey): BoatLook => lookOf(k === rig.boat ? rig : { ...rig, ...parkedOf(rig, k), boat: k });
const NEONS = { '#22e6ff': 'Cyan', '#ff2fb3': 'Pink', '#7dff3a': 'Lime', '#8a4dff': 'Violet', '#ff5a1f': 'Orange', '#ffd23f': 'Gold', '#ff2a2a': 'Red', '#f4f8ff': 'White' };
/** Camera places: at her bow, abeam, and off her quarter. */
const [BOW, SIDE, QUARTER] = [2.35, 1.75, 0.75];
/** Those that earn something, sold beside the seats. */
const JOB_PROPS: PropKey[] = ['guide', 'derrick', 'hotbox'];
const FORWARD: PropKey[] = ['spot', 'fruit', 'cat', 'figurehead'];
const swap = <T>(list: T[], one: T): T[] => (list.includes(one) ? list.filter((o) => o !== one) : [...list, one]);

const goods = {
  hull: () => boatsFor(rig).map((k): Good => ({
    key: k, name: HULLS[k].name, about: HULLS[k].about, price: HULLS[k].price, buys: k, on: rig.boat === k, no: rig.boat === k ? '' : boatBlocked(k), view: BOW,
    fit: (r) => takeOut(r, k), shot: { key: JSON.stringify(lookFor(k)), look: lookFor(k) },
  })),
  engine: () => (Object.keys(ENGINES) as EngineKey[]).map((k): Good => {
    const { name: label, price, power, thirst } = ENGINES[k];
    const paint = { ...BASE_BOAT.paint, ...rig.style.paint };
    return {
      key: k, name: label, price, buys: k, on: rig.engine === k, view: QUARTER, fit: (r) => { r.engine = k; },
      about: power === 1 ? 'standard' : `${power > 1 ? 'faster' : 'slower'}, ${thirst > 1 ? 'thirstier' : 'sips fuel'}`,
      shot: { key: `${k}${paint.cowl}${paint.flash}`, model: () => engineAlone(k, paint), yaw: 0.85, pitch: 0.15 },
    };
  }),
  roof: () => (Object.keys(ROOFS) as RoofKey[]).map((k): Good => ({
    key: `roof-${k}`, name: ROOFS[k].name, price: ROOFS[k].price, buys: k, on: rig.roof === k, view: BOW, fit: (r) => { r.roof = k; }, shot: shotOf((r) => { r.roof = k; }),
  })),
  inside: () => (Object.keys(INSIDES) as InsideKey[]).map((k): Good => {
    const as = { boat: rig.boat, inside: k };
    const [seats, spaces, people] = [seatsIn(as), holdIn(as), game.seats - seatsFree(game)];
    const free = k === insideOf(rig.boat);
    return {
      key: `in-${k}`, name: INSIDES[k].name, price: free ? 0 : INSIDES[k].price, buys: k, on: rig.inside === k, view: QUARTER,
      about: `${seats} seat${seats > 1 ? 's' : ''}${spaces ? `, ${spaces} spaces for goods` : ''}${INSIDES[k].treat > 1 ? `; ${INSIDES[k].about.split(', ').pop()}` : ''}`,
      no: rig.inside === k ? '' : hold.length ? 'deliver your goods first' : people > seats ? 'drop your passengers off first' : '',
      fit: (r) => { r.inside = k; }, shot: shotOf((r) => { r.inside = k; r.roof = 'none'; r.style.props = []; }, { yaw: 0.6, pitch: 0.62 }),
    };
  }),
  mark: () => (Object.keys(MARKS) as MarkKey[]).map((k): Good => ({
    key: `mark-${k}`, name: MARKS[k], price: 0, on: rig.style.marks.includes(k), no: !rig.style.drawing ? 'draw something first' : markBlocked(k, rig),
    view: k === 'deck' ? BOW : k === 'wrap' || k === 'quarter' ? SIDE : QUARTER, fit: (r) => { r.style.marks = swap(r.style.marks, k); },
    ...(rig.style.drawing && !markBlocked(k, rig) ? { shot: shotOf((r) => { r.style.marks = [k]; r.style.props = []; }, { yaw: k === 'wrap' || k === 'quarter' ? 1.9 : k === 'deck' ? 2.5 : 2.75, pitch: k === 'deck' || k === 'roof' ? 0.75 : 0.25 }) } : {}),
  })),
  scheme: () => SCHEMES.map(({ name, paint }): Good => {
    const mine = Object.fromEntries(Object.entries(paint).filter(([k]) => k in PAINTS));
    return { key: `paint-${name}`, name, price: 0, on: JSON.stringify(rig.style.paint) === JSON.stringify(mine), fit: (r) => { r.style.paint = mine; }, shot: shotOf((r) => { r.style.paint = mine; r.style.props = []; }) };
  }),
  sticker: (keys: StickerKey[]) => keys.map((k): Good => {
    const needs = stickerNeeds(k, rig);
    return {
      key: k, name: needs ? STICKERS[k].name.replace(/^\S+/, '🔒') : STICKERS[k].name, price: 0, on: rig.style.sticker === k, no: needs, view: SIDE,
      fit: (r) => { r.style.sticker = r.style.sticker === k ? '' : k; },
      shot: flat((x) => {
        x.fillStyle = { ...BASE_BOAT.paint, ...rig.style.paint }.strake;
        x.fillRect(0, 0, 300, 200);
        // The end by the bow, or all of it would be too small to make out.
        x.translate(10, 28);
        x.scale(k === 'own' ? 1 : 0.56, 0.56); // that one is drawn narrow, to come out right on the boat
        STICKER_ART[k](x, rig.style.ink, rig.style.drawing);
      }),
    };
  }),
  neon: () => Object.entries(NEONS).map(([k, name]): Good => ({
    key: k, name, price: NEON_PRICE, buys: 'neon', on: rig.style.neon === k, view: BOW, fit: (r) => { r.style.neon = r.style.neon === k ? '' : k; }, shot: shotOf((r) => { r.style.neon = k; r.style.props = []; }, { glow: k, yaw: 1.15, pitch: 0.12 }),
  })),
  prop: (keys: PropKey[]) => keys.map((k): Good => ({
    key: k, name: PROPS[k].name, about: (PROPS[k] as { about?: string }).about, price: PROPS[k].price, buys: k, on: rig.style.props.includes(k), view: STRUNG.includes(k) ? SIDE : FORWARD.includes(k) ? BOW : QUARTER, back: k === 'banner' ? 1.4 : 1,
    fit: (r) => { r.style.props = swap(r.style.props, k); },
    shot: STRUNG.includes(k) ? shotOf((r) => { r.style.props = [k]; }, { yaw: 1.2 })
      : { key: `${k}${JSON.stringify([rig.style.paint, k === 'banner' && [rig.style.drawing, rig.style.cloth, rig.style.ink]])}`, model: () => propAlone(k, rig.style), yaw: k === 'figurehead' ? 1.1 : k === 'banner' || k === 'rods' ? 0.9 : 0.5, pitch: 0.2 },
  })),
  tank: () => (Object.keys(TANKS) as TankKey[]).map((k): Good => {
    const { name, price, litres } = TANKS[k];
    return { key: k, name, about: 'fits every boat with an engine', price, buys: k, on: tankOf(rig) === litres, no: tankOf(rig) > litres ? 'yours is bigger' : '', fit: () => {}, shot: emblem('⛽') };
  }),
  fitting: (keys: FittingKey[]) => keys.map((k): Good => ({
    key: k, name: FITTINGS[k].name, about: FITTINGS[k].about, price: FITTINGS[k].price, buys: k, on: rig.owned.includes(k), no: '', fit: () => {}, shot: emblem(k === 'rails' ? '💺' : '⚖️'),
  })),
  vest: (): Good[] => [{
    key: 'vest', name: 'Life vest', about: `${rig.vests} of ${MAX_VESTS} in the locker`, price: VEST_PRICE, on: false, no: rig.vests >= MAX_VESTS ? 'the locker is full' : '', fit: (r) => { r.vests++; }, shot: emblem('🦺'),
  }],
};
function shelf(list: Good[]): HTMLElement {
  return el('div', { className: 'goods' }, ...list.map((g) => {
    const trying = trial?.good.key === g.key;
    const b = el('button', { type: 'button', className: `ghost good${trying ? ' trying' : ''}`, onclick: () => tap(g) },
      ...(g.shot ? [g.shot instanceof HTMLCanvasElement ? g.shot : studio.picture(g.shot)] : []),
      el('b', {}, g.name),
      ...(g.about ? [el('small', {}, g.about)] : []),
      el('small', { className: 'tag' }, trying ? 'Trying it' : g.on ? '✓ On her' : g.no || (g.price ? hers(g) ? 'Yours' : bnd(g.price) : 'Free')));
    b.setAttribute('aria-pressed', String(g.on));
    return b;
  }));
}
const TABS = { boat: '🛶 Boat', engine: '⚙️ Engine & fuel', roof: '⛱️ Roof', inside: '💺 Seats & hold', paint: '🎨 Paint', sticker: '🔥 Stickers', drawing: '✏️ My design', neon: '💡 Neon', props: '🎒 On board', vests: '🦺 Safety' };
type Tab = keyof typeof TABS;
let tab: Tab = 'boat';
function paintYard(): void {
  const { style } = rig;
  const page = document.getElementById('yard')!;
  const colour = (label: string, value: string, set: (v: string) => void) => {
    // `input` fires all the way along a drag: she is repainted at most once a frame, the pictures when it is done.
    let due = 0;
    const box = el('input', { type: 'color', value, onchange: paintYard, oninput: () => {
      set(box.value);
      cancelAnimationFrame(due);
      due = requestAnimationFrame(refit);
    } });
    return el('label', { className: 'swatch' }, box, label);
  };
  const words = (label: string, key: 'name' | 'words') => {
    const box = el('input', { type: 'text', maxLength: NAME_LENGTH, value: style[key], autocomplete: 'off', oninput: () => {
      style[key] = box.value;
      refit();
    } });
    return el('label', {}, label, box);
  };
  const { paddled, jet, wings } = HULLS[rig.boat];
  const paints = { ...BASE_BOAT.paint, ...style.paint };
  const drawn = () => {
    const c = el('canvas', { width: 480, height: 320, className: 'drawn' });
    paintFlag(c.getContext('2d')!, style);
    return c;
  };
  const shelves: Record<Tab, () => (Node | string)[]> = {
    boat: () => [shelf(goods.hull())],
    engine: () => [shelf(goods.engine()), el('h3', {}, 'Fuel tank'), shelf(goods.tank()), el('h3', {}, 'Steadier'), shelf(goods.fitting(['fins']))],
    roof: () => [el('div', { className: 'hint' }, HULLS[rig.boat].roofed ? 'She has a canopy of her own.' : 'Nobody boards an open boat in the rain.'), shelf(goods.roof())],
    inside: () => [el('div', { className: 'hint' }, 'Comfort for tourists, or room for goods. What you buy fits every boat with benches.'), shelf(goods.inside()), el('h3', {}, 'For the job'), shelf(goods.prop(JOB_PROPS))],
    paint: () => [shelf(goods.scheme()), el('h3', {}, 'Mix your own'), el('div', { className: 'pair' }, ...(Object.keys(PAINTS) as PaintKey[]).map((k) => colour(PAINTS[k], paints[k], (v) => { style.paint[k] = v; })))],
    sticker: () => [
      el('div', { className: 'pair' }, words('On her sides', 'words'), words('On the board inside', 'name')),
      colour('Stickers and lettering', style.ink, (v) => { style.ink = v; }),
      shelf(goods.sticker((Object.keys(STICKERS) as StickerKey[]).filter((k) => k !== 'own'))),
    ],
    drawing: () => [
      el('div', { className: 'pair' }, drawn(), el('div', { className: 'stack' },
        el('button', { type: 'button', onclick: () => openPad(style.drawing, style.cloth, (d) => {
          style.drawing = d;
          refit();
          // Somewhere to see it: the flag, held up if it is not hers yet.
          if (d && !wings && !style.props.includes('banner') && style.sticker !== 'own' && !style.marks.length && trial?.good.key !== 'banner') tap(goods.prop(['banner'])[0]);
          comeRound = clearSide(QUARTER);
          paintYard();
        }) }, style.drawing ? '✏️ Change it' : '✏️ Draw, or use a picture'),
        colour('Cloth', style.cloth, (v) => { style.cloth = v; }))),
      el('div', { className: 'hint' }, 'Draw with your finger, add shapes, pour in colour or bring a picture from your device. Then put it wherever you like: each boat has a design of her own.'),
      shelf([...(wings ? [] : goods.prop(['banner'])), ...goods.sticker(['own']).map((g) => ({ ...g, name: 'Both bows', no: style.drawing ? '' : 'draw something first' })), ...goods.mark()]),
    ],
    neon: () => [shelf(goods.neon())],
    props: () => [shelf(goods.prop((Object.keys(PROPS) as PropKey[]).filter((k) => k !== 'banner' && !JOB_PROPS.includes(k))))],
    vests: () => [el('div', { className: 'hint' }, 'The river police fine you for every passenger without one.'), shelf([...goods.vest(), ...goods.fitting(['rails'])])],
  };
  const shown = (Object.keys(TABS) as Tab[]).filter((k) => (jet ? ['boat', 'paint', 'neon', 'vests'].includes(k) : wings ? ['boat', 'paint', 'sticker', 'drawing', 'neon', 'vests'].includes(k) : !paddled || (k !== 'engine' && k !== 'roof' && k !== 'inside')));
  if (!shown.includes(tab)) tab = 'boat';
  const [screen, row] = [page.parentElement!, page.querySelector('.tabs')];
  const [down, along] = [screen.scrollTop, row?.scrollLeft ?? 0];
  const tabs = el('div', { className: 'tabs' }, ...shown.map((k) => {
    const b = el('button', { type: 'button', className: 'ghost', onclick: () => {
      if (tab === k) return;
      dropTrial();
      tab = k;
      paintYard();
      screen.scrollTop = 0;
      page.querySelector('.tabs [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    } }, TABS[k]);
    b.setAttribute('aria-pressed', String(k === tab));
    return b;
  }));
  page.replaceChildren(tabs, ...shelves[tab]());
  phoneTitle.textContent = `${TITLES.boat} · ${game.score < 0 ? 'owe ' : ''}${bnd(Math.abs(game.score))}`;
  screen.scrollTop = down;
  tabs.scrollLeft = along;
}

/** Why she cannot change to that boat now, or ''. */
const boatBlocked = (k: HullKey) => (hold.length ? 'deliver your goods first' : game.seats - seatsFree(game) > seatsIn({ boat: k, inside: parkedOf(rig, k).inside }) ? 'drop your passengers off first' : '');
/** Whether boats can be bought and changed here: at home or at a workshop. */
function atBoats(): { here: boolean; yard: boolean } {
  const [x, z] = [boat.pos[0], boat.pos[2]];
  const yard = serviceAt(x, z, 0)?.kind === 'workshop';
  return { yard: yard && !flight, here: !serving() && !flight && (yard || (!net && (!!homeOnFoot() || atHome(x, z, 0)))) };
}
/** Every kind of boat, hers or to buy: a tap opens one. */
function paintGarage(): void {
  document.getElementById('garage-note')!.textContent = `${purseNote()}. ${atBoats().here ? 'Those you are not using lie at your jetty.' : 'Look at any of them here; buy or change over at home or at a workshop.'}`;
  document.getElementById('garage-list')!.replaceChildren(...boatsFor(rig).map((k) => {
    const [mine, out] = [rig.owned.includes(k), rig.boat === k];
    const look = lookFor(k);
    const card = el('button', { type: 'button', className: 'ghost good', onclick: () => {
      viewed = k;
      openPhone('hull');
    } }, studio.picture({ key: JSON.stringify(look), look }), el('b', {}, HULLS[k].name), el('small', {}, HULLS[k].about), el('small', { className: 'tag' }, out ? '✓ In use' : mine ? 'Yours' : bnd(HULLS[k].price)));
    card.setAttribute('aria-pressed', String(out));
    return card;
  }));
}
/** One boat, turning, with what there is to know and do about her. */
let viewed: HullKey = 'plank';
function paintHull(): void {
  const k = viewed;
  const { name: label, about, price, paddled, roofed, jet, wings, hovers } = HULLS[k];
  const [mine, out, { here, yard }] = [rig.owned.includes(k), rig.boat === k, atBoats()];
  phoneTitle.textContent = label;
  studio.turn(document.getElementById('hull-view') as HTMLCanvasElement, lookFor(k));
  const kept = out ? rig : parkedOf(rig, k);
  const [seats, spaces] = [seatsIn({ boat: k, inside: kept.inside }), holdIn({ boat: k, inside: kept.inside })];
  document.getElementById('hull-about')!.textContent = about;
  document.getElementById('hull-facts')!.replaceChildren(...[
    `👥 ${seats || 'No'} passenger${seats === 1 ? '' : 's'}`,
    ...(spaces ? [`📦 ${spaces} spaces for goods`] : []),
    paddled ? '🛶 Paddles, no fuel' : hovers ? '🌊 Floats on jets of water' : jet ? '🌊 Water jet, leaps over waves' : wings ? '🛩️ Flies, with no engine to choose' : `⚙️ ${ENGINES[kept.engine].name}`,
    roofed || (!paddled && !jet && kept.roof !== 'none') ? '⛱️ Roofed' : '🌧️ Open to the rain',
    ...(mine ? [`🔧 Hull ${Math.round(kept.hull)}%`, ...(paddled ? [] : [`⛽ Tank ${Math.round((kept.fuel / tankOf(rig)) * 100)}%`])] : []),
  ].map((t) => el('span', {}, t)));
  const [short, why] = [price - game.score, out ? '' : !here ? 'Buy boats or change over at home or at a workshop' : mine ? boatBlocked(k) : ''];
  document.getElementById('hull-note')!.textContent = why || (mine ? '' : short > 0 ? `${purseNote()}, ${bnd(short)} short` : `${purseNote()}, ${bnd(-short)} after`);
  const go = document.getElementById('hull-go') as HTMLButtonElement;
  go.textContent = out ? 'In use' : mine ? 'Take her out' : `Buy for ${bnd(price)}`;
  go.disabled = out || !!why || (!mine && short > 0);
  go.onclick = () => {
    if (!mine) {
      if (!pay(price)) return;
      rig.owned.push(k);
      home.berth(rig);
      say(`The ${label.toLowerCase()} is yours: she is at your jetty`, 5);
    } else if (yard) {
      takeOut(rig, k);
      dressUp();
      showLook();
    } else {
      castOff(k);
      return openPhone(null);
    }
    saveCareer();
    paintHull();
  };
}
// --- The catch ------------------------------------------------------------------
// Basket, cabinet and book on the phone; the same basket is sold from at the Tamu and set out at home.
const TAMU_DOCK = 'Tamu Kianggeh';
const atTamu = () => game.docked !== null && docks[game.docked].name === TAMU_DOCK;
const pictureOf = (what: Thing): Shot => ({ key: `catch-${what.k}`, model: () => catchModel({ ...what, cm: CATCHES[what.k].cm }), ...(POSE[what.k] ?? { yaw: 1.2, pitch: 0.18 }) });
const CATCH_TABS = { basket: '🧺 Basket', cabinet: '🗄️ At home', book: '📖 Book' };
let catchTab: keyof typeof CATCH_TABS = 'basket';
function showCatch(which: keyof typeof CATCH_TABS): void {
  catchTab = which;
  openPhone('catch');
}
/** Something moved, was sold or was caught: save it, and set the house out again. */
function keepHoard(): void {
  saveCareer();
  home.show(rig.hoard);
  if (phonePage === 'catch') paintCatch();
}
/** Stand it on the ground, or the table, in front of whoever walks there. */
function putDown(what: Thing): boolean {
  const here = homeOnFoot();
  if (!here) return false;
  const { w, yaw } = here;
  const { placed } = rig.hoard;
  if (placed.length >= MAX_PLACED) return say('There is no room for more. Pick something up first'), false;
  for (const far of [0.8, 0.6, 1, 1.2]) {
    const [u, v] = [w.u + Math.sin(yaw) * far, w.v + Math.cos(yaw) * far];
    const y = restAt(u, v);
    if (y === null || Math.abs(y - w.y) > 1.1 || placed.some((p) => Math.hypot(p.u - u, p.v - v) < 0.3)) continue;
    placed.push({ ...what, u, v, yaw: yaw + Math.PI / 2 }); // its good side to whoever put it there
    return true;
  }
  say('No room for it there. Turn to a clear spot');
  return false;
}
/** What can be done on foot with the things about the house. */
/** The television at home: our games for one big screen, with phones as the controllers. */
/** In the front door, below the bars at the top of the screen: that there is something in there to play. */
const ON_TV = (([x, z]) => ({ x, y: DECK_Y + 0.8, z }))(toWorld(0, 12.6));
const openGames = () => askToLeave(new URL('https://lordsayur.github.io/local-coop-games/'), '📺 Best on a bigger screen. On your laptop, tablet or TV, open lordsayur.github.io/local-coop-games');
function homePanel({ w, yaw }: Ashore): Panel | null {
  if (jump) return null;
  if (climb) return climbPanel(climb);
  const cage = coopPanel(w);
  if (cage) return cage;
  const { hoard } = rig;
  const full = hoard.basket.length >= basketOf(rig);
  // The one he is facing, if there are several.
  const ahead = (p: { u: number; v: number }) => Math.hypot(p.u - w.u - Math.sin(yaw) * 0.7, p.v - w.v - Math.cos(yaw) * 0.7);
  const [near] = hoard.placed.filter((p) => ahead(p) < 0.75).sort((a, b) => ahead(a) - ahead(b));
  if (near) {
    const { name, sort } = CATCHES[near.k];
    return { title: `${name}${sort === 'fish' ? `, ${near.cm} cm` : ''}`, note: full ? 'Your basket is full' : '', low: true, buttons: [
      { label: '🧺 Pick it up', off: full, act: () => {
        hoard.placed.splice(hoard.placed.indexOf(near), 1);
        hoard.basket.push({ k: near.k, cm: near.cm });
        keepHoard();
      } },
      { label: '↻ Turn it', act: () => {
        near.yaw = (near.yaw + Math.PI / 4) % (Math.PI * 2);
        keepHoard();
      } },
    ] };
  }
  if (palmBy(w.u, w.v) >= 0) return { title: '🌴 Coconut palm', note: inHand ? 'Not with a chicken in your hands' : '', low: true, buttons: [{ label: '🌴 Climb', off: !!inHand, act: climbNow }] };
  if (w.u > 5 && w.v > 9 && w.v < 15) return { title: '🏘️ My village', note: rig.company.plots.some(Boolean) ? '' : 'Buy a house next door, and somebody can live there and work for you', low: true, buttons: [{ label: '🏗️ Build', act: () => openPhone('village') }] };
  const { cabinet } = FURNITURE;
  if (w.u < cabinet.u && cabinet.u - w.u < 1.5 && Math.abs(w.v - cabinet.v) < 1.3) return { title: '🗄️ Display cabinet', note: `${hoard.cabinet.length} of ${CABINET_HOLDS} places filled`, low: true, buttons: [{ label: '🗄️ Open it', act: () => showCatch('cabinet') }, ...(hoard.basket.length ? [{ label: '🧺 Fill it', act: () => showCatch('basket') }] : [])] };
  const { shelf } = FURNITURE;
  if (!PORTAL && indoors(w.u, w.v) && w.u < shelf.u && Math.hypot(w.u - shelf.u, w.v - shelf.v) < 5) return { title: '📺 Local Co-op Games', low: true, buttons: [{ label: '🎮 Play with friends on the TV', act: openGames }] };
  return null;
}
function paintCatch(): void {
  const page = document.getElementById('catch-page')!;
  const { basket, cabinet, placed, book } = rig.hoard;
  const [holds, tamu, here] = [basketOf(rig), atTamu(), !!homeOnFoot()];
  const full = basket.length >= holds;
  const act = (label: string, does: () => void, off = false) => el('button', { type: 'button', className: 'ghost', disabled: off, onclick: does }, label);
  const card = (what: Thing, ...actions: Node[]) => el('div', { className: 'good' }, studio.picture(pictureOf(what)), el('b', {}, CATCHES[what.k].name),
    el('small', {}, `${CATCHES[what.k].sort === 'fish' ? `${what.cm} cm · ` : ''}${bnd(worth(what))}`), ...(actions.length ? [el('div', { className: 'acts' }, ...actions)] : []));
  const hint = (text: string) => el('div', { className: 'hint' }, text);
  /** Out of one place and into another. */
  const move = (from: Thing[], i: number, to?: Thing[]) => {
    const [what] = from.splice(i, 1);
    to?.push({ k: what.k, cm: what.cm });
    keepHoard();
  };
  const sell = (what: Thing[]) => {
    game.score += what.reduce((n, w) => n + worth(w), 0);
    rig.hoard.basket = basket.filter((b) => !what.includes(b));
    keepHoard();
  };
  const common = basket.filter(({ k }) => CATCHES[k].sort !== 'antique');
  const pages: Record<typeof catchTab, () => (Node | string)[]> = {
    basket: () => [
      hint(`${basket.length} of ${holds}${holds < COOLER ? `. A cool box from the workshop makes room for ${COOLER}` : ''}. ${tamu ? 'The Tamu buys all of it.' : here ? 'Put things in the cabinet, or down in front of you.' : 'Sell it at Tamu Kianggeh, or take it home to show.'}`),
      ...(tamu && common.length ? [el('button', { type: 'button', onclick: () => sell(common) }, `Sell all but old things · ${bnd(common.reduce((n, w) => n + worth(w), 0))}`)] : []),
      ...(!tamu && !here ? [el('div', { className: 'pair' }, act('🏷️ Guide me to the Tamu', () => {
        const b = berthPoint(docks.find((d) => d.name === TAMU_DOCK)!);
        guideTo(TAMU_DOCK, b[0], b[2]);
      }), act('🏠 Guide me home', goHome))] : []),
      basket.length ? el('div', { className: 'goods' }, ...basket.map((what, i) => card(what,
        ...(tamu ? [act(`Sell ${bnd(worth(what))}`, () => sell([what]))] : []),
        ...(here ? [
          act('🗄️ Cabinet', () => move(basket, i, cabinet), cabinet.length >= CABINET_HOLDS),
          act('👇 Put here', () => {
            if (!putDown(what)) return openPhone(null);
            move(basket, i);
            openPhone(null);
          }),
        ] : []),
        ...(!tamu && !here && CATCHES[what.k].sort !== 'antique' ? [act('🌊 Throw back', () => move(basket, i))] : []),
      ))) : hint('Nothing yet. Stop the boat and tap 🎣, or fish from your jetty.'),
    ],
    cabinet: () => [
      el('h3', {}, `Display cabinet · ${cabinet.length} of ${CABINET_HOLDS}`),
      cabinet.length ? el('div', { className: 'goods' }, ...cabinet.map((what, i) => card(what, ...(here ? [act('🧺 Take out', () => move(cabinet, i, basket), full)] : [])))) : hint('Empty. It stands in your front room: bring something home to put in it.'),
      el('h3', {}, `Round the house and island · ${placed.length}`),
      placed.length ? el('div', { className: 'goods' }, ...placed.map((what, i) => card(what, ...(here ? [act('🧺 Pick up', () => move(placed, i, basket), full)] : [])))) : hint('On foot at home, open your basket and tap “Put here”.'),
    ],
    book: () => [
      hint(`${Object.keys(book).length} of ${CATCH_KEYS.length} found`),
      ...(Object.entries({ fish: '🐟 Fish', junk: '🥫 Junk', antique: '🏺 Old things', fruit: '🥥 From the palms' }) as [Sort, string][]).flatMap(([sort, title]) => [el('h3', {}, title), el('div', { className: 'goods' }, ...CATCH_KEYS.filter((k) => CATCHES[k].sort === sort).map((k) => {
        const [found, kind] = [book[k], CATCHES[k] as CatchKind];
        const where = (Object.keys(kind.where) as Area[]).sort((a, b) => kind.where[b]! - kind.where[a]!);
        return el('div', { className: `good${found ? '' : ' unknown'}` }, studio.picture(pictureOf({ k, cm: kind.cm })), el('b', {}, found ? kind.name : '???'),
          el('small', {}, found ? `${found.n} caught${sort === 'fish' ? `, longest ${found.best} cm` : ''}` : 'Not found yet'),
          el('small', {}, !where.length ? 'Up a palm on your island' : where.length === 6 ? 'Anywhere' : where.slice(0, 2).map((a) => AREAS[a]).join(' · ')),
          ...(found ? [el('small', {}, kind.about)] : []));
      }))]),
    ],
  };
  page.replaceChildren(el('div', { className: 'tabs' }, ...(Object.keys(CATCH_TABS) as (keyof typeof CATCH_TABS)[]).map((k) => {
    const b = el('button', { type: 'button', className: 'ghost', onclick: () => {
      catchTab = k;
      paintCatch();
      page.parentElement!.scrollTop = 0;
    } }, CATCH_TABS[k]);
    b.setAttribute('aria-pressed', String(k === catchTab));
    return b;
  })), ...pages[catchTab]());
  phoneTitle.textContent = `${TITLES.catch} · ${bnd(game.score)}`;
}

document.getElementById('garage-home')!.addEventListener('click', goHome);

/** River assistance: free, to the workshop for a damaged boat and to fuel for an empty one. */
function paintRescue(): void {
  const [busy, over, dry, holed] = [helped(), capsized > 0, rig.fuel <= 0, rig.hull < HOLED];
  document.getElementById('rescue-note')!.textContent = busy ? 'River assistance is already with you.' : over ? 'Your boat has turned over. The launch comes and turns her upright, for nothing.' : dry ? 'Your tank is empty: get fuel first.' : holed ? `Hull at ${Math.round(rig.hull)}%. ${slowed()}. The launch tows you in for nothing.` : `Hull at ${Math.round(rig.hull)}%: sound enough for full speed. They tow boats under ${HOLED}%.`;
  (document.getElementById('rescue-workshop') as HTMLButtonElement).disabled = busy || over || dry || !holed;
  (document.getElementById('rescue-fuel') as HTMLButtonElement).disabled = busy || over || !dry;
  document.getElementById('rescue-right')!.hidden = busy || !over;
}
for (const kind of ['right', 'workshop', 'fuel'] as const) document.getElementById(`rescue-${kind}`)!.addEventListener('click', () => {
  callForHelp(kind);
  openPhone(null);
});
function paintRaces(): void {
  document.getElementById('race-note')!.textContent = inRoom ? (hosting ? 'Start a race for everyone in your room.' : 'Whoever opened the room starts the races.') : net ? 'Races are for playing alone or in a friends\' room: switch Multiplayer off in Settings.' : 'Rivals wait at each start, between chequered flags. Sail up to join them, or race your friends. Close behind another boat the water is smooth and you go faster.';
  document.getElementById('race-list')!.replaceChildren(...COURSES.map((c, i) => {
    const card = document.createElement('div');
    card.className = 'race-card';
    const [name, about, go] = [document.createElement('b'), document.createElement('span'), document.createElement('button')];
    name.textContent = c.name;
    about.textContent = `${c.about} · ${bnd(prizesOf(c)[0])} to win${bestTimes[c.name] ? ` · best ${clockTime(bestTimes[c.name])}` : ''}`;
    go.type = 'button';
    go.textContent = 'Guide me';
    go.disabled = !!net || !!race;
    go.addEventListener('click', () => guideTo(c.name, c.start.x, c.start.z));
    const host = el('button', { type: 'button', textContent: '👥 Friends', disabled: !!race || !!roomRace || (net ? !hosting : false), onclick: () => {
      raceCourse.value = String(i);
      if (hosting) return callRace();
      enterRoom(hostRoom);
      openPhone('friends');
    } });
    if (hosting) host.textContent = '🏁 Start';
    go.hidden = !!net;
    host.hidden = !!net && !inRoom;
    card.append(name, about, el('div', { className: 'pair' }, go, host));
    return card;
  }));
  document.getElementById('race-quit')!.hidden = !race;
}
function paintRanks(): void {
  const rows = [{ name: `${myName || 'You'} (you)`, trips: game.delivered, sen: myFares }, ...(net ? [] : traffic.taxis.map((x, i) => ({ name: `${x.v.name}${rig.company.staff.includes(i) ? ' · yours' : ''}`, trips: x.trips, sen: x.earned })))];
  document.getElementById('rank-list')!.replaceChildren(...rows.sort((a, b) => b.sen - a.sen).map((r, i) => {
    const row = document.createElement('div');
    row.className = 'race-card';
    const [name, trips, sen] = [document.createElement('b'), document.createElement('span'), document.createElement('strong')];
    name.textContent = `${i + 1}. ${r.name}`;
    trips.textContent = `${r.trips} trip${r.trips === 1 ? '' : 's'}`;
    sen.textContent = bnd(r.sen);
    row.append(name, trips, sen);
    return row;
  }));
}
/** The plot looked at on the village's page, and whether a finger is down there: not to be painted anew under it. */
let plot = 0;
let tapping = false;
/** The village beside his house, and the boatmen who live in it (shared/kampong.ts). */
function paintVillage(): void {
  const c = rig.company;
  const now = Date.now();
  const page = document.getElementById('village')!;
  const act = (label: string, onclick: () => void, off = false, className = '') => el('button', { type: 'button', disabled: off, onclick, className }, label);
  const card = (title: string, about: string, ...more: Node[]) => el('div', { className: 'race-card' }, el('b', {}, title), el('span', {}, about), ...more);
  const changed = () => {
    saveCareer();
    showKampong();
    paintVillage();
  };
  const spend = (sen: number, then: () => void) => () => {
    if (!pay(sen)) return;
    then();
    changed();
  };
  const [sen, rate] = [takings(c, now), hourly(c)];
  const what = c.plots[plot];
  const beds = roomFor(c);
  const plan = (side: number) => el('div', { className: 'plots' }, ...c.plots.flatMap((k, i) => (i % 2 === side ? [
    el('button', { type: 'button', className: k ? 'plot built' : 'plot', ariaPressed: String(plot === i), ariaLabel: `Plot ${i + 1}: ${k ? BUILDINGS[k].name : 'empty'}`, onclick: () => {
      plot = i;
      paintVillage();
    } }, k ? BUILDINGS[k].icon : '+'),
  ] : [])));
  const colours = (label: string, all: string[], key: 'wall' | 'roof') => el('div', { className: 'paints' }, el('span', {}, label), ...all.map((v, i) => {
    const b = el('button', { type: 'button', ariaLabel: `${label} ${i + 1}`, ariaPressed: String(c[key] === v), onclick: () => {
      c[key] = v;
      changed();
    } });
    b.style.background = v;
    return b;
  }));
  page.onpointerdown = () => { tapping = true; };
  page.onpointerup = page.onpointercancel = page.onpointerleave = () => { tapping = false; };
  page.replaceChildren(
    ...(net ? [el('p', { className: 'hint' }, 'Your village is there when you play alone.')] : []),
    el('div', { className: 'till' }, el('span', {}, 'In the till'), el('strong', {}, bnd(sen)), el('small', {}, `${rate ? `Buildings earn ${bnd(rate)} an hour, also while you are away, for ${TILL_HOURS} hours` : 'Buildings and boatmen fill it for you'}`), act('Collect', () => {
      game.score += collect(c, Date.now());
      changed();
    }, !sen)),
    el('h3', {}, 'Plots'),
    el('div', { className: 'plan' }, plan(0), el('div', { className: 'street' }, '🏠 your house'), plan(1)),
    ...(what
      ? [card(`${BUILDINGS[what].icon} ${BUILDINGS[what].name}`, what === 'house' ? 'Home of one of your boatmen' : BUILDINGS[what].hour ? `${bnd(BUILDINGS[what].hour)} an hour` : BUILDINGS[what].about, act(`Sell ${bnd(worthOf(c, plot))}`, () => {
        const back = takeDown(c, plot, Date.now());
        game.score += back;
        if (back) changed();
      }, what === 'house' && beds < 1, 'ghost')),
      ...(what === 'house' && beds < 1 ? [el('p', { className: 'hint' }, 'Someone lives here. Let a boatman go before you sell it.')] : [])]
      : BUILDING_KEYS.map((k) => {
        const [price, no] = [priceOf(c, k), whyNot(c, k)];
        return card(`${BUILDINGS[k].icon} ${BUILDINGS[k].name}`, `${BUILDINGS[k].about}${BUILDINGS[k].hour ? ` · ${bnd(BUILDINGS[k].hour)} an hour` : ''}`, act(no || bnd(price), spend(price, () => void construct(c, plot, k, Date.now())), !!no || game.score < price));
      })),
    el('h3', {}, 'Boatmen'),
    el('p', { className: 'hint' }, `${c.staff.length ? `${c.staff.length} of ${countOf(c, 'house')} house${countOf(c, 'house') === 1 ? '' : 's'} lived in. ` : ''}Each needs a house in your village. ${Math.round(CUT * 100)}% of every fare they take goes into your till while you play.`),
    ...traffic.taxis.map((x, i) => {
      const mine = c.staff.includes(i);
      return card(`${mine ? '✓ ' : ''}${x.v.name}`, `${x.pace > 11 ? 'Fast' : x.pace > 9.8 ? 'Quick' : 'Steady'} · ${x.trips} trip${x.trips === 1 ? '' : 's'}, ${bnd(x.earned)} today`, mine ? act('Let go', () => {
        c.staff.splice(c.staff.indexOf(i), 1);
        changed();
      }, false, 'ghost') : act(beds < 1 ? 'Needs a house' : `Hire ${bnd(SIGNING[i])}`, spend(SIGNING[i], () => void hire(c, i)), beds < 1 || game.score < SIGNING[i]));
    }),
    el('h3', {}, 'Its look'),
    colours('Walls', WALLS, 'wall'),
    colours('Roofs', ROOF_PAINTS, 'roof'),
    el('div', { className: 'pair' },
      act(c.drawing ? '✏️ Change the design' : '✏️ Draw a design, or use a picture', () => openPad(c.drawing, '#f7eed8', (d) => {
        c.drawing = d;
        changed();
      })),
      ...(rig.style.drawing && rig.style.drawing !== c.drawing ? [act('🛶 Use the one on my boat', () => {
        c.drawing = rig.style.drawing;
        changed();
      })] : [])),
    ...(c.drawing ? [el('div', { className: 'marks' }, ...(Object.keys(SIGNS) as SignKey[]).map((k) => el('button', { type: 'button', className: 'ghost', ariaPressed: String(c.marks.includes(k)), onclick: () => {
      c.marks = c.marks.includes(k) ? c.marks.filter((m) => m !== k) : [...c.marks, k];
      changed();
    } }, `${c.marks.includes(k) ? '✓ ' : ''}${SIGNS[k]}`)))] : []),
    el('p', { className: 'hint' }, 'Your design also flies on the boats of your boatmen. The mosque keeps its own look.'),
  );
}
/** The berangan app: join or leave their cashless payment, and what has come in through it. */
function paintBerangan(): void {
  const w = rig.berangan;
  const join = (on: boolean) => () => {
    w.joined = game.cashless = on;
    saveCareer();
    paintBerangan();
  };
  const share = `${FEE * 100}%`;
  const riding = [...game.aboard, ...game.moving.filter((c) => c.phase === 'boarding'), ...game.overboard].some((c) => c.cashless);
  document.getElementById('berangan')!.replaceChildren(
    el('div', { className: 'berangan-card' },
      el('b', {}, 'berangan', el('i', { ariaHidden: 'true' }, '🍌')),
      ...(w.joined || w.rides
        ? [el('span', {}, 'Received, after fees'), el('strong', {}, bnd(w.sen - w.fees)), el('small', {}, `${w.rides} ride${w.rides === 1 ? '' : 's'} · ${bnd(w.fees)} in fees`)]
        : [el('span', {}, 'Take fares without cash')])),
    w.joined
      ? el('p', { className: 'hint' }, `✓ You take berangan. ${share} of each fare paid with it goes to berangan; cash fares are all yours.`)
      : el('p', { className: 'hint' }, `Some customers carry no cash, tourists most of all, and will not board without berangan. Joining is free. berangan keeps ${share} of each fare paid with it.`),
    ...(w.joined ? [] : [el('button', { type: 'button', className: 'berangan-join', onclick: join(true) }, 'Join berangan')]),
    ...(w.log.length || w.joined ? [el('h3', {}, 'Transactions')] : []),
    ...(w.log.length ? [] : w.joined ? [el('p', { className: 'hint' }, 'None yet. Look for 🍌 beside a fare.')] : []),
    ...w.log.map((p) => el('div', { className: 'race-card' },
      el('b', {}, docks[p.to]?.name ?? 'A ride'),
      el('span', {}, `${p.to === p.from ? 'Tour' : `From ${docks[p.from]?.name ?? 'the river'}`} · ${new Date(p.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`),
      el('strong', {}, `+${bnd(p.sen - p.fee)}`),
      el('small', {}, `fee ${bnd(p.fee)}`))),
    ...(w.joined ? [el('button', { type: 'button', className: 'ghost', disabled: riding, onclick: join(false) }, riding ? 'Leave: not with a berangan passenger aboard' : 'Leave berangan')] : []),
    el('p', { className: 'hint' }, 'berangan is made up for this game.'));
}
/** Work: what he is, the services he can train for, his permits, and goods to be carried. */
function paintWork(): void {
  const { certified, permits, done } = rig.papers;
  const now = onDutyAs() ?? 'taxi';
  const act = (label: string, onclick: () => void, off = false) => el('button', { type: 'button', disabled: off, onclick }, label);
  const card = (title: string, about: string, ...more: Node[]) => el('div', { className: 'race-card' }, el('b', {}, title), el('span', {}, about), ...more);
  const jobCard = (job: 'taxi' | Duty) => {
    const why = jobBlocked(job);
    if (job === 'taxi') return card('🛶 Water taxi', 'Passengers, tours and goods, in your own boat', now === 'taxi' ? el('strong', {}, '✓ Now') : act('Change', () => changeJob('taxi')));
    const { icon, name: label, tasks, price } = CAREERS[job];
    const s = SERVICES.find((v) => v.kind === job)!;
    if (certified.includes(job)) return card(`${icon} ${label}`, `🎓 Certified · ${done[job]} task${done[job] === 1 ? '' : 's'} done${why ? `. ${why}` : ''}`, now === job ? el('strong', {}, '✓ Now') : act('Change', () => changeJob(job), !!why));
    return card(`${icon} ${label}`, `${tasks}. Training ${bnd(price)}, at the station`, act('Guide me', () => guideTo(s.name, ...alongside(s))));
  };
  const permitCard = (k: Permit) => {
    const { name: label, icon, about, price, days } = PERMITS[k];
    const valid = holds(rig.papers, k, Date.now());
    return card(`${icon} ${label}`, `${valid ? `✓ Until ${new Date(permits[k]!).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : `Needed ${about}`} · ${days === 365 ? 'a year' : `${days} days`}`, act(`${valid ? 'Renew' : 'Buy'} ${bnd(price)}`, () => {
      if (!pay(price)) return;
      renew(rig.papers, k, Date.now());
      saveCareer();
      paintWork();
    }, game.score < price));
  };
  document.getElementById('work')!.replaceChildren(
    el('p', { className: 'hint' }, `${purseNote()}.`),
    jobCard('taxi'),
    card('🍱 Food delivery', `${rig.papers.food.on ? '🟢 Open for orders' : 'Bring hot meals from the city to the villages, in your own boat'} · ${starsOf(rig.papers.food.stars)}`, act(rig.papers.food.on ? 'Open' : 'Start', () => openPhone('food'))),
    ...DUTIES.map(jobCard),
    el('h3', {}, 'Permits'),
    ...(Object.keys(PERMITS) as Permit[]).map(permitCard),
    el('p', { className: 'hint' }, licensed() ? '💬 Visitors now write to you to book a tour. You can say no.' : 'With the tourist licence and insurance, visitors write to you to book tours. Without them the police may fine you.'),
    ...(net || now !== 'taxi' ? [] : [
      el('h3', {}, 'Goods to carry'),
      el('p', { className: 'hint' }, `Your boat takes ${holdIn(rig) + seatsIn(rig)} spaces${holdIn(rig) ? `, ${holdIn(rig)} of them in the hold` : ''}. For bulk loads fit a hold at a workshop, or buy the cargo boat.`),
      ...[...quayside].filter((l) => GOODS[l.good].seats <= holdIn(rig) + seatsIn(rig)).sort((a, b) => b.sen - a.sen).slice(0, 5).map((l) => card(`${GOODS[l.good].name}`, `${docks[l.from].name} to ${docks[l.to].name} · ${bnd(haulage(l))} · ${GOODS[l.good].seats} spaces · ${GOODS[l.good].trade ? 'trade, needs the cargo licence' : 'household'}`, act('Guide me', () => guideTo(docks[l.from].name, berthPoint(docks[l.from])[0], berthPoint(docks[l.from])[2])))),
    ]));
}
document.getElementById('race-quit')?.addEventListener('click', () => {
  endRace();
  paintRaces();
});

// The shows of New Year's Eve (shared/shows.ts): by the real clock, or when Mama puts one on.
const shows = makeShows(scene, (wait, loud, crackle) => { if (audio && !muted) boom(audio.ctx, wait, loud, crackle); });
var asked: { kind: ShowKind; from: number } | null; // `var`: the clock above asks before this line has run
/** He asked for it: show him where it is. */
let turnTo = false;
let drawing = '';
let showWas: ShowKind | null = null;
const stage = { x: 0, z: 0 };
function showing(): { kind: ShowKind; at: number } | null {
  if (asked && Date.now() - asked.from >= SHOW_FOR * 1000) asked = null;
  return asked ? { kind: asked.kind, at: (Date.now() - asked.from) / 1000 } : showAt(new Date());
}
function drawShow(dt: number): void {
  const on = showing();
  const [x, z] = [camera.position.x, camera.position.z];
  if ((on?.kind ?? null) !== showWas) {
    showWas = on?.kind ?? null;
    skyBtn.hidden = !on;
    skyBtn.textContent = on?.kind === 'drones' ? '🛸' : '🎆';
    if (on) {
      // Over the part of Kampong Ayer that is neither overhead nor too far off to see.
      const off = (d: (typeof docks)[number]) => Math.abs(Math.hypot(d.pos[0] - x, d.pos[2] - z) - 200);
      const over = docks.filter((d) => d.name.startsWith('Kg ')).sort((a, b) => off(a) - off(b))[0];
      [stage.x, stage.z] = [over.pos[0], over.pos[2]];
      say(on.kind === 'drones' ? `🛸 Look up: drones over ${over.name}!` : '🎆 Happy New Year! Selamat Tahun Baru!', 7);
    }
    paintTime(); // night falls for it
  }
  const was = drawing;
  drawing = shows.draw(on?.kind ?? null, on?.at ?? 0, stage.x, stage.z, camera, dt, renderer.domElement.height);
  if (turnTo && on) faceShow();
  turnTo = false;
  if (drawing && drawing !== was && orbit.pitch < 0) say(drawing, 4); // its name, for whoever is looking up
}
/** Turn the view to the show, or back to the boat. From there it is his to drag. */
function faceShow(): void {
  if (orbit.pitch < 0 && !turnTo) return void Object.assign(orbit, { yaw: 0, pitch: orbitControl.home.pitch });
  const { x, y, z } = shows.middle;
  orbit.yaw = Math.atan2(x - eyeAt.x, z - eyeAt.z) - camHeading;
  orbit.pitch = -Math.atan2(y * 0.85, Math.hypot(x - eyeAt.x, z - eyeAt.z));
}
const skyBtn = document.getElementById('sky-btn')!;
skyBtn.addEventListener('click', () => {
  faceShow();
  canvas.focus();
});

// Time of day: the clock on this device, unless the player picks an hour. Remembered.
const HOUR_KEY = 'water-taxi:hour';
const storedHour = localStorage.getItem(HOUR_KEY);
let fixedHour: number | null = storedHour === null || !Number.isFinite(Number(storedHour)) ? null : Math.min(24, Math.max(0, Number(storedHour)));
const hourNow = () => {
  const d = new Date();
  return atNight || (showing() && skyAt(fixedHour ?? d.getHours()).day > 0) ? 21 : fixedHour ?? d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
};
const hourSlider = document.getElementById('time-slider') as HTMLInputElement;
/** The same choice of weather under Settings and under Time. */
const weatherBtns = [...document.querySelectorAll('.weathers')].flatMap((box) => (['auto', ...WEATHER_KEYS] as const).map((k) => {
  const b = el('button', { type: 'button', onclick: () => pickWeather(k) });
  box.append(b);
  return { k, b };
}));
function paintWeather(): void {
  for (const { k, b } of weatherBtns) {
    b.textContent = k === 'auto' ? 'Changing' : WEATHERS[k].name;
    b.classList.toggle('ghost', k !== weatherMode);
    b.setAttribute('aria-pressed', String(k === weatherMode));
  }
  for (const e of document.querySelectorAll('.weather-now')) e.textContent = weatherMode === 'auto' ? `Changes by itself. Now: ${WEATHERS[weather].name}` : `Always ${WEATHERS[weatherMode].name}`;
}
function pickWeather(k: typeof weatherMode): void {
  weatherMode = k;
  localStorage.setItem(WEATHER_KEY, k);
  if (k !== 'auto') weather = k;
  paintWeather();
}
function paintTime(): void {
  // Night fares go by the real clock, whatever hour the river is showing.
  const real = new Date();
  game.night = isNight(real.getHours() + real.getMinutes() / 60);
  const h = hourNow();
  setHour(h);
  const text = `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  for (const e of document.querySelectorAll('.game-clock')) e.textContent = text;
  document.getElementById('phone-date')!.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('time-mode')!.textContent = fixedHour === null ? 'Following the real time' : 'Held at the hour you picked';
  document.getElementById('time-real')!.classList.toggle('ghost', fixedHour !== null);
  hourSlider.value = String(h);
  paintWeather();
}
function pickHour(h: number | null): void {
  fixedHour = h;
  if (h === null) localStorage.removeItem(HOUR_KEY);
  else localStorage.setItem(HOUR_KEY, String(h));
  paintTime();
}
hourSlider.addEventListener('input', () => pickHour(Number(hourSlider.value)));
document.getElementById('time-real')?.addEventListener('click', () => pickHour(null));
for (const b of phone.querySelectorAll<HTMLElement>('[data-hour]')) b.addEventListener('click', () => pickHour(Number(b.dataset.hour)));
paintTime();
setInterval(paintTime, 15_000);

settingsSave?.addEventListener('click', () => {
  applyName(settingsName?.value ?? '');
  openPhone(null);
});
settingsName?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    applyName(settingsName.value);
    openPhone(null);
  }
});

// Backup: progress out as a code, and in again on another phone, or in the installed app (client/keep.ts).
const keepCode = document.getElementById('keep-code') as HTMLInputElement;
const keepLoad = document.getElementById('keep-load')!;
/** The code the player has been told would replace what is here. */
let agreed = '';
function keepSay(text: string): void {
  document.getElementById('keep-said')!.textContent = text;
  keepLoad.textContent = keepCode.value ? 'Load' : 'Paste';
  agreed = '';
}
keepCode.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // typing is not driving
keepCode.addEventListener('input', () => keepSay(''));
async function copyProgress(): Promise<boolean> {
  const code = packSave({ name: myName, money: game.score, rig: ownRig(), best: bestTimes });
  try {
    await navigator.clipboard.writeText(code);
    keepSay('✓ Copied. Paste it in the other game, or keep it in a message to yourself.');
    return true;
  } catch {
    openPhone('keep');
    keepCode.value = code;
    keepCode.select();
    keepSay('Could not copy by itself: copy the text in the box.');
    return false;
  }
}
document.getElementById('keep-copy')!.addEventListener('click', () => void copyProgress());
keepLoad.addEventListener('click', async () => {
  if (!keepCode.value) {
    keepCode.value = (await navigator.clipboard?.readText?.().catch(() => '')) ?? ''; // none inside some apps
    if (!keepCode.value) {
      keepCode.focus();
      return keepSay('Hold your finger on the box and choose Paste.');
    }
  }
  const s = readSave(keepCode.value);
  if (!s) return keepSay('That is not a whole progress code. Copy it again and paste all of it.');
  const boats = (r: typeof rig) => r.owned.filter((k) => k in HULLS).length;
  const sum = (money: number, r: typeof rig) => `${bnd(money)} and ${boats(r)} boat${boats(r) > 1 ? 's' : ''}`;
  if (agreed !== keepCode.value) {
    keepSay(`This replaces what is here (${sum(game.score, rig)}) with ${sum(s.money, s.rig)}. Tap again to do it.`);
    keepLoad.textContent = 'Replace';
    agreed = keepCode.value;
    return;
  }
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(s.best));
    if (s.name) localStorage.setItem(NAME_KEY, s.name);
    localStorage.setItem(CAREER_KEY, JSON.stringify({ rig: s.rig, money: s.money })); // not ours any more: this page stops saving
    location.reload();
  } catch {
    keepSay('This browser would not save it. Is it in private mode, or out of space?');
  }
});

// Reset position: back home, off the jetty.
const resetPosBtn = document.getElementById('settings-reset-pos');
resetPosBtn?.addEventListener('click', () => {
  if (ashore) castOff();
  place(HOME_GATE);
  camHeading = HOME_GATE.yaw;
  openPhone(null);
});

document.getElementById('settings-reset-rot')?.addEventListener('click', () => {
  levelBoat();
  openPhone(null);
});

// The map: M, or a tap on the minimap, opens it on the phone; a tap on it marks a waypoint.
const toggleMap = () => openPhone(phonePage === 'map' ? null : 'map');
mini?.addEventListener('click', toggleMap);
const fullBtn = document.getElementById('map-full')!;
fullBtn.addEventListener('click', () => {
  fullBtn.setAttribute('aria-pressed', String(phone.classList.toggle('spread')));
  redraw();
});
const redraw = () => { mapDrawn = 0; };
if (bigCanvas) handleMap(bigCanvas, (e) => mapPoint(e), markMap, redraw);
for (const [id, act] of [['map-in', () => zoomAt(1.7)], ['map-out', () => zoomAt(1 / 1.7)], ['map-me', () => lookAt(...self(), Math.max(view.zoom, 5))], ['map-whole', () => lookAt(WHOLE.x, WHOLE.z, 1)]] as const) document.getElementById(id)!.addEventListener('click', () => {
  act();
  redraw();
});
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

const lockBtn = document.getElementById('settings-lock')!;
const paintLock = () => { lockBtn.textContent = `View at the helm: ${viewLocked ? 'locked' : 'drag to turn'}`; };
paintLock();
lockBtn.addEventListener('click', () => {
  viewLocked = !viewLocked;
  localStorage.setItem(LOCK_KEY, viewLocked ? '1' : '0');
  paintLock();
});

// Visits are counted by Cloudflare Web Analytics, in the published game only (VITE_ANALYTICS, its public token).
const COUNT_KEY = 'water-taxi:count';
const ANALYTICS: string = import.meta.env.VITE_ANALYTICS ?? '';
const countBtn = document.getElementById('settings-count')!;
const countMe = () => localStorage.getItem(COUNT_KEY) !== '0';
countBtn.hidden = !ANALYTICS;
countBtn.textContent = `Anonymous visitor count: ${countMe() ? 'on' : 'off'}`;
countBtn.addEventListener('click', () => {
  localStorage.setItem(COUNT_KEY, countMe() ? '0' : '1');
  location.reload(); // the script cannot be taken out of a running page
});
if (ANALYTICS && countMe() && !navigator.webdriver) { // a browser run by a script is a test, not a visitor
  const beacon = document.createElement('script');
  beacon.type = 'module';
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.dataset.cfBeacon = JSON.stringify({ token: ANALYTICS });
  document.head.append(beacon);
}

// Arcade: more customers, who get in by themselves, and a boat that lies still at the stairs. Alone on the river only.
const ARCADE_KEY = 'water-taxi:arcade';
var arcade = localStorage.getItem(ARCADE_KEY) === '1';
const arcadeBtn = document.getElementById('settings-arcade')!;
const paintArcade = () => { arcadeBtn.textContent = `Mode: ${arcade ? '🕹️ arcade' : '⚓ simulation'}`; };
paintArcade();
arcadeBtn.addEventListener('click', () => {
  arcade = !arcade;
  localStorage.setItem(ARCADE_KEY, arcade ? '1' : '0');
  if (arcade) game.spawnAt = game.spawnAt.map((at) => Math.min(at, t + Math.random() * 6)); // no waiting for what the slower clock had in store
  paintArcade();
});

// Calmer water, on a river nobody shares: online everyone's boat rides the same waves.
const CALM_KEY = 'water-taxi:calm';
let calmWater = localStorage.getItem(CALM_KEY) === '1';
const wavesBtn = document.getElementById('settings-waves')!;
/** Light water costs a slow device much less, in the physics and on screen; `auto` is light with the lightest picture. */
const WATER = ['auto', 'full', 'light'];
const WATER_KEY = 'water-taxi:water';
let waterMode = Math.max(0, WATER.indexOf(localStorage.getItem(WATER_KEY) ?? ''));
let lightWater = false;
const waterBtn = document.getElementById('settings-water')!;
waterBtn.addEventListener('click', () => {
  waterMode = (waterMode + 1) % WATER.length;
  localStorage.setItem(WATER_KEY, WATER[waterMode]);
  paintWaves();
});
function paintWaves(): void {
  const share = seaShare();
  // Online the host moves every boat, so its waves stay as they are and only the drawing is spared.
  lightWater = WATER[waterMode] === 'light' || (WATER[waterMode] === 'auto' && isLight());
  setSea(share, lightWater && !net);
  setSwell(share);
  setLightWater(lightWater, !net);
  waterBtn.textContent = `Water: ${WATER[waterMode]}`;
  wavesBtn.textContent = `Waves: ${calmWater ? (net ? 'calm when you play alone' : 'calm') : 'normal'}`;
}
paintWaves();
wavesBtn.addEventListener('click', () => {
  calmWater = !calmWater;
  localStorage.setItem(CALM_KEY, calmWater ? '1' : '0');
  paintWaves();
});

// Multiplayer switch, shown only when this build has a server. The choice is remembered.
const ONLINE_KEY = 'water-taxi:online';
const onlineBtn = document.getElementById('settings-online');
/** Whether `net` is a friends' room rather than the server. */
let inRoom = false;
/** Whether that room is ours. */
let hosting = false;
/** Leave whatever we are on, and go on with `start` (null = offline). */
function switchNet(start: (() => Net) | null): void {
  if (start && ashore) castOff();
  savePose(); // the server places the boat from the saved pose, so it stays put
  net?.dispose();
  setConnected(false);
  inRoom = false;
  hosting = false;
  if (start) {
    endRace();
    traffic.tow = null;
  }
  net = start?.() ?? null;
  showKampong();
  paintWaves();
}
function setOnline(on: boolean): void {
  switchNet(on ? () => connect(netHandlers) : null);
  roomCode = friendsNote = '';
  paintFriends();
  if (onlineBtn) onlineBtn.textContent = `Multiplayer: ${on ? 'on' : 'off'}`;
}
if (SERVER && onlineBtn) {
  onlineBtn.hidden = false;
  onlineBtn.addEventListener('click', () => {
    const on = !net || inRoom;
    localStorage.setItem(ONLINE_KEY, on ? '1' : '0');
    setOnline(on);
  });
}

// Friends: a room without a server (client/peer.ts). An invitation is this page with ?room=CODE.
const friends = (id: string) => document.getElementById(`friends-${id}`)!;
const codeInput = friends('code') as HTMLInputElement;
/** The room this tab had open: a phone may throw the page away while the code is being sent. */
const ROOM_KEY = 'water-taxi:room';
const reopened = readCode(sessionStorage.getItem(ROOM_KEY) ?? '');
const invited = readCode(new URLSearchParams(location.search).get('room') ?? '');
let roomCode = '';
let friendsNote = '';
const raceCourse = friends('course') as HTMLSelectElement;
raceCourse.replaceChildren(...COURSES.map((c, i) => el('option', { value: String(i), textContent: c.name })));
/** The host calls everyone in the room to the course picked. */
function callRace(): void {
  const why = raceBlocked();
  if (why) return say(why, 4);
  net?.sendRace(Number(raceCourse.value));
  openPhone(null);
}
friends('start').addEventListener('click', callRace);
function paintFriends(): void {
  const others = [...names].filter(([id]) => id !== myId).map(([, name]) => name);
  friends('race').hidden = !roomCode;
  friends('pick').hidden = !hosting;
  friends('who').textContent = `${others.length ? `Here: you, ${others.join(', ')}.` : 'Nobody else is here yet.'} ${hosting ? '' : 'Whoever opened the room can start a race.'}`;
  friends('out').hidden = inRoom;
  friends('in').hidden = !inRoom;
  friends('invite').hidden = !roomCode;
  friends('room').textContent = roomCode;
  friends('leave').textContent = roomCode ? 'Leave the room' : 'Cancel';
  friends('note').textContent = friendsNote || (inRoom ? (roomCode ? (hosting ? 'Tell your friends this code, or send them the link. Then come back and keep the game on your screen: it is how they get in.' : 'You are in your friend\'s room.') : hosting ? 'Opening a room…' : 'Looking for your friend… They must have the game open on their screen. This can take a minute.') : 'Share the river with friends. One of you opens a room, the others join with its code.');
}
function leaveRoom(why = ''): void {
  sessionStorage.removeItem(ROOM_KEY);
  setOnline(false);
  friendsNote = why;
  paintFriends();
  history.replaceState(null, '', location.pathname); // so a reload does not go back in
}
function enterRoom(open: (h: RoomHandlers) => Net, mine = open === hostRoom): void {
  setOnline(false);
  const end = (why: string) => {
    leaveRoom(why);
    say(why, 6);
  };
  switchNet(() => open({
    ...netHandlers,
    onBusy: () => end('That room is full.'),
    onEnd: end,
    onOpen: (code) => {
      roomCode = code;
      if (mine) sessionStorage.setItem(ROOM_KEY, code);
      paintFriends();
    },
  }));
  inRoom = true;
  hosting = mine;
  paintFriends();
}
friends('host').addEventListener('click', () => enterRoom(hostRoom));
friends('leave').addEventListener('click', () => leaveRoom());
friends('join').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = readCode(codeInput.value);
  if (code) enterRoom((h) => joinRoom(code, h));
  else {
    friendsNote = 'A room code is 5 letters and numbers.';
    paintFriends();
  }
});
friends('invite').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${roomCode}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Water taxi', text: `Join my river, room ${roomCode}`, url });
    else {
      await navigator.clipboard.writeText(url);
      friendsNote = 'Link copied. Paste it to your friends.';
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') friendsNote = `Could not share the link. Give them the code instead.`;
  }
  paintFriends();
});
if (reopened) enterRoom((h) => hostRoom(h, reopened), true);
else if (invited) {
  codeInput.value = invited;
  enterRoom((h) => joinRoom(invited, h));
} else if (SERVER && localStorage.getItem(ONLINE_KEY) === '1') setOnline(true);
else paintFriends();

// Graphics: auto, high (realistic), medium or low, remembered.
const GFX_KEY = 'water-taxi:graphics';
const GFX: Graphics[] = ['auto', 'high', 'medium', 'low'];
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

// Engine sound: a filtered sawtooth following throttle and speed, plus water
// wash. The AudioContext starts inside a gesture (autoplay policy) and sleeps
// while the tab is hidden. ponytail: synthesised, no assets; upgrade = recorded loop.
const MUTE_KEY = 'water-taxi-muted';
let muted = localStorage.getItem(MUTE_KEY) === '1';
let audio: { ctx: AudioContext; osc: OscillatorNode; gain: GainNode; wash: GainNode; filter: BiquadFilterNode; radio: ReturnType<typeof makeRadio>; siren: ReturnType<typeof makeSiren> } | null = null;
const muteBtn = document.getElementById('settings-mute');
const paintMute = () => {
  if (muteBtn) muteBtn.textContent = `Sound: ${muted ? 'off' : 'on'}`;
};
paintMute();
function startAudio(): void {
  if (muted) return;
  if (audio) {
    if (audio.ctx.state !== 'running') void audio.ctx.resume();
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
  audio = { ctx, osc, gain, wash, filter, radio: makeRadio(ctx), siren: makeSiren(ctx) };
}
/** A bump against the hull. */
function thud(force: number): void {
  if (!audio) return;
  const { ctx } = audio;
  const [o, g] = [ctx.createOscillator(), ctx.createGain()];
  o.type = 'triangle';
  o.frequency.setValueAtTime(110, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.25);
  g.gain.setValueAtTime(Math.min(0.5, 0.1 + force * 0.05), ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.32);
}
/** The rod's small noises: [from Hz, to Hz, seconds, how loud]. */
const NOISES = { click: [1900, 1500, 0.025, 0.05], plop: [420, 130, 0.16, 0.3], nibble: [640, 520, 0.07, 0.14], bite: [700, 180, 0.3, 0.35], snap: [2600, 300, 0.09, 0.4], win: [520, 1040, 0.42, 0.2], cluck: [900, 520, 0.09, 0.16], squawk: [620, 1500, 0.3, 0.3], drum: [170, 62, 0.2, 0.5], ring: [880, 1180, 0.5, 0.22] } as const;
function noise(what: keyof typeof NOISES): void {
  if (!audio || muted) return;
  const { ctx } = audio;
  const [a, b, long, loud] = NOISES[what];
  const [o, g] = [ctx.createOscillator(), ctx.createGain()];
  o.type = 'triangle';
  o.frequency.setValueAtTime(a, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(b, ctx.currentTime + long);
  g.gain.setValueAtTime(loud, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + long);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + long + 0.02);
}
function updateAudio(throttle: number, speed: number): void {
  if (!audio) return;
  if (flight) [throttle, speed] = [flight.landing ? 0.3 : 0.8, speed * 0.6];
  const now = audio.ctx.currentTime;
  const load = Math.min(1, Math.abs(throttle));
  // A jet ski sings higher, and races when her jet is out of the water.
  audio.osc.frequency.setTargetAtTime((38 + load * 22 + speed * 3) * (HULLS[rig.boat].jet ? (boat.air ? 2.3 : 1.7) : HULLS[rig.boat].wings ? 1.4 : 1), now, 0.1);
  audio.filter.frequency.setTargetAtTime(250 + speed * 60 + load * 200, now, 0.1);
  audio.gain.gain.setTargetAtTime(ashore || bird || fishing.on || HULLS[rig.boat].paddled ? 0 : 0.05 + load * 0.07, now, 0.1);
  audio.wash.gain.setTargetAtTime(Math.min(0.12, speed * 0.012) + air.rain * 0.09 + air.wind * 0.02, now, 0.2);
  audio.siren.play(siren && !bird && !ashore ? 1 : 0);
  audio.radio.play(rig.style.props.includes('speaker') ? TUNES[tune] ?? null : null);
}
// The horn, and the speaker's button once there is a speaker: each tap is the next tune, then off.
const TUNE_KEY = 'water-taxi:tune';
let tune = Math.min(TUNES.length, Math.max(0, Math.floor(Number(localStorage.getItem(TUNE_KEY)) || 0)));
const tuneBtn = document.getElementById('tune-btn')!;
const hornBtn = document.getElementById('horn-btn')!;
function horn(): void {
  startAudio();
  if (bird?.swim) return ngap();
  if (bird || ashore) return;
  hornAt = t;
  if (serving()) return setSiren(!siren);
  if (audio && !muted) honk(audio.ctx);
}
function nextTune(): void {
  if (tuneBtn.hidden) return;
  tune = (tune + 1) % (TUNES.length + 1);
  localStorage.setItem(TUNE_KEY, String(tune));
  say(TUNES[tune] ? `🎵 ${TUNES[tune].name}${muted ? ' (sound is off in Settings)' : ''}` : 'Speaker off');
}
// The anchor: down from a slow boat, up by itself as soon as she is given throttle.
let anchored = false;
const anchorBtn = document.getElementById('anchor-btn')!;
function setAnchor(down: boolean): void {
  anchored = down;
  anchorBtn.setAttribute('aria-pressed', String(down));
}
function dropAnchor(): void {
  if (!anchored && horizontalSpeed(boat) > 2.5) return say('Slow down first', 3);
  setAnchor(!anchored);
  say(anchored ? '⚓ Anchor down. Give throttle to go' : '⚓ Anchor up', 3);
}
anchorBtn.addEventListener('click', () => {
  dropAnchor();
  canvas.focus();
});
hornBtn.addEventListener('pointerdown', horn);
tuneBtn.addEventListener('click', nextTune);
muteBtn?.addEventListener('click', () => {
  muted = !muted;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  paintMute();
  if (muted) void audio?.ctx.suspend();
  else startAudio();
});
// Safari lets a finger start sound only as it lifts.
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) addEventListener(ev, startAudio, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => {
  if (!audio) return;
  if (document.hidden) void audio.ctx.suspend();
  else if (!muted) void audio.ctx.resume();
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (fishing.on && !phonePage) stopFishing();
    if (shoot && !phonePage) endShoot();
    if (snaring) goOut();
    if (scope) toggleScope(false);
    if (hosing) setHosing(false);
    if (climb && !phonePage) slideDown(climb);
    openPhone(null);
  }
  else if (promptOpen || document.activeElement?.tagName === 'INPUT') return;
  else if (e.code === 'KeyH' && !e.repeat) horn();
  else if (e.code === 'KeyL' && !e.repeat && serving() && !bird && !ashore) lampSwitch.act();
  else if (bird?.swim && (e.code === 'Space' || e.code === 'KeyJ')) {
    e.preventDefault();
    if (!e.repeat) (e.code === 'KeyJ' ? submerge : ngap)();
  } else if (e.code === 'KeyJ' && !e.repeat && fireman && !bird && !ashore) setHosing(!hosing);
  else if (e.code === 'KeyJ' && !e.repeat && rescuer && !bird && !ashore) workRope();
  else if (e.code === 'KeyO' && !e.repeat && police) toggleScope();
  else if (e.code === 'KeyT' && !e.repeat && HULLS[rig.boat].wings) toggleFlight();
  else if (e.code === 'KeyN' && !e.repeat) nextTune();
  else if (e.code === 'KeyV' && !e.repeat) toggleEyes();
  else if (e.code === 'KeyB' && !e.repeat && !anchorBtn.hidden) dropAnchor();
  else if (crew && ['Space', 'Enter', 'KeyW', 'ArrowUp', 'KeyJ', 'KeyK'].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) beatDrum();
  } else if (crew && (e.code === 'KeyQ' || e.code === 'KeyE')) changePace(e.code === 'KeyE' ? 1 : -1);
  else if (e.code === 'KeyF' && !e.repeat) toggleFishing();
  else if (e.code === 'Space' && (shoot || snaring)) {
    e.preventDefault();
    if (!e.repeat) shutter();
  } else if (e.code === 'Space' && fishing.on) {
    e.preventDefault(); // or it presses whichever button was last tapped
    if (!e.repeat && !caught) fishing.press(true);
  } else if (e.code === 'Space' && canJump()) {
    e.preventDefault();
    if (!e.repeat) jumpNow();
  } else if (e.code === 'KeyM') toggleMap();
  else if (e.code === 'KeyP') pickUp();
});

addEventListener('keyup', (e) => { if (e.code === 'Space') fishing.press(false); });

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

function resize() {
  resizeOcean(innerWidth, innerHeight);
  frameYard();
}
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
    fastForward(sec: number, throttle = 0, steer = 0) {
      for (let i = 0; i < sec / STEP; i++) tick(helm(throttle, steer));
    },
    look(eye: [number, number, number] | null, at: [number, number, number] = [0, 0, 0]) {
      devEye = eye && [eye, at];
    },
    renderer,
    scene,
    startRace: (i: number) => startRace(COURSES[i]),
    race: () => race,
    roomRace: () => roomRace,
    crew: () => crew,
    beatDrum,
    pickHour,
    askShow(kind: ShowKind, at = 0) { asked = { kind, from: Date.now() - at * 1000 }; turnTo = true; },
    rig,
    showKampong,
    dressUp,
    openPhone,
    become,
    bird: () => bird,
    flight: () => flight,
    toggleFlight,
    croc,
    docks,
    services: SERVICES.map((v) => ({ ...v, face: faceOf(v), by: alongside(v) })),
    hold,
    orders,
    food: rig.papers.food,
    /** An order rings now. */
    orderNow() { rig.papers.food.on = true; nextOrder = 0; },
    offers,
    quayside,
    stow,
    toggleScope,
    scope: () => scope,
    inSight,
    setHosing,
    jet: () => jet,
    call: () => callout,
    /** The next call is of this kind, and comes at once. */
    callOut(kind: (typeof ROTA)[number]) { callout = null; turn = ROTA.indexOf(kind); dispatch(); return callout; },
    /** And the next boat in trouble. */
    strandOne(trouble: Trouble) { alarm = 0; mishap = ['flipped', 'dry', 'holed'].indexOf(trouble); traffic.casualty = null; stepRescuer(); return traffic.casualty; },
    workRope,
    goIn,
    ringNow() { nextRing = 0; booking = null; ring = null; },
    ring: () => ring,
    booking: () => booking,
    ngap,
    submerge,
    askPortrait(c: Customer) { ask = { c, name: 'test', x: boat.pos[0] + 30, z: boat.pos[2] }; },
    shoot: () => shoot,
    taxi,
    traffic,
    /** That weather, at once. */
    weather(k: WeatherKey) {
      weatherMode = weather = k;
      Object.assign(air, airOf(k));
      stepWeather(0);
    },
    air,
    crash,
    overboard,
    waypoints: () => waypoints,
    orbit,
    moor,
    auditNow: () => (auditAt = t),
    castOff,
    ashore: () => ashore,
    hens: () => hens,
    jumpNow,
    jump: () => jump,
    climbNow,
    climb: () => climb,
    palms: () => palms,
    inHand: () => inHand,
    toggleEyes,
    get fishing() { return fishing; },
    toggleFishing,
    keepHoard,
    renderInfo: () => ({ ...renderer.info.render }),
    /** Put the boat at (x, z) facing `yaw` radians, and frame it. */
    teleport(x: number, z: number, yaw = 0, view?: { yaw?: number; pitch?: number; distance?: number }) {
      place({ x, z, yaw });
      Object.assign(orbit, view);
    },
  };
}
let acc = 0;
let last = performance.now() / 1000;

const boatWater = overRamps((x, z, time) => waterAt(x, z, time, wake, 1));
const debrisWater = (x: number, z: number, time: number) => waterAt(x, z, time, wake, 0);
/** The river under the other boats: the player's wash rocks those close by. */
const riverWater = (x: number, z: number, time: number) => (Math.abs(x - boat.pos[0]) + Math.abs(z - boat.pos[2]) < 60 ? debrisWater(x, z, time) : waterAt(x, z, time));

/** In a race against the rivals, whether we sail in somebody's smooth water. */
const drafting = () => !!race && !roomRace && !race.course.craft && race.t > 0 && inTow(race.racers[0], race.racers);
/** What the engine makes of the levers: nothing on a dry tank or under tow, less with a holed hull. */
function helm(throttle: number, steer: number): BoatInput {
  const dead = capsized > 0 || !!myFire() || traffic.tow?.phase === 'towing';
  // On a dry tank she is paddled: slowly, and as slowly whatever her engine.
  if (rig.fuel <= 0 && !dead) return { throttle: Math.max(-PADDLING, Math.min(PADDLING, throttle)), steer, power: 1 };
  // Online the server knows the engine from the look it was sent.
  return { throttle: dead ? 0 : throttle * soundness(rig.hull), steer: traffic.tow?.phase === 'towing' ? 0 : steer, power: ((race && racePower(race.course)) ?? powerOf(rig)) * (drafting() ? TOW : 1) };
}

/** Down again after `flown` seconds clear of the water. */
function touchDown(flown: number) {
  const { beam: wide, length } = HULLS[rig.boat].shape;
  for (const side of [-0.6, 0.6]) splashAt(...hullSide(side * wide, 1.2 * length), 1.5 + flown * 3.5, 0.5);
  thud(flown * 4);
  if (flown > 0.8) say(`🌊 ${flown.toFixed(1)} s in the air!${boat.boost ? ' Boost!' : ''}`, 2);
}

/** Whether what she sails now can leave the water at all.
 * ponytail: offline only; upgrade path is the climb in the input message and stepFlight in shared/world.ts. */
const canFly = () => !!HULLS[rig.boat].wings && !net;
/** What is below her, boats and tall ships too. */
const below: Below = (x, z, y) => {
  const by = (b: Body, r: number) => Math.hypot(b.pos[0] - x, b.pos[2] - z) < r;
  if (Math.hypot(x - JONG.x, z - JONG.z) < JONG.length / 2 + 8) return 48;
  if (by(traffic.ship.body, 34)) return 26;
  return Math.max(worldBelow(x, z, y), smallBoats(traffic).some((v) => by(v.body, 11)) ? 5 : 0);
};
/** The Fly switch: off the water when she is fast enough, and down again. */
function toggleFlight(): void {
  if (flight) {
    flight.landing = !flight.landing;
    return;
  }
  if (rolling) {
    rolling = false;
    return;
  }
  const why = net ? 'She only flies when you play alone' : race ? 'Not during a race' : ashore || bird || fishing.on || shoot ? 'Get in first'
    : helped() || capsized || myFire() || game.overboard.length ? 'Not just now' : rig.fuel <= 0 ? 'The tank is empty' : rig.hull < HOLED ? 'Her hull is too damaged to fly' : '';
  if (why) return say(why, 4);
  rolling = true;
}
let blockedAt = -9;
function stepPlane(input: BoatInput): void {
  const f = rotate(boat.q, [0, 0, 1]);
  const yaw = Math.atan2(f[0], f[2]);
  if (!flight) {
    if (!canFly() || race || ashore || helped() || capsized || myFire()) rolling = false;
    if (!rolling || horizontalSpeed(boat) < AIR.off) return;
    if (!clearAhead(boat.pos[0], boat.pos[2], yaw, below)) {
      if (t - blockedAt > 6) {
        blockedAt = t;
        say('No room to take off this way: turn to open water', 4);
      }
      return;
    }
    rolling = false;
    flight = liftOff(boat.pos[0], boat.pos[1], boat.pos[2], yaw, horizontalSpeed(boat));
    say(isTouch ? '🛫 Up she goes! Throttle up climbs, down dives' : '🛫 Up she goes! W climbs, S dives, A and D turn', 5);
  }
  if (rig.fuel <= 0 && !flight.landing) {
    flight.landing = true;
    say('⛽ The tank is empty: gliding down', 5);
  }
  const climb = input.throttle < 0 ? input.throttle / -BOAT.reverse : input.throttle;
  const down = flyOn(flight, climb, input.steer, STEP, waterAt(boat.pos[0], boat.pos[2], sea).height, below);
  poseFlight(flight, boat);
  boat.air = 0.1; // clear of the water: no wake, and no word about the jump
  if (!down) return;
  flight = null;
  boat.air = 0;
  for (const side of [-0.7, 0.7]) splashAt(...hullSide(side, 0.5), 5, 0.6);
  thud(1.5);
}

let steps = 0;
/** One step of everything on the water. */
function tick(input: BoatInput) {
  const onRope = !net && runTow();
  const before: V3 = [...boat.vel];
  const flown = boat.air ?? 0;
  if (rolling || flight) stepPlane(input);
  const up = !!flight;
  if (!up) stepBoat(boat, STEP, sea, input, boatWater);
  // ponytail: online the server moves her and knows nothing of fins; upgrade path is a field in the `look` message.
  if (!up && !net && !race && rig.owned.includes('fins') && !HULLS[rig.boat].jet) steady(boat, STEP);
  if (anchored && (input.throttle || net || race || up || onRope || ashore || capsized)) setAnchor(false);
  if (flown > 0.3 && !boat.air) touchDown(flown);
  burn(rig, up ? 0.8 : input.throttle, STEP);
  if (serving()) Object.assign(rig, { fuel: tankOf(rig), hull: 100 });
  // Whoever has not been checked yet shuts the throttle for a siren close behind.
  if (siren && police && !bird && !ashore) for (const { v, d } of suspects()) if (d < 45) v.body.vel = [v.body.vel[0] * (1 - 2.5 * STEP), v.body.vel[1], v.body.vel[2] * (1 - 2.5 * STEP)];
  const [vx, , vz] = boat.vel;
  if (!up) {
    collidePillars(boat, pillarColliders);
    collideWalls(boat, stairWalls);
    collideRamps(boat);
    if (!net) meetTraffic();
  }
  if (ashore) { // made fast at the jetty, or at the steps
    const { x, z } = ashore.town ? { x: ashore.town.boat[0], z: ashore.town.boat[1] } : homeBerth(rig.boat);
    boat.pos = [x, boat.pos[1], z];
    boat.vel = [0, boat.vel[1], 0];
    boat.omega = [boat.omega[0], 0, boat.omega[2]];
  } else if (!onRope && !up) { // the launch answers for her
    const hit = Math.hypot(boat.vel[0] - vx, boat.vel[2] - vz) / 1.3;
    if (hit > 1) {
      splashAt(...hullEdge(vx - boat.vel[0], vz - boat.vel[2]), hit);
      crash(hit, 'Crash!');
    }
    shake(before);
  }
  const roped = arcade && !net && !race && !serving() && !input.throttle;
  if (!race && !onRope && !up && !ashore && !roped) backwash(boat, docks, STEP, seaShare());
  if (!net && !onRope && !up && !ashore && !roped) blow(boat, air.wind, STEP);
  if (roped && !onRope && !up && !ashore) ropeIn(boat, docks, STEP);
  // Tied up while she is worked on or waits for fuel with an empty tank, and on her anchor while someone fishes.
  // ponytail: online the server moves her, so there she drifts; upgrade path is an `anchor` flag in the input message.
  if ((phonePage === 'boat' && !input.throttle) || ((anchored || fishing.on || bird || shoot || snaring || ((hosing || callout?.up) && !input.throttle)) && !net) || (rig.fuel <= 0 && !input.throttle && !onRope && serviceAt(boat.pos[0], boat.pos[2], 0)?.kind === 'fuel')) boat.vel = [boat.vel[0] * (1 - 2 * STEP), boat.vel[1], boat.vel[2] * (1 - 2 * STEP)];
  if (!up) containBoat(boat);
  const upright = capsized <= CAPSIZED_FOR;
  capsized = isCapsized(boat) ? capsized + STEP : 0;
  if (upright && capsized > CAPSIZED_FOR) spread('capsized');
  if (!((boat.air ?? 0) > 0.08)) emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), sea);
  steps++;
  for (const [i, d] of debris.entries()) {
    // On light water, and too far off to tell, a third of the flotsam moves at a time, three steps at once.
    const skip = lightWater || Math.abs(d.body.pos[0] - boat.pos[0]) + Math.abs(d.body.pos[2] - boat.pos[2]) > 60 ? 3 : 1;
    if ((i + steps) % skip) continue;
    stepBody(d.spec, d.body, STEP * skip, sea, debrisWater);
    if (up || !pushAside(boat, d.body, Math.max(d.type.dims[0], d.type.dims[2]) / 2) || onRope || t - d.hitAt < 2) continue; // the launch looks after her
    d.hitAt = t;
    if (horizontalSpeed(boat) > 2) splashAt(d.body.pos[0], d.body.pos[2], horizontalSpeed(boat) * 0.5);
    // Driftwood does harm, a coconut does not.
    crash(horizontalSpeed(boat) * Math.min(0.35, d.spec.mass / 300), `Hit a ${d.type.name}!`);
  }
  if (!net) {
    stepTraffic(traffic, game, docks, layouts, boat, t, STEP, sea, riverWater, lightWater);
    meetPolice();
    stepMyFire();
    stepFireman();
    stepRescuer();
    stepBuaya(input);
  }
  game.croc = !net;
  game.arcade = arcade && !net;
  game.aloft = up;
  const { pos } = boat;
  applyEvents([...stepTours(game, pos[0], pos[2], horizontalSpeed(boat), STEP, net ? undefined : { x: croc.x, z: croc.z, up: isUp(croc) && croc.mode === 'look', easy: croc.wary < SHY.easy }), ...stepOverboard(game, pos[0], pos[2], capsized ? Infinity : horizontalSpeed(boat), t)]);
  if (rescue && t > rescue.at) {
    const { kind } = rescue;
    rescue = null;
    if (kind === 'right') {
      levelBoat();
      say(UPRIGHT, 5);
    } else {
      const s = nearestService(kind, pos[0], pos[2]);
      const [x, z] = alongside(s);
      place({ x, z, yaw: 0 });
      towed(s);
    }
  }
  const [next] = waypoints;
  if (next && Math.hypot(pos[0] - next.x, pos[2] - next.z) < 18) {
    say(`📍 ${next.name} reached`);
    setWaypoints(waypoints.slice(1));
  }
  if (race) {
    stepDrum(race);
    if (roomRace) stepRoomRace(race);
    else stepRivals(race);
  }
  const landed = race || serving() || bird || up ? null : dockedAt(boat, docks, game.docked);
  // Made fast at the steps she lies still, and what the server says of her is no floor to stand on.
  if (!ashore && !net) applyEvents(stepBoarding(game, boat, landed === null ? null : docks[landed], t, STEP, holdOf(rig)));
  applyEvents(stepGame(game, landed, docks, layouts, t, STEP));
  t += STEP;
  sea += STEP;
}

// Spray: sheets off both bow quarters, more of it on the outside of a turn, water kicked up by
// the propeller, and a burst when the bow drops into a wave.
const [sv, sq] = [new THREE.Vector3(), new THREE.Quaternion()];
const SPRAY_SIGHT = 70;
function spray(b: Pick<Body, 'pos' | 'q' | 'vel' | 'hull'>, dt: number, share: number, turn = 0, power = 0): void {
  const speed = Math.hypot(b.vel[0], b.vel[2]);
  const k = Math.min(1, Math.max(0, (speed - 2.5) / 7));
  if (k <= 0 || b.pos[1] > 0.9 || Math.hypot(b.pos[0] - camera.position.x, b.pos[2] - camera.position.z) > SPRAY_SIGHT) return;
  sq.set(...b.q);
  const throwOne = (x: number, y: number, z: number, out: number, up: number, aft: number, size: number, lasts: number) => {
    const [px, py, pz] = sv.set(x, y, z * (b.hull?.length ?? 1)).applyQuaternion(sq).toArray();
    sv.set(out, 0, -aft).applyQuaternion(sq);
    splash.drop(b.pos[0] + px, b.pos[1] + py, b.pos[2] + pz, sv.x + b.vel[0] * 0.55, up, sv.z + b.vel[2] * 0.55, size, lasts);
  };
  const some = (rate: number) => Math.floor(rate * dt * share + Math.random());
  for (const side of [-1, 1]) {
    const lean = Math.max(0.25, 1 - side * turn * 0.8);
    for (let i = some(85 * k * lean); i > 0; i--) {
      const z = 0.4 + Math.random() * 1.9;
      const fine = Math.random() < 0.45;
      throwOne(side * 0.72 * (b.hull?.beam ?? 1), 0.05, z, side * (1 + 2.4 * k * Math.random()) * lean, (0.7 + 2.1 * Math.random()) * (0.4 + 0.6 * k) * lean, 0, fine ? 0.03 + Math.random() * 0.045 : 0.3 + Math.random() * 0.45 * k, 0.55 + Math.random() * 0.5);
    }
  }
  for (let i = some(45 * k * (0.35 + 0.65 * power)); i > 0; i--) {
    throwOne((Math.random() - 0.5) * 0.5, -0.05, -4.5, (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.8 * k, 3 * k, 0.2 + Math.random() * 0.35, 0.5 + Math.random() * 0.4);
  }
}
/** What the hoverboard's jets throw up where they strike the river. */
function jets(dt: number, power: number): void {
  const [x, y, z] = sv.set(0, 0, 0).applyMatrix4(boatGroup.matrixWorld).toArray();
  const river = boatWater(x, z, sea).height;
  if (y - river > 1.6 || !driver.visible) return;
  for (const at of NOZZLES) for (let i = Math.floor((22 + 26 * power) * dt + Math.random()); i > 0; i--) {
    const [px, , pz] = sv.set(...at).applyMatrix4(boatGroup.matrixWorld).toArray();
    const [way, out] = [Math.random() * Math.PI * 2, 0.5 + Math.random() * 1.3];
    splash.drop(px, river + 0.03, pz, Math.cos(way) * out + boat.vel[0] * 0.6, 0.5 + Math.random() * 0.9, Math.sin(way) * out + boat.vel[2] * 0.6, Math.random() < 0.5 ? 0.05 : 0.2 + Math.random() * 0.2, 0.35 + Math.random() * 0.35);
  }
}
let bowDepth = 0;
/** The player's bow going into the water: how fast decides how much flies up. */
function slam(dt: number): void {
  const p = sv.set(0, 0, 2.9 * HULLS[rig.boat].shape.length).applyQuaternion(boatGroup.quaternion).add(boatGroup.position);
  const depth = boatWater(p.x, p.z, sea).height - p.y;
  const rate = (depth - bowDepth) / Math.max(dt, 1e-3);
  bowDepth = depth;
  if (rate > 1.3 && depth > 0 && depth < 1 && horizontalSpeed(boat) > 4 && t > slammed) {
    slammed = t + 0.45;
    for (const side of [-0.55, 0.55]) splashAt(...hullSide(side, 2.4 * HULLS[rig.boat].shape.length), rate * 1.5, 0.3);
  }
}
let slammed = 0;
const hullSide = (x: number, z: number): [number, number] => {
  const p = new THREE.Vector3(x, 0, z).applyQuaternion(boatGroup.quaternion).add(boatGroup.position);
  return [p.x, p.z];
};

let [rowing, strokes] = [0, 0];

// --- Looking and walking --------------------------------------------------------
// Through the boatman's own eyes, or from behind; and on foot at home (shared/home.ts).
let [firstPerson, eyes] = [false, false];
let chase = { ...orbit };
const CHASE_FOV = camera.fov;
/** Take the camera in behind the eyes, or back out to where it was. */
function setEyes(on: boolean): void {
  if (on === eyes) return;
  eyes = on;
  if (on) chase = { ...orbit };
  Object.assign(orbit, on ? { yaw: 0, pitch: 0.08 } : chase);
  Object.assign(orbitControl.home, on ? { yaw: 0, pitch: 0.08 } : { yaw: 0, pitch: 0.33 });
  Object.assign(orbitControl.limits, on ? { minPitch: -1.2, maxPitch: 1.2 } : { minPitch: SKYWARD, maxPitch: 1.45 });
  camera.fov = on ? 72 : CHASE_FOV;
  camera.updateProjectionMatrix();
  document.getElementById('view-btn')!.setAttribute('aria-pressed', String(on));
}
function toggleEyes(): void {
  firstPerson = !firstPerson;
  say(firstPerson ? 'Through your own eyes. Drag to look round' : 'From behind');
}
document.getElementById('view-btn')!.addEventListener('click', () => {
  toggleEyes();
  canvas.focus();
});

const walker = buildPerson('boatman', '#e8e4da', { climbs: true });
walker.root.visible = false;
scene.add(walker.root);

// Fishing (client/fishing.ts): from her foredeck, or on foot from the jetty or the islet's shore.
let caught: { what: Thing; news: ReturnType<typeof enter> } | null = null;
const fishing = makeFishing({
  scene,
  who: walker,
  surface: (x, z) => waterAt(x, z, sea, wake, 0).height,
  splash: (x, z, force) => splashAt(x, z, force),
  rod: () => (rig.style.props.includes('rods') ? 1.25 : 1),
  sound: noise,
  landed(what, croc) {
    if (croc) say('🐊 He let go, and left a tooth behind!', 5);
    const zone = ashore || net ? undefined : closedAt(boat.pos[0], boat.pos[2]);
    if (zone && Math.random() < SEEN) {
      game.score -= POACH_FINE;
      saveCareer();
      return say(`🚓 A ranger saw you: ${zone.name} is closed to fishing. Your catch is taken, and you are fined ${bnd(POACH_FINE)}`, 7);
    }
    caught = { what, news: enter(rig.hoard, what) };
    saveCareer();
  },
});
const fishBox = document.getElementById('fishing')!;
function fishingBlocked(): string {
  if (ashore) return inHouse() ? 'Fish from the jetty, or from the shore of the island' : '';
  if (race) return 'Finish the race first';
  if (helped() || capsized) return 'Not while you are being helped';
  if (game.aboard.length || game.moving.some((c) => c.phase === 'boarding') || game.overboard.length) return 'Drop your passengers off first';
  if (HULLS[rig.boat].jet) return `There is no room to fish on a ${HULLS[rig.boat].name.toLowerCase()}`;
  if (HULLS[rig.boat].paddled) return 'Her crew take up all the room: fish from another boat';
  return horizontalSpeed(boat) > 1.5 ? 'Stop the boat first' : '';
}
function toggleFishing(): void {
  if (fishing.on) return stopFishing();
  if (bird) return say(bird.swim ? 'You are the one who bites' : 'Birds fish without a rod');
  if (flight) return say('Not from up here');
  if (orbitWas || jump || climb) return;
  if (inHand) return say('Your hands are full of chicken');
  const why = fishingBlocked() || (rig.hoard.basket.length >= basketOf(rig) ? 'Your basket is full: sell at Tamu Kianggeh, or take it home' : '');
  if (why) return say(why, 4);
  const shut = ashore || net ? undefined : closedAt(boat.pos[0], boat.pos[2]);
  if (shut) say(`🚫 ${shut.name[0].toUpperCase()}${shut.name.slice(1)} is closed to fishing. A ranger may see you`, 6);
  openPhone(null);
  if (!ashore) {
    setEyes(false);
    distanceWas = orbit.distance;
    orbit.distance = 5.2;
    orbitControl.limits.minDistance = 2;
    driver.visible = false;
  }
  // Face the river, whichever way it is nearest.
  const { position: at } = ashore ? walker.root : boatGroup;
  const ahead = ashore ? ashore.yaw + axes(ashore) + orbit.yaw : camHeading + orbit.yaw;
  const river = (a: number) => [8, 12, 18].every((d) => wet(at.x + Math.sin(ahead + a) * d, at.z + Math.cos(ahead + a) * d));
  orbit.yaw += [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, 2.8, -2.8, Math.PI].find(river) ?? 0;
  letGo();
  fishing.start();
  fishBox.hidden = false;
  document.body.classList.add('fishing');
}
function stopFishing(): void {
  if (!fishing.on) return;
  fishing.stop();
  letGo();
  fishBox.hidden = true;
  document.body.classList.remove('fishing');
  if (ashore) return;
  setEyes(false);
  orbit.distance = distanceWas;
  orbitControl.limits.minDistance = 5;
  driver.visible = true;
}
document.getElementById('fish-btn')!.addEventListener('click', () => {
  toggleFishing();
  canvas.focus();
});
document.getElementById('fish-quit')!.addEventListener('click', stopFishing);
/** The angler faces where the camera looks, until the line is out. */
function stepFishing(dt: number, lean: number): void {
  if (!fishing.on) return;
  if (!ashore && (fishingBlocked() && fishingBlocked() !== 'Stop the boat first' || horizontalSpeed(boat) > 4)) return stopFishing();
  if (ashore) {
    if (!fishing.line()) {
      ashore.yaw += orbit.yaw;
      orbit.yaw = 0;
    }
    walker.root.rotation.y = ashore.yaw + axes(ashore);
  } else {
    walker.root.position.set(...aboard(FOREDECK, rig.boat)).applyQuaternion(boatGroup.quaternion).add(boatGroup.position);
    if (!fishing.line()) walker.root.rotation.y = camHeading + orbit.yaw;
  }
  fishing.step(dt, walker.root.rotation.y, lean, eyes);
  if (!ashore) shaken(walker, mySway, grip, walker.root.rotation.y - Math.atan2(2 * (boat.q[3] * boat.q[1] + boat.q[0] * boat.q[2]), 1 - 2 * (boat.q[1] ** 2 + boat.q[0] ** 2)), 1.4);
}
let distanceWas = orbit.distance;
/** ponytail: offline only, since online the server owns the boat and would let her drift; upgrade
 * path is a `moored` message that has the server hold her at the berth. */
const mooringBlocked = () => (net ? 'Going ashore is offline for now: leave multiplayer first' : game.aboard.length || game.moving.some((c) => c.phase === 'boarding') ? 'Drop your passengers off first' : '');
function moor(): void {
  if (mooringBlocked()) return;
  stopFishing();
  place(homeBerth(rig.boat));
  const w = { ...boardingSpot(rig.boat), u: 0 }; // in line with the front door
  ashore = { w, yaw: Math.PI, gone: 0, y: w.y, run: 0, town: null };
  setWaypoints(waypoints.filter((q) => q.name !== 'Home'));
  goAshore(true, Math.PI + HOME.yaw);
  restock(hens, w);
  say(`${HOW_TO_WALK()}. There are chickens loose on the grass 🐔${PORTAL ? '' : ', and games for you and your friends on the TV indoors 📺'}`, 6);
}
const HOW_TO_WALK = () => (isTouch ? 'The joystick walks, and runs when pushed to its edge. Drag anywhere to look round' : 'W and S walk, Shift runs, A and D turn, drag to look');
/** The dock whose steps the bow is on: the police land there too, though not for customers. */
const atStair = () => game.docked ?? (serving() ? dockedAt(boat, docks) : null);
/** Out of the boat and up the steps, in a village or the city. */
function stepOffButton(): Panel['buttons'] {
  const i = atStair();
  return net || i === null || crossing() || game.overboard.length || !landingAt(i) ? [] : [{ label: '🚶 Step ashore', off: !!mooringBlocked(), act: () => stepOff(i) }];
}
function stepOff(i: number): void {
  if (mooringBlocked()) return;
  const at = landingAt(i, touchOf(boat, docks[i]).side)!;
  stopFishing();
  ashore = { w: { ...at.start }, yaw: at.yaw, gone: 0, y: at.start.y, run: 0, town: { ...at, name: docks[i].name, boat: [boat.pos[0], boat.pos[2]] } };
  goAshore(true, at.yaw);
  say(`${HOW_TO_WALK()}. Your boat waits at the steps`, 6);
}
/** Back aboard, at the steps where she lay all the while. */
function stepAboard(): void {
  stopFishing();
  goAshore(false, Math.atan2(2 * (boat.q[3] * boat.q[1] + boat.q[0] * boat.q[2]), 1 - 2 * (boat.q[1] ** 2 + boat.q[0] ** 2)));
  ashore = null;
}
/** The blue car by Yayasan: someone else's game, about driving through the same city. */
const openDrive = () => askToLeave(new URL('https://getbandar.kitamao.dev/'), '🚙 Round Bandar, by Kitamao. Your boat stays where she is');
/** What can be done on foot away from home. */
function townPanel({ w }: Ashore, town: NonNullable<Ashore['town']>): Panel | null {
  const sell = atTamu() && rig.hoard.basket.length ? [{ label: '🧺 Sell your catch', price: `${rig.hoard.basket.length}`, act: () => showCatch('basket') }] : [];
  if (atLanding(town, w)) return { title: HULLS[rig.boat].name, low: true, buttons: [{ label: '🛶 Get back in', act: stepAboard }, ...sell] };
  if (!PORTAL && Math.hypot(Math.max(0, Math.abs(w.u - CAR.x) - CAR.w / 2), Math.max(0, Math.abs(w.v - CAR.z) - CAR.d / 2)) < 2.4) return { title: '🚙 Round Bandar', note: 'By Kitamao, free', preview: 'https://getbandar.kitamao.dev/share.jpg', low: true, buttons: [{ label: '🏁 Play it', act: openDrive }] };
  return sell.length && STALLS.some((s) => Math.hypot(s.x - w.u, s.z - w.v) < 3) ? { title: TAMU_DOCK, low: true, buttons: sell } : null;
}
/** Set off from the jetty, in this boat or another of hers. */
function castOff(key: HullKey = rig.boat): void {
  land();
  if (ashore?.town) return stepAboard();
  takeOut(rig, key);
  dressUp();
  showLook();
  saveCareer();
  if (ashore) goAshore(false, 0);
  ashore = null;
  frameBoat();
  place(HOME_GATE);
  camHeading = HOME_GATE.yaw;
  orbit.yaw = 0;
}
function goAshore(on: boolean, heading: number): void {
  dropHen();
  letGo(); // the controls under the thumbs change
  setEyes(false);
  if (on) distanceWas = orbit.distance;
  Object.assign(orbit, { yaw: 0, distance: on ? 4.6 : distanceWas });
  Object.assign(orbitControl.limits, on ? { minDistance: 2, maxDistance: 16 } : { minDistance: 5, maxDistance: 80 });
  orbitControl.home.distance = on ? 4.6 : 15;
  camHeading = heading;
  driver.visible = !on;
  document.body.classList.toggle('ashore', on);
}
// --- Chickens ------------------------------------------------------------------------
// Loose on the islet (shared/chickens.ts): jump at one, and if a hand touches her she is caught.
const hens: Hen[] = [];
/** The jump under way, `rise` 0 to 1 as he gets up from it; the hen in his hands; and how fast he walks. */
let jump: (Leap & { clock: number; rise: number; lay: V3; fell?: boolean }) | null = null;
let inHand: Hen | null = null;
let afootSpeed = 0;
let running = false;
const walkStick = document.getElementById('walk-stick')!;
restock(hens, { u: 0, v: 0 });
const jumpBtn = document.getElementById('jump-btn')!;
/** On the grass, the deck or the jetty; not in the living room. */
const canJump = () => !!homeOnFoot() && !climb && !bird && !inHouse() && !fishing.on;
function jumpNow(): void {
  const a = homeOnFoot();
  if (!a || jump || !canJump()) return;
  if (inHand) {
    dropHen();
    return say('🐔 Off she goes', 3);
  }
  if (stick.x || stick.y) face(a, 1); // the way he is going, at once
  a.yaw = Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw));
  jump = { ...leap(a.w, a.yaw, hens, Math.random() * 2 - 1, afootSpeed), clock: 0, rise: 0, lay: [a.w.u, a.w.y, a.w.v] };
  noise('click');
}
jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpNow(); });
jumpBtn.addEventListener('click', (e) => { if (!e.detail) jumpNow(); }); // from a keyboard or a screen reader
/** Whatever he was doing with a chicken is over: she runs free, and he is on his feet. */
function dropHen(): void {
  jump = null;
  endClimb();
  for (const h of hens) if (h.mood === 'held') {
    const at = homeOnFoot()?.w;
    // Back on the grass, wherever he lets her go.
    if (at) Object.assign(h, newHen(h.breed, ...loose(at), h.dice), { mood: 'flee', left: 1.5 });
    else Object.assign(h, { mood: 'peck', left: 1 });
  }
  if (inHand) noise('squawk');
  inHand = null;
}
/** The open grass nearest to there. */
function loose({ u, v }: { u: number; v: number }): [number, number] {
  for (let d = 0.6; d < 45; d += 0.4) for (let i = 0; i < 16; i++) {
    const at: [number, number] = [u + Math.cos(i * 0.393) * d, v + Math.sin(i * 0.393) * d];
    if (roams(...at)) return at;
  }
  return [0, -25];
}
/** What can be done at the cage. */
function coopPanel(w: Walker): Panel | null {
  if (Math.hypot(Math.max(0, Math.abs(w.u - COOP.u) - COOP.w / 2), Math.max(0, Math.abs(w.v - COOP.v) - COOP.d / 2)) > 1.4) return null;
  const full = rig.coop.length >= COOP_HOLDS;
  const buttons: Panel['buttons'] = [];
  if (inHand) buttons.push({ label: '🐔 Put her in', off: full, act: () => {
    if (!inHand || rig.coop.length >= COOP_HOLDS) return;
    rig.coop.push(inHand.breed);
    hens.splice(hens.indexOf(inHand), 1);
    inHand = null;
    noise('win');
    saveCareer();
    restock(hens, w); // another comes out of the trees
  } });
  if (rig.coop.length) buttons.push({ label: '🚪 Let one out', act: () => {
    const breed = rig.coop.pop();
    if (!breed) return;
    hens.push(Object.assign(newHen(breed, ...loose(w), Math.random() * 2 ** 32), { mood: 'flee', left: 1.5 }));
    noise('cluck');
    saveCareer();
  } });
  return { title: '🐔 Chicken cage', note: `${rig.coop.length} of ${COOP_HOLDS}${full ? ', full' : buttons.length ? '' : '. Jump at a chicken to catch her'}`, low: true, buttons };
}
/** The jump, frame by frame; `dt` is already slowed down. */
function stepJump(a: Ashore, j: NonNullable<typeof jump>, dt: number): void {
  const river = waterAt(...standing(a), sea, wake, 0).height;
  // Whoever wants to be off gets up sooner.
  const eager = !!(stick.x || stick.y || held.has('KeyW') || held.has('ArrowUp'));
  if (!j.over) {
    const [dry, up, empty] = [j.doll.wet === null, j.landed === null, !j.got];
    j.clock += dt;
    while (j.doll.t < j.clock && !j.over) stepLeap(j, hens, river);
    if (eager && j.doll.t > (j.doll.wet ?? j.landed ?? Infinity) + 0.55) j.over = true;
    const { hips } = poseOf(j.doll);
    if (up && j.landed !== null) thud(4);
    if (dry && j.doll.wet !== null) {
      splashAt(...toWorld(hips[0], hips[2]), 7);
      noise('plop');
    }
    if (empty && j.got) {
      inHand = hens[j.got.hen];
      noise('squawk');
      say(`🐔 Got her! ${BREEDS[inHand.breed].name}. Take her to the cage`, 5);
    }
    if (j.over && j.fell) say('🌴 Aduh! Keep three on the trunk and move one', 5);
    else if (j.over && !j.got) say(j.doll.wet !== null ? '💦 Basah kuyup! No chickens in the river' : ['Missed! Creep up closer first', 'Aduh! She was quicker', 'So close! Chase her until she tires, then jump'][Math.floor(Math.random() * 3)], 4);
    a.w = { ...j.spot };
    j.lay = hips;
  } else j.rise = Math.min(1, j.rise + dt / (eager ? 0.35 : 0.7));
  const k = 1 - THREE.MathUtils.smoothstep(j.rise, 0, 1);
  const { u, v, y } = j.spot;
  const [x, z] = toWorld(u + (j.lay[0] - u) * k, v + (j.lay[2] - v) * k);
  walker.root.position.set(x, (j.lay[1] - HIP) * k + y * (1 - k), z);
  walker.root.rotation.set(0, a.yaw + HOME.yaw, 0);
  walker.stride(null);
  walker.limp(poseOf(j.doll), k, a.yaw);
  a.y = y;
  if (j.rise >= 1) jump = null;
}
let cluckAt = 0;
/** The flock, and the one he carries. */
function drawHens(dt: number): void {
  const a = homeOnFoot();
  const near = Math.hypot(camera.position.x - HOME.x, camera.position.z - HOME.z) < 150;
  if (near && !jump) for (const h of hens) stepHen(h, a && !bird ? { u: a.w.u, v: a.w.v, speed: afootSpeed } : null, dt);
  if (a && t > cluckAt) {
    cluckAt = t + 1.5 + Math.random() * 4;
    if (hens.some((h) => Math.hypot(h.u - a.w.u, h.v - a.w.v) < 9)) noise('cluck');
  }
  let held: Parameters<typeof chickens.draw>[3] = null;
  if (a && jump?.got && !jump.rise) held = { at: new THREE.Vector3(...jump.doll.p[6 + jump.got.hand]), yaw: a.yaw + 1.2 };
  else if (a && inHand) held = { at: new THREE.Vector3(a.w.u + Math.sin(a.yaw) * 0.42, a.y + 1.08, a.w.v + Math.cos(a.yaw) * 0.42), yaw: a.yaw + 1.2 };
  chickens.draw(t, hens, rig.coop, held, camera.position);
  jumpBtn.hidden = !canJump();
  const [icon, name] = inHand && !jump ? ['🐔', 'Let the chicken go'] : ['🤸', 'Jump'];
  if (jumpBtn.textContent !== icon) {
    jumpBtn.textContent = icon;
    jumpBtn.setAttribute('aria-label', name);
    jumpBtn.title = `${name} (Space)`;
  }
}
// --- Up the coconut palms --------------------------------------------------------------
// One hand or foot at a time (shared/climb.ts): each has a handle on screen, and each finger drags its own.
const palms = COCONUTS.map(newPalm);
let climb: Climb | null = null;
/** Which limb each finger has, and where on the screen it was. */
const fingers = new Map<number, { i: number; y: number }>();
const climbBox = document.getElementById('climb')!;
const climbNote = document.getElementById('climb-note')!;
const climbDown = document.getElementById('climb-down')!;
const handles = [...climbBox.querySelectorAll<HTMLElement>('.limb')];
/** Metres behind him the camera is. */
const CLIMB_FROM = 3.5;
let climbed = false;
function climbNow(): void {
  const a = homeOnFoot();
  const tree = a ? palmBy(a.w.u, a.w.v) : -1;
  if (!a || climb || jump || inHand || bird || fishing.on || tree < 0) return;
  letGo();
  openPhone(null);
  climb = startClimb(tree, a.w.u, a.w.v);
  camHeading = climb.side + Math.PI + HOME.yaw;
  climbed = false;
  climbBox.hidden = false;
  document.body.classList.add('climbing');
  noise('click');
}
function endClimb(): void {
  if (!climb) return;
  climb = null;
  if (peeping) peeping = firstPerson = false;
  fingers.clear();
  climbBox.hidden = true;
  document.body.classList.remove('climbing');
  walker.grip(null);
}
climbDown.addEventListener('click', () => { if (climb) slideDown(climb); });
climbBox.addEventListener('contextmenu', (e) => e.preventDefault());
climbBox.addEventListener('pointerdown', (e) => {
  if (!climb || e.button || climbDown.contains(e.target as Node)) return;
  e.preventDefault();
  // Whichever is nearest and has no finger on it.
  const taken = [...fingers.values()].map((f) => f.i);
  const far = (i: number) => { const r = handles[i].getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY); };
  const [i] = [0, 1, 2, 3].filter((n) => !taken.includes(n) && far(n) < 120).sort((p, q) => far(p) - far(q));
  if (i === undefined || !lift(climb, i, true, palms[climb.tree])) return;
  climbBox.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { i, y: e.clientY });
});
climbBox.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f || !climb) return;
  const metre = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CLIMB_FROM);
  if (drag(climb, f.i, ((f.y - e.clientY) / metre) * 1.15) > 0) climbed = true;
  f.y = e.clientY;
});
const holdOn = (id: number) => {
  const f = fingers.get(id);
  if (!f) return;
  fingers.delete(id);
  if (climb && lift(climb, f.i, false, palms[climb.tree])) noise('click');
};
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) climbBox.addEventListener(ev, (e) => holdOn(e.pointerId));
onLift(climbBox, () => { for (const id of [...fingers.keys()]) holdOn(id); });
// From a keyboard or a screen reader: that one, as far as it goes.
handles.forEach((b, i) => b.addEventListener('click', (e) => {
  if (e.detail || !climb || !lift(climb, i, true, palms[climb.tree])) return;
  if (drag(climb, i, 2) > 0) climbed = true;
  lift(climb, i, false, palms[climb.tree]);
}));
/** How far to turn from the way he faces to look out over the middle of Kampong Ayer. */
const overVillage = (c: Climb) => {
  const [x, z] = toWorld(COCONUTS[c.tree].u, COCONUTS[c.tree].v);
  const turn = Math.atan2(-x, 60 - z) - (c.side + Math.PI + HOME.yaw);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
};
/** Looking through his own eyes only while he sits up there. */
let peeping = false;
/** What there is to do up among the nuts. */
function climbPanel(c: Climb): Panel | null {
  if (!atTop(c)) return null;
  const [palm, full] = [palms[c.tree], rig.hoard.basket.length >= basketOf(rig)];
  const left = nutsOn(palm, t);
  return { title: c.phase === 'sit' ? '🌴 On top' : '🌴 At the top!', note: full ? 'Your basket is full' : left ? `${left} coconut${left > 1 ? 's' : ''} left` : 'No nuts left. They grow back', low: true, open: true, buttons: [
    { label: '🥥 Pick', off: full || !left, act: () => {
      if (rig.hoard.basket.length >= basketOf(rig) || !pickNut(palm, t)) return;
      const nut: Thing = { k: 'kelapa', cm: CATCHES.kelapa.cm };
      rig.hoard.basket.push(nut);
      const first = enter(rig.hoard, nut);
      keepHoard();
      palm.vel[0] += 0.5;
      noise('snap');
      say(`🥥 In your basket${first ? '. The Tamu buys them' : ''}`, 3);
    } },
    ...(c.phase === 'sit' ? [] : [{ label: '🧘 Sit', act: () => {
      c.phase = 'sit';
      Object.assign(orbit, { yaw: overVillage(c), pitch: 0.16, distance: 5 });
    } }]),
    ...(c.phase === 'sit' ? [{ label: eyes ? '🧍 Me' : '👁️ Look', act: () => {
      peeping = firstPerson = !eyes;
      setEyes(firstPerson);
      orbit.yaw = overVillage(c);
    } }] : []),
    { label: '⬇️ Down', act: () => slideDown(c) },
  ] };
}
function stepClimbing(a: Ashore, c: Climb, dt: number): void {
  const was = c.phase;
  const what = stepClimb(c, dt);
  const { pose, yaw, hands } = clingPose(c, palms[c.tree]);
  a.yaw = yaw;
  if (c.phase !== was) fingers.clear();
  if (what === 'slip') {
    noise('squawk');
    say('😱 Slipping! Only one hand or foot at a time', 3);
  } else if (what === 'held' || what === 'ground') thud(2);
  else if (what === 'fall') {
    const [su, sv] = [Math.sin(c.side), Math.cos(c.side)];
    endClimb();
    jump = { doll: throwDoll(pose.hips, yaw, [su * 1.3, 0.4, sv * 1.3], [-sv * 1.5, 0.8, su * 1.5]), yaw, landed: null, got: null, touch: null, over: false, ahead: null, spot: { ...a.w }, clock: 0, rise: 0, lay: pose.hips, fell: true };
    return noise('squawk');
  }
  const k = THREE.MathUtils.smoothstep(c.on, 0, 1);
  const [u, y, v] = pose.hips;
  const [x, z] = toWorld(a.w.u + (u - a.w.u) * k, a.w.v + (v - a.w.v) * k);
  walker.root.position.set(x, (y - HIP) * k + a.w.y * (1 - k), z);
  walker.root.rotation.set(0, yaw + HOME.yaw, 0);
  walker.stride(null);
  walker.limp(pose, k, yaw);
  walker.grip(k < 0.2 ? null : (hands.map((h) => walker.trunk.worldToLocal(home.root.localToWorld(new THREE.Vector3(...h)))) as [THREE.Vector3, THREE.Vector3]));
  a.y = a.w.y;
  afootSpeed = 0;
  if (what === 'done') endClimb();
}
/** The palms, and the handles on the hands and feet of whoever is on one. */
function drawPalms(dt: number): void {
  palmTrees.draw(t, palms, camera.position);
  const near = Math.hypot(camera.position.x - HOME.x, camera.position.z - HOME.z) < 200;
  if (near) palms.forEach((p, i) => {
    const { load, aloft } = climb?.tree === i ? weight(climb) : { load: [0, 0] as [number, number], aloft: 0 };
    stepPalm(p, i, t, load, aloft, dt, air.wind);
  });
  setLookout(!!climb && climb.sat > 0.4 && COCONUTS[climb.tree].h > 10);
  if (!climb) return;
  const c = climb;
  const busy = c.phase !== 'climb' || atTop(c) || c.on < 1;
  climbBox.classList.toggle('busy', busy);
  climbBox.classList.toggle('loose', c.slip > 0.05);
  climbDown.hidden = c.phase === 'sit' || atTop(c) || c.phase === 'off';
  const loose = c.limbs.filter((l) => l.off).length;
  const note = loose > 1 ? `⚠️ ${loose} loose! Put ${loose > 2 ? 'them' : 'one'} back` : prompt || (busy ? '' : climbed ? `🌴 ${c.body.toFixed(1)} of ${topOf(c.tree).toFixed(1)} m` : 'Drag one hand or foot up at a time, then let go');
  if (climbNote.textContent !== note) climbNote.textContent = note;
  if (busy) return;
  const next = nextLimb(c);
  camera.updateMatrixWorld();
  const side = Math.min(innerWidth * 0.25, 105);
  const spot = new THREE.Vector3();
  c.limbs.forEach((l, i) => {
    home.root.localToWorld(spot.set(...trunkAt(COCONUTS[c.tree], l.h, palms[c.tree].bend))).project(camera);
    const [x, y] = [((spot.x + 1) / 2) * innerWidth + (i % 2 ? -1 : 1) * (i < 2 ? side : side * 1.55), ((1 - spot.y) / 2) * innerHeight];
    handles[i].style.translate = `${Math.max(34, Math.min(innerWidth - 34, x)).toFixed(1)}px ${Math.max(34, Math.min(innerHeight - 34, y)).toFixed(1)}px`;
    handles[i].classList.toggle('off', l.off);
    handles[i].classList.toggle('next', i === next && !loose);
  });
}
/** Turn by `k` of the way to where the joystick points on the screen. */
function face(a: Ashore, k: number): void {
  const off = orbit.yaw - Math.atan2(stick.x, -stick.y);
  const by = Math.atan2(Math.sin(off), Math.cos(off)) * k;
  a.yaw += by;
  orbit.yaw -= by;
}
function stepAshore(a: Ashore, dt: number, throttle: number, steer: number): void {
  if (jump) return stepJump(a, jump, dt);
  if (climb) return stepClimbing(a, climb, dt);
  const push = Math.hypot(stick.x, stick.y);
  if (push > 0) {
    // Walk where the stick points on the screen: turn that way, and leave the view where it is.
    face(a, 1 - Math.exp(-dt * 12));
    throttle = push;
    steer = 0;
  }
  a.yaw -= steer * dt * 2.1;
  if (throttle > 0 && !push) {
    // One walks the way one looks.
    const k = Math.atan2(Math.sin(orbit.yaw), Math.cos(orbit.yaw)) * (1 - Math.exp(-dt * 3));
    a.yaw += k;
    orbit.yaw -= k;
  }
  // Pushed to its edge the joystick runs, and goes on running until it is well back from there.
  running = push > (running ? 0.72 : 0.9) || (!push && throttle > 0 && (held.has('ShiftLeft') || held.has('ShiftRight')));
  walkStick.classList.toggle('running', running && push > 0);
  a.run += ((running ? 1 : 0) - a.run) * (1 - Math.exp(-dt * 7));
  const step = (push ? Math.min(1, throttle / 0.72) : throttle) * dt * (a.town ? 3.8 : 2.3) * (1 + 0.9 * a.run); // there is further to go in town
  // In short steps, so that a slow phone does not carry him through a wall or stop him at a stair.
  let moved = 0;
  const parts = Math.ceil(Math.abs(step) / 0.15);
  for (let i = 0; i < parts; i++) moved += walk(a.w, (Math.sin(a.yaw) * step) / parts, (Math.cos(a.yaw) * step) / parts, a.town ? TOWN : undefined);
  a.gone += moved * Math.sign(step) * (1 - 0.3 * a.run); // longer strides
  a.y += (a.w.y - a.y) * (1 - Math.exp(-dt * 14));
  const [x, z] = standing(a);
  walker.root.position.set(x, a.y, z);
  walker.root.rotation.y = a.yaw + axes(a);
  walker.stride(moved > 1e-4 ? a.gone : null, a.run);
  if (inHand) walker.hold(0, 0.3);
  afootSpeed = dt > 0 ? moved / dt : 0;
}

// --- What Mama makes of him (client/mama.ts) ---------------------------------------
const kite = buildKite();
kite.root.visible = false;
scene.add(kite.root);
/** All that makes the boat he is lent a police boat, and whether her siren is going. */
const duty = new THREE.Group();
duty.visible = false;
const dutyLamps = onDuty(duty);
boatGroup.add(duty);
const fireDuty = new THREE.Group();
fireDuty.visible = false;
const fireEngine = bomba(fireDuty);
boatGroup.add(fireDuty);
const rescueDuty = new THREE.Group();
rescueDuty.visible = false;
const rescueLamps = assistance(rescueDuty);
boatGroup.add(rescueDuty);
let siren = false;
let lampsOn = true;
function setSiren(on: boolean): void {
  siren = on;
  if (on) lampsOn = true;
}

/** What each kind of boat has of its own to work, shown under the money; and what the throttle does in it. */
interface Control { icon: string; label: string; short?: string; key?: string; on?: () => boolean; act: () => void }
const back = (label: string, act: () => void): Control => ({ icon: '🛶', label, short: 'My boat', act });
const lampSwitch: Control = { icon: '💡', label: 'Lights', key: 'L', on: () => lampsOn, act: () => { lampsOn = !lampsOn; if (!lampsOn) siren = false; } };
const flySwitch: Control = { icon: '🛫', label: 'Fly', key: 'T', on: () => rolling || (!!flight && !flight.landing), act: () => toggleFlight() };
const MODES: Record<'taxi' | Duty | 'bird' | 'croc' | 'jetski' | 'hover' | 'regatta' | 'plane' | 'air', { name: string; note?: string; up: string; down: string; controls: Control[] }> = {
  taxi: { name: '', up: 'Go', down: 'Back', controls: [] },
  police: { name: '🚓 Police boat', up: 'Go', down: 'Back', controls: [
    { icon: '🔭', label: 'Binoculars', short: 'Look', key: 'O', on: () => !!scope, act: () => toggleScope() },
    { icon: '🚨', label: 'Siren', key: 'H', on: () => siren, act: () => horn() },
    lampSwitch,
    back('Off duty', () => become('taxi')),
  ] },
  rescue: { name: '🛟 River assistance', up: 'Go', down: 'Back', controls: [
    { icon: '🪢', label: 'Rope', key: 'J', on: () => traffic.casualty?.line != null, act: workRope },
    { icon: '🚨', label: 'Siren', key: 'H', on: () => siren, act: () => horn() },
    lampSwitch,
    back('Off duty', () => become('taxi')),
  ] },
  fire: { name: '🚒 Fire boat', up: 'Go', down: 'Back', controls: [
    { icon: '💦', label: 'Hoses', key: 'J', on: () => hosing, act: () => setHosing(!hosing) },
    { icon: '🚨', label: 'Siren', key: 'H', on: () => siren, act: () => horn() },
    lampSwitch,
    back('Off duty', () => become('taxi')),
  ] },
  bird: { name: '🐦 Bird', up: 'Climb', down: 'Dive', controls: [back('Back to my boat', () => land())] },
  croc: { name: '🐊 Si Buaya', note: 'Dive, come up beside them, and Ngap!', up: 'Swim', down: 'Back', controls: [
    { icon: '😬', label: 'Ngap!', key: 'Space', act: () => ngap() },
    { icon: '🫧', label: 'Dive', key: 'J', on: () => !!bird?.swim?.down, act: () => submerge() },
    back('Back to my boat', () => land()),
  ] },
  jetski: { name: '🌊 Jet ski', note: 'Hit ramps straight, land upright', up: 'Go', down: 'Back', controls: [] },
  hover: { name: '🛹 Water hoverboard', up: 'Go', down: 'Back', controls: [] },
  plane: { name: '🛩️ Seaplane', note: 'Tap Fly, then full throttle over open water', up: 'Go', down: 'Back', controls: [flySwitch] },
  air: { name: '🛩️ Flying', note: 'Fly again comes down to land', up: 'Climb', down: 'Dive', controls: [flySwitch] },
  regatta: { name: '🥁 Regatta perahu', note: 'Paddled: no engine', up: 'Paddle', down: 'Back', controls: [] },
};
const modeBox = document.getElementById('mode')!;
const modeList = document.getElementById('mode-list')!;
if (isTouch) document.getElementById('toots')!.prepend(modeList); // under the thumb, with the other small buttons
let modeShown = '';
function showMode(): void {
  const { jet, hovers, paddled, wings } = HULLS[rig.boat];
  const mode = bird ? (bird.swim ? 'croc' : 'bird') : police ? 'police' : fireman ? 'fire' : rescuer ? 'rescue' : hovers ? 'hover' : jet ? 'jetski' : flight ? 'air' : wings ? 'plane' : paddled ? 'regatta' : 'taxi';
  const { name, note = '', up, down, controls } = MODES[mode];
  const hidden = !name || (!!ashore && !bird) || (!!race && !controls.length) || !!orbitWas;
  anchorBtn.hidden = !!net || !!race || !!flight || !!bird || !!ashore || (!anchored && horizontalSpeed(boat) > 2.5);
  const key = `${mode} ${hidden} ${controls.map((c) => c.on?.())}`;
  if (key === modeShown) return;
  const same = modeShown.startsWith(`${mode} `);
  modeShown = key;
  document.body.dataset.mode = mode;
  modeBox.hidden = modeList.hidden = hidden;
  if (!same) {
    modeBox.setAttribute('aria-label', name);
    document.getElementById('mode-name')!.textContent = name;
    document.getElementById('mode-note')!.textContent = note;
    document.getElementById('throttle')!.dataset.up = up;
    document.getElementById('throttle-down')!.textContent = down;
    if (isTouch && note && !hidden) say(note, 5);
    modeList.replaceChildren(...controls.map((c) => {
      const b = el('button', { type: 'button', onclick: () => { c.act(); canvas.focus(); } }, ...(isTouch ? [el('i', { ariaHidden: 'true' }, c.icon), c.short ?? c.label] : [`${c.icon} ${c.label}`, ...(c.key ? [el('kbd', {}, c.key)] : [])]));
      if (c.short) b.setAttribute('aria-label', c.label);
      if (c.on) b.setAttribute('role', 'switch');
      return b;
    }));
  }
  controls.forEach((c, i) => c.on && modeList.children[i].setAttribute('aria-checked', String(c.on())));
}

/** Why he cannot be anything else just now, or ''. Back to being a boatman always works. */
function roleBlocked(role: Role): string {
  if (role === 'taxi') return '';
  if (role === 'croc' && net) return 'nda bulih masa main sama kawan';
  if (race || roomRace?.racers.some(([id]) => id === myId)) return 'nanti dulu, habiskan lumba atu';
  if (flight) return 'turun dulu, kau masih di langit';
  if (helped() || capsized || myFire() || game.overboard.length) return 'nanti dulu, selamatkan urang dulu';
  if (hold.length) return 'hantar barang mu dulu';
  if (orders.some((o) => o.taken !== null)) return 'hantar makanan dulu';
  return game.aboard.length || game.moving.some((c) => c.phase === 'boarding' || c.phase === 'unloading') ? 'hantar penumpang mu dulu' : '';
}
function become(role: Role): void {
  if (role === 'bird' || role === 'croc') {
    const swim = role === 'croc';
    if (bird && !!bird.swim === swim) return;
    land();
    return fly(swim);
  }
  land();
  if (serving()) giveBack();
  toggleScope(false);
  setHosing(false);
  if (snaring) goOut();
  police = fireman = rescuer = false;
  callout = null;
  ring = null;
  shaking = null;
  wanted.clear();
  if (role !== 'taxi') {
    orders.length = offers.length = 0;
    if (ashore) castOff();
    const fit = { police: POLICE, fire: BOMBA, rescue: RESCUE }[role];
    borrow(fit.boat, fit);
    [police, fireman, rescuer] = [role === 'police', role === 'fire', role === 'rescue'];
    alarm = t + 6;
  }
  if (rig.papers.job !== role) {
    rig.papers.job = role;
    saveCareer();
  }
  setSiren(false);
  lampsOn = true;
  const words = {
    taxi: '🛶 You are a boatman again',
    police: '🚓 On patrol: look boats over with 🔭, then go alongside. They slow down for your siren',
    fire: '🚒 On duty: a call comes in soon. 💦 turns the hoses on, and you aim them',
    rescue: '🛟 On duty: a call comes in soon. Go close, and tow with 🪢',
  };
  say(net && role !== 'taxi' ? `${CAREERS[role].icon} You are the ${CAREERS[role].name.toLowerCase()}. Calls come in only when you play alone` : words[role], 7);
}
/** The view as it was before he flew. */
let perched = { distance: 0, home: 0, minDistance: 0, maxDistance: 0 };
function fly(swim = false): void {
  if (bird) return;
  stopFishing();
  dropHen();
  setEyes(false);
  const { minDistance, maxDistance } = orbitControl.limits;
  perched = { distance: orbit.distance, home: orbitControl.home.distance, minDistance, maxDistance };
  const [x, y, z] = ashore ? walker.root.position.toArray() : boat.pos;
  bird = swim ? { ...takeOff(croc.x, 0, croc.z, (camHeading = croc.yaw)), pitch: 0, speed: 0, swim: newSwim() } : takeOff(x, y + 6, z, camHeading);
  Object.assign(orbit, { yaw: 0, pitch: swim ? 0.36 : 0.25, distance: swim ? 11 : 6 });
  Object.assign(orbitControl.limits, { minDistance: 3, maxDistance: 40 });
  orbitControl.home.distance = orbit.distance;
  driver.visible = false;
  waved.add('perch'); // not while he is just leaving
  document.body.classList.remove('ashore');
  if (swim) {
    haul = 0;
    return say('🐊 You are Si Buaya! Dive, come up beside a taxi or a stair, and Ngap! Every slipper counts. Mind the police', 8);
  }
  say(isTouch ? '🐦 You are a bird! Throttle up climbs, down dives; steer to turn' : '🐦 You are a bird! W climbs, S dives, A and D turn', 7);
}
/** Back to where he left his body: his boat, or his house. */
function land(): void {
  if (!bird) return;
  if (bird.swim) { // the other one carries on from there
    Object.assign(croc, { x: bird.x, z: bird.z, yaw: bird.yaw, haunt: 0 });
    flee(croc);
    if (haul) say(`🐊 ${haul} slipper${haul > 1 ? 's' : ''}! Your best is ${bestHaul}`, 5);
  }
  bird = null;
  kite.root.visible = false;
  setEyes(false);
  const { distance, home: back, minDistance, maxDistance } = perched;
  Object.assign(orbit, { yaw: 0, distance });
  Object.assign(orbitControl.limits, { minDistance, maxDistance });
  orbitControl.home.distance = back;
  driver.visible = !ashore;
  document.body.classList.toggle('ashore', !!ashore);
}
let beat = 0;
function stepFlight(b: Bird, dt: number, throttle: number, steer: number): void {
  stepBird(b, throttle < 0 ? throttle / -BOAT.reverse : throttle, steer, dt, (x, z) => Math.max(landHeight(x, z), waterAt(x, z, sea, wake, 0).height));
  if (Math.hypot(b.x - boat.pos[0], b.z - boat.pos[2]) > 30) waved.delete('perch');
  // Hard strokes to climb; gliding, a few now and then.
  const effort = Math.max(0.12 + 0.3 * Math.max(0, Math.sin(t * 0.7)), Math.min(1, b.pitch * 2));
  beat += dt * (5 + 7 * effort);
  kite.flap(b.pitch < -0.2 ? 0.25 : Math.sin(beat) * effort);
  kite.root.position.set(b.x, b.y, b.z);
  kite.root.rotation.set(-b.pitch, b.yaw, b.roll);
  kite.root.visible = !eyes;
}
function drawBeacon(): void {
  duty.visible = police;
  fireDuty.visible = fireman;
  rescueDuty.visible = rescuer;
  if (!serving()) return;
  neonGlow.set((police ? dutyLamps : rescuer ? rescueLamps : fireEngine.beacon)(siren, lampsOn)).multiplyScalar(siren ? 1 : 0.55);
}

const [eyeAt, level, look] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
const UP = new THREE.Vector3(0, 1, 0);
/** The share of its distance the view can stand back, on foot among houses. */
let roomy = 1;
/** How fast time goes, 1 as ever. */
let slowly = 1;
function aimCamera(heading: number): void {
  walker.root.visible = false;
  if (scope && (bird || ashore || fishing.on || mySwim)) toggleScope(false);
  if (hosing && (bird || ashore || fishing.on || mySwim)) setHosing(false);
  if (scope) return lookThrough(scope);
  if (hosing) return aimHose(heading);
  setEyes(orbitWas ? fromHelm : (firstPerson && !mySwim && !jump && (!climb || climb.sat === 1)) || (!bird && !jump && inHouse()));
  if (orbitWas && comeRound !== null && !eyes) {
    const off = Math.atan2(Math.sin(comeRound - orbit.yaw), Math.cos(comeRound - orbit.yaw));
    orbit.yaw += off * 0.14;
    if (Math.abs(off) < 0.01) comeRound = null;
  }
  const afoot = !bird && (!!ashore || fishing.on || !!mySwim);
  // Through his own eyes he sees the rod, not himself.
  walker.root.visible = fishing.on || (afoot && !eyes);
  walker.trunk.visible = !eyes;
  const facing = bird ? heading : ashore ? ashore.yaw + axes(ashore) : fishing.on ? camHeading : heading;
  if (ashore && !bird) camHeading = facing;
  if (!eyes) {
    if (bird) eyeAt.set(bird.x, bird.y + 0.4, bird.z);
    else if (afoot) eyeAt.copy(walker.root.position).y += 1.35;
    else eyeAt.set(boat.pos[0], boat.pos[1] + 1, boat.pos[2]);
    // Between the houses the view comes in close at once, and eases back out.
    const back = orbit.distance * Math.cos(orbit.pitch);
    const clear = ashore && !bird && !climb && !jump && orbit.distance * Math.sin(orbit.pitch) < 4 ? viewRoom(eyeAt.x, eyeAt.z, camHeading + orbit.yaw, back, ashore.town ? undefined : homeHouses()) / back : 1;
    roomy = Math.min(clear, roomy + 0.02);
    if (climb) {
      // Close behind him while he climbs; free again on the crown.
      eyeAt.y += (HIP + 0.3 - 1.35) * climb.on;
      const own = 1 - THREE.MathUtils.smoothstep(climb.on, 0, 1) * (1 - THREE.MathUtils.smoothstep(climb.sat, 0, 1));
      const mixed = (at: number, free: number) => at + (free - at) * own;
      // Higher up it drops below him, to look in under the fronds.
      const [yaw, pitch, far] = [camHeading + mixed(0, orbit.yaw), mixed(0.2 - 0.62 * THREE.MathUtils.smoothstep(weight(climb).aloft, 0.3, 0.85), orbit.pitch), mixed(CLIMB_FROM, orbit.distance)];
      camera.position.set(eyeAt.x - Math.sin(yaw) * Math.cos(pitch) * far, eyeAt.y + Math.sin(pitch) * far, eyeAt.z - Math.cos(yaw) * Math.cos(pitch) * far);
      return camera.lookAt(eyeAt);
    }
    return orbitCamera(camera, eyeAt, camHeading + orbit.yaw, orbitWas ? Math.max(0.05, orbit.pitch) : orbit.pitch, orbit.distance * roomy * (calm.matches ? 1 : 0.6 + 0.4 * slowly));
  }
  level.setFromAxisAngle(UP, facing);
  if (bird?.swim) eyeAt.set(0, 0.55, 1.3).applyQuaternion(level).add(buaya.root.position);
  else if (bird) eyeAt.set(0, 0.2, 0.5).applyQuaternion(level).add(kite.root.position);
  else if (afoot) eyeAt.set(0, 1.58, 0.1).applyQuaternion(level).add(walker.root.position);
  else {
    const [x, y, z] = helmOf(rig.boat);
    eyeAt.set(x, y + 1.04, z + 0.2).applyQuaternion(boatGroup.quaternion).add(boatGroup.position);
    level.slerp(boatGroup.quaternion, 0.45); // the head steadies itself against the roll
  }
  camera.position.copy(eyeAt);
  camera.quaternion.copy(level).multiply(look.setFromEuler(new THREE.Euler(-orbit.pitch, orbit.yaw + Math.PI, 0, 'YXZ')));
}

/** How much of the throttle the keys give with Shift held: for holding her at the stairs. */
const GENTLE = 0.3;

function frame() {
  const now = performance.now() / 1000;
  // Time itself slows as a hand closes on a chicken.
  slowly = jump ? pace(jump) : 1;
  const dt = Math.min(now - last, 0.1) * slowly;
  acc = Math.min(acc + dt, 0.5);
  last = now;

  const keyThrottle = held.has('KeyW') || held.has('ArrowUp') ? 1 : held.has('KeyS') || held.has('ArrowDown') ? BOAT.reverse : 0;
  const gently = held.has('ShiftLeft') || held.has('ShiftRight') ? GENTLE : 1;
  const keySteer = held.has('KeyA') || held.has('ArrowLeft') ? -1 : held.has('KeyD') || held.has('ArrowRight') ? 1 : 0;
  // Keyboard wins when used; otherwise the touch sliders drive. Reverse is
  // capped at BOAT.reverse, matching the keyboard's S key.
  const waiting = race !== null && race.t < 0; // for the starting signal
  const throttle = waiting ? 0 : crew ? pull(crew) : keyThrottle !== 0 ? keyThrottle * (ashore || bird ? 1 : gently) : touchInput.throttle > 0 ? touchInput.throttle : touchInput.throttle * -BOAT.reverse;
  const steer = keySteer !== 0 ? keySteer : touchInput.steer;
  const input = ashore || bird || fishing.on || shoot || snaring ? helm(0, 0) : helm(throttle, steer);
  if (bird?.swim) stepPaddle(bird, dt, throttle < 0 ? throttle / -BOAT.reverse : throttle, steer);
  else if (bird) stepFlight(bird, dt, throttle, steer);
  else if (ashore && !fishing.on) stepAshore(ashore, dt, throttle, steer);
  pumpInput({ throttle: input.throttle, steer: fishing.on || bird || shoot ? 0 : steer });
  updateAudio(input.throttle, horizontalSpeed(boat));

  // The boat is always simulated here, so it answers the helm at once. Online, the server
  // runs the same simulation with the authority, and its snapshots correct this one.
  if (WATER[waterMode] === 'auto' && lightWater !== isLight()) paintWaves(); // the picture has changed level
  while (acc >= STEP) {
    tick(input);
    acc -= STEP;
    if (connected) predictor.record(sea, boat);
  }

  if (phonePage === 'boat' && serviceAt(boat.pos[0], boat.pos[2], 0)?.kind !== 'workshop') openPhone(null); // she has left
  if (taxi.options.wear !== wearOf(fitted().hull)) {
    dressUp();
    showLook();
  }
  stepWeather(dt);
  updateRemoteBoats();
  drawRivals();
  drawCrew();
  drawTraffic(dt);
  const day = skyAt(hourNow()).day;
  spray(boat, dt, 1, boat.omega[1], Math.abs(input.throttle));
  slam(dt);
  if (!net) for (const f of fleet) if (f.wake) spray(f.v.body, dt, 0.35);
  for (const b of [...remoteBoats.values(), ...rivals]) spray(b.pose, dt, 0.35);

  boatGroup.position.set(boat.pos[0], boat.pos[1], boat.pos[2]);
  boatGroup.quaternion.set(boat.q[0], boat.q[1], boat.q[2], boat.q[3]);
  boatGroup.updateMatrixWorld();
  drawBeacon();
  showMode();
  setHull(boatGroup.matrixWorld, HULLS[fitted().boat].shape, neonGlow, bigLamp() ? 1 : 0.6, !!HULLS[fitted().boat].hovers);
  if (HULLS[rig.boat].hovers && !ashore) jets(dt, Math.abs(input.throttle));
  spotlight.intensity = (bigLamp() ? 420 : 170) * (1 - day);
  setBeam(1 - day);
  updateOcean(sea, bird?.x ?? boat.pos[0], bird?.z ?? boat.pos[2], [wake, ...[...remoteBoats.values(), ...rivals].map((r) => r.wake), ...trafficWakes()]);

  rowing += (Math.min(1, Math.abs(input.throttle)) - rowing) * (1 - Math.exp(-dt * 4));
  // In a race the paddles go in on the beat.
  if (crew) strokes = crew.phase;
  else strokes += dt * (0.3 + 0.8 * rowing) * Math.min(1, rowing * 5);
  taxi.stroke(strokes, rowing);
  if (HULLS[fitted().boat].wings) taxi.root.getObjectByName(AIRSCREW)?.rotateZ(dt * (ashore || rig.fuel <= 0 ? 0 : flight ? 34 : 7 + 27 * Math.min(1, Math.abs(input.throttle))));
  engineAngle += ((ashore || bird || fishing.on ? 0 : steer) * BOAT.maxSteer - engineAngle) * (1 - Math.exp(-dt * 12));
  taxi.engine.rotation.y = engineAngle;
  floatMoored((x, z) => waterAt(x, z, sea, wake, 0).height, bird?.x ?? boat.pos[0], bird?.z ?? boat.pos[2], camera, isLight() ? 130 : 420);
  debris.forEach(({ body: { pos, q } }, i) => {
    flotsam[i % flotsam.length].setMatrixAt(Math.floor(i / flotsam.length), pieceAt.makeRotationFromQuaternion(pieceTurn.set(q[0], q[1], q[2], q[3])).setPosition(pos[0], pos[1], pos[2]));
  });
  for (const mesh of flotsam) mesh.instanceMatrix.needsUpdate = true;
  recycleFar();
  frameTime = dt;
  listen(dt);
  driverOut();
  if (driver.visible) shaken(boatman, mySway, grip, 0, 1.6);
  syncPassengers();
  updateHud(prompt);

  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(boatGroup.quaternion);
  const heading = bird ? bird.yaw : Math.atan2(fwd.x, fwd.z);
  const wrap = Math.atan2(Math.sin(heading - camHeading), Math.cos(heading - camHeading));
  if (!fishing.on) camHeading += wrap * (1 - Math.exp(-dt * 2.5));
  stepFishing(dt, caught ? 0 : keySteer || stick.x);

  aimCamera(heading);
  stepShoot();
  stepSnare();
  meetAuditor();
  stepBookings();
  stepGoods(dt);
  stepFood();
  shakePhone();
  drawHens(dt);
  drawPalms(dt);
  home.update(camera.position, (x, z) => waterAt(x, z, sea, wake, 0));
  stirMonkeys(sea, bird?.x ?? boat.pos[0], bird?.z ?? boat.pos[2], day);
  drawBuaya(dt, day);
  floatBuoys((x, z) => waterAt(x, z, sea).height, camera.position);
  fireflies(t, day, camera.position, renderer.domElement.height);
  birds.draw(sea, bird?.x ?? boat.pos[0], bird?.z ?? boat.pos[2], day);
  drawShow(dt);
  if (devEye) {
    camera.position.set(...devEye[0]);
    camera.lookAt(...devEye[1]);
  }
  drawRain(dt, camera.position, air.rain, day, air.wind);
  splash.draw(t, day, renderer.domElement.height);

  flyFlags(scene, camera.position, sea, dt, air.wind, FLAGS[picture()]);

  if (!busy()) studio.step(dt); // it paints on the same canvas, which would wipe the picture that is up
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
  void setUpInbox();
  // He carries on in the service he last worked for.
  if (!firstTrip && !serving() && rig.papers.job !== 'taxi') become(rig.papers.job);
  const splash = document.getElementById('loading')!;
  loadBar.style.scale = '1 1';
  splash.classList.add('gone');
  setTimeout(() => splash.remove(), 700);
}
setUpApp(() => say('✨ A new version is ready: stop to update, or see Settings', 6), copyProgress);
void start();
