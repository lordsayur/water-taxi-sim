import { NO_CASH, feeOn } from './berangan';
import type { Dock } from './docks';
import type { Balance } from './ragdoll';
import { ALOFT, PICTURES, PORTRAIT, SHOTS, TOURS, UNSEEN_BONUS } from './tours';

/** Seats on the standard boat. */
export const MAX_ABOARD = 4;
/** Seconds a passenger takes over the bow and the stair, on or off the boat. */
export const TRANSFER_TIME = 4.5;
/** Seconds between one passenger setting off and the next: they go in single file. */
export const TRANSFER_GAP = 1;
/** How far of that walk whoever is called comes down to meet the boat, seconds: short of the edge, where they would stop to look (LOOK in boarding.ts). */
export const MEET = 1.55;
/** Share of the way off at which a passenger's feet are on the stair (boarding runs it in
 * reverse). The client paces the walk to it, so what is seen and what counts agree. */
export const ON_STAIR = 0.6;
/** Share of the way on by which they are over her rail and in the boat. */
export const IN_BOAT = 0.6;
/** Metres per second a customer walks through the village. A brisk pace, so
 * even a building at the far end of a village spine reaches the Tambing in a
 * reasonable time. */
export const WALK_SPEED = 4.5;
/** Seconds a customer waits at the Tambing before giving up and going home. */
export const WAIT_TIMEOUT = 90;
/** Seconds between customers arriving at a dock, randomised in this range. */
export const SPAWN_MIN = 5;
export const SPAWN_MAX = 14;
/** Most customers that will queue at one Tambing. */
export const MAX_WAITING = 3;
/** After dark: fewer people about, one at a stair at most, and they pay more to get home. */
export const NIGHT = { from: 19, to: 5.5, wait: 2.5, queue: 1, pay: 1.8 };
/** Arcade, the player's choice: this share of the time between customers and so many times their patience. Nobody minds rain, cash or the dark, and whoever fits gets in by themselves. */
export const ARCADE = { wait: 0.45, patience: 3 };
/** Whether an hour of the real clock, 0 to 24, is night. */
export const isNight = (hour: number): boolean => hour >= NIGHT.from || hour < NIGHT.to;

/** Where a customer is in its village-to-village journey. */
export type CustomerPhase =
  | 'arriving' // walking from a village building to the Tambing
  | 'waiting' // waiting at the Tambing to be picked up
  | 'boarding' // walking up the stair onto the boat
  | 'aboard' // settled on the boat
  | 'unloading' // walking down the stair to the Tambing
  | 'overboard' // in the river, waiting to be fished out
  | 'departing'; // walking from the Tambing back to a building

export interface Customer {
  id: number;
  /** Dock (village) they start in; a random building there is their origin. */
  from: number;
  /** Dock they want to reach; a random building there is their destination. */
  to: number;
  boardedAt: number;
  phase: CustomerPhase;
  /** When the current walk started, and how long it takes. */
  moveAt: number;
  moveDur: number;
  /** Origin building index in the `from` village, and destination in `to`. */
  building: number;
  destBuilding: number;
  /** Which village/building the current departing walk heads back to. */
  legDock: number;
  legBuilding: number;
  /** When the customer reached the Tambing and started waiting. */
  waitSince: number;
  /** Seat on the boat, theirs from the moment they start to board. */
  seat: number;
  /** Shirt hue in [0, 1), randomised at spawn. */
  shirt: number;
  /** A new player's first fare: waits however long it takes, and no rival takes them. */
  first?: boolean;
  /** Set out after dark, so pays the night fare. */
  night?: boolean;
  /** A visitor; they board on the city side only. */
  tourist?: boolean;
  /** Pays with berangan and carries no cash. */
  cashless?: boolean;
  /** Index into TOURS: sights to see and back to the same jetty, instead of a trip. */
  tour?: number;
  /** Next sight of the tour. */
  stop?: number;
  /** Has been up in the seaplane: tourists pay for that. */
  flown?: boolean;
  /** Pictures taken at this stop, and seconds into the next one. */
  pics?: number;
  film?: number;
  /** The crocodile took fright while they were watching him. */
  startled?: boolean;
  /** Wearing one of the boat's life vests. */
  vest?: boolean;
  /** Already on a police ticket for having none. */
  fined?: boolean;
  /** Has been in the river: pays half, and no tip. */
  soaked?: boolean;
  /** In the river the crocodile came for them (shared/croc.ts); and got a slipper. Fished out before that, they are grateful. */
  hunted?: boolean;
  robbed?: boolean;
  /** Sen they add for something special. */
  extra?: number;
  /** The bomoh buaya, whom the crocodile listens to. */
  bomoh?: boolean;
  /** The player means to take them; when they were called down for it; and how far down the steps they
   * have come, in seconds of the walk aboard. */
  picked?: boolean;
  called?: number;
  down?: number;
  /** On their feet between seat and stair (shared/boarding.ts). */
  balance?: Balance;
  /** Waiting at the edge for the boat to come closer or lie quieter. */
  wary?: boolean;
  /** Where they fell in, and when. */
  fell?: { x: number; z: number; at: number };
}

/** One village building a customer can walk to or from, with its bridge route. */
export interface BuildingPoint {
  /** World [x, z] centre of the building. */
  centre: [number, number];
  /** Bridge waypoints from the building to the spine's Tambing end. */
  path: [number, number][];
}

/** One village's walkable points: the Tambing wait spot and every building. */
export interface DockLayout {
  /** World [x, z] where customers wait at the Tambing (its stair deck end). */
  wait: [number, number];
  /** Each building a customer can walk to or from. */
  buildings: BuildingPoint[];
}

export interface GameState {
  elapsed: number;
  score: number;
  delivered: number;
  /** Customers standing at a Tambing, settled. */
  waiting: Customer[];
  /** Customers walking: arriving, boarding, unloading or departing. */
  moving: Customer[];
  /** Customers settled on the boat. */
  aboard: Customer[];
  /** Customers in the water. */
  overboard: Customer[];
  /** It is raining, and whether this boat has a roof: nobody boards an open boat in the rain. */
  rain: boolean;
  roof: boolean;
  /** This boat takes berangan (shared/berangan.ts). */
  cashless: boolean;
  /** There is a crocodile about: visitors ask to see him, and the bomoh travels. */
  croc: boolean;
  /** It is night by the real clock, whatever hour the river is showing. */
  night: boolean;
  /** Easier to get customers: see ARCADE. */
  arcade: boolean;
  /** The boat is in the air. */
  aloft: boolean;
  /** Passengers this boat can take. */
  seats: number;
  nextId: number;
  /** The dock whose stair the bow is on, or null. */
  docked: number | null;
  /** Time the next customer arrives at each dock, parallel to `docks`. */
  spawnAt: number[];
}

export type GameEvent =
  | { type: 'pickup'; customer: Customer }
  | { type: 'delivery'; customer: Customer; fare: number; /** What berangan kept of it. */ fee: number }
  | { type: 'gaveup'; customer: Customer }
  /** A stop done with, whether they want one of themselves there too, and where it is. */
  | { type: 'sight'; customer: Customer; name: string; left: number; portrait: boolean; x: number; z: number }
  | { type: 'picture'; customer: Customer; n: number; of: number; sen: number }
  /** Lost their footing on the way on or off. */
  | { type: 'slipped'; customer: Customer }
  | { type: 'rescued'; customer: Customer }
  | { type: 'lost'; customer: Customer };

const round10 = (n: number) => Math.round(n / 10) * 10;
/** Still has sights to see, so not to be put ashore yet. */
export const touring = (c: Customer): boolean => c.tour !== undefined && (c.stop ?? 0) < TOURS[c.tour].stops.length;
/** Who is seen to next of those aboard: the one the player `chose`, else a tour, else whoever has the least way to go. */
export const nextOff = (aboard: Customer[], chose: number | null, away: (c: Customer) => number): Customer | undefined =>
  aboard.find((c) => c.id === chose) ?? aboard.find(touring) ?? [...aboard].sort((a, b) => away(a) - away(b))[0];
const tripMetres = (c: Customer, docks: Dock[]): number => {
  const way = [docks[c.from].pos, ...(c.tour === undefined ? [] : TOURS[c.tour].stops.map((s) => [s.x, 0, s.z])), docks[c.to].pos];
  return way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - way[i][0], p[2] - way[i][2]), 0);
};

/** The agreed fare in sen (NIGHT.pay times as much after dark): B$1 plus B$0.50 per 100 m between the two Tambings, or for a tour
 * B$30 plus B$8 per 100 m round the sights. Tourists who have flown pay ALOFT.fare times that. */
export function quoteFor(c: Customer, docks: Dock[]): number {
  const k = (c.night ? NIGHT.pay : 1) * (c.tourist && c.flown ? ALOFT.fare : 1);
  if (c.tour !== undefined) return round10(k * (3000 + 8 * tripMetres(c, docks)));
  return round10(k * (100 + 5 * tripMetres(c, docks)));
}

/** What the trip pays: the quote, plus up to 50% tip for a quick ride (full tip
 * at the expected time, none at twice that). Expected = distance at 7 m/s + 20 s, and time for the pictures on a tour. Half for a soaking,
 * unless it was out of the crocodile's reach: then half as much again. */
export function fareFor(c: Customer, docks: Dock[], now: number): number {
  const extra = c.extra ?? 0;
  if (c.soaked) return round10(quoteFor(c, docks) * (c.hunted && !c.robbed ? 1.5 : 0.5)) + extra;
  const posing = c.tour === undefined ? 0 : TOURS[c.tour].stops.reduce((sum, s) => sum + (s.wild ? 110 : 45), 0);
  const expected = tripMetres(c, docks) / 7 + 20 + posing;
  const tip = Math.min(1, Math.max(0, 2 - (now - c.boardedAt) / expected));
  return round10(quoteFor(c, docks) * (1 + 0.5 * tip)) + extra;
}

/** Progress of a customer's current walk, 0 at the start, 1 at the end. */
export function transferProgress(customer: Customer, now: number): number {
  if (customer.moveDur <= 0) return 1;
  return Math.max(0, Math.min(1, (now - customer.moveAt) / customer.moveDur));
}

function walkSeconds(a: [number, number], b: [number, number]): number {
  return Math.max(0.8, Math.hypot(a[0] - b[0], a[1] - b[1]) / WALK_SPEED);
}

/** Total length of a polyline. */
function polylineLength(nodes: [number, number][]): number {
  let d = 0;
  for (let i = 1; i < nodes.length; i++) d += Math.hypot(nodes[i][0] - nodes[i - 1][0], nodes[i][1] - nodes[i - 1][1]);
  return d;
}

/**
 * The bridge waypoints a customer walks between a village building and the
 * Tambing wait spot: the building's bridge path (building -> its receiver ->
 * spine -> spine end), with the wait spot appended so the walk ends on the
 * Tambing deck. Reversed when walking out of the village. Walking this keeps the
 * customer on the bridges, never over the water.
 */
export function villageWalk(layout: DockLayout, building: number, toWait: boolean): [number, number][] {
  const b = layout.buildings[building];
  const path = b?.path ?? [layout.wait];
  return toWait ? [...path, layout.wait] : [layout.wait, ...[...path].reverse()];
}

/** Share of trips that cross between land and the water villages: people go to town for
 * work, school and the market, and home again; hardly ever house to house. */
const CROSSING = 0.9;

function randomOther(from: number, docks: Dock[]): number {
  const others = docks.map((_, i) => i).filter((i) => i !== from);
  const across = others.filter((i) => !!docks[i].land !== !!docks[from].land);
  const choices = across.length && Math.random() < CROSSING ? across : others;
  return choices[Math.floor(Math.random() * choices.length)] ?? from;
}

/** Of the customers setting out from the city: how many are tourists, and how many of those
 * want a tour rather than a ride to a village. */
const TOURISTS = 0.3;
const ON_TOUR = 0.45;
/** And how many locals are the bomoh buaya. */
const BOMOH = 0.02;

function pickIndex(length: number): number {
  return Math.max(0, Math.floor(Math.random() * length));
}

/**
 * Spawn a customer into the village at `from`: they appear at a random building
 * and walk to the Tambing, then wait for a boat. Their destination is another
 * village, with a random building to head to once unloaded.
 */
function spawnCustomer(g: GameState, from: number, docks: Dock[], layouts: DockLayout[], now: number): Customer | null {
  const layout = layouts[from];
  if (!layout || layout.buildings.length === 0) return null;
  const tourist = !!docks[from].land && Math.random() < TOURISTS;
  const tours = TOURS.map((_, i) => i).filter((i) => g.croc || !TOURS[i].stops.some((s) => s.wild));
  const tour = tourist && Math.random() < ON_TOUR ? tours[pickIndex(tours.length)] : undefined;
  const to = tour === undefined ? randomOther(from, docks) : from;
  const building = pickIndex(layout.buildings.length);
  const destLayout = layouts[to] ?? layout;
  const destBuilding = pickIndex(destLayout.buildings.length);
  const c: Customer = {
    id: g.nextId++,
    from,
    to,
    boardedAt: now,
    phase: 'arriving',
    moveAt: now,
    moveDur: Math.max(0.8, polylineLength(villageWalk(layout, building, true)) / WALK_SPEED),
    building,
    destBuilding,
    legDock: from,
    legBuilding: building,
    waitSince: now,
    seat: 0,
    shirt: Math.random(),
    tourist,
    tour,
    stop: 0,
    ...(Math.random() < NO_CASH[tourist ? 'tourist' : 'local'] ? { cashless: true } : {}),
    ...(g.night ? { night: true } : {}),
    ...(g.croc && !tourist && Math.random() < BOMOH ? { bomoh: true } : {}),
  };
  g.moving.push(c);
  return c;
}

/** A new player's first fare: already at the stairs of `from`, a local with cash, for `to`. */
export function firstFare(g: GameState, from: number, to: number, docks: Dock[], layouts: DockLayout[], now: number): void {
  const c = spawnCustomer(g, from, docks, layouts, now);
  if (!c) return;
  g.moving.splice(g.moving.indexOf(c), 1);
  delete c.tour;
  delete c.cashless;
  delete c.bomoh;
  Object.assign(c, { to, destBuilding: pickIndex(layouts[to].buildings.length), tourist: false, first: true, phase: 'waiting' });
  g.waiting.push(c);
}

/** Schedule the next arrival at each dock, staggered so they do not sync up. */
function scheduleSpawn(g: GameState, dock: number, now: number): void {
  g.spawnAt[dock] = now + (SPAWN_MIN + Math.random() * (SPAWN_MAX - SPAWN_MIN)) * (g.arcade ? ARCADE.wait : g.night ? NIGHT.wait : 1);
}

export function createGame(docks: Dock[], layouts: DockLayout[], now = 0): GameState {
  const g: GameState = {
    elapsed: now,
    score: 0,
    delivered: 0,
    waiting: [],
    moving: [],
    aboard: [],
    overboard: [],
    rain: false,
    roof: false,
    cashless: false,
    croc: false,
    night: false,
    arcade: false,
    aloft: false,
    seats: MAX_ABOARD,
    nextId: 1,
    docked: null,
    spawnAt: [],
  };
  for (let i = 0; i < docks.length; i++) scheduleSpawn(g, i, now + i * 1.5);
  return g;
}

/** Customers with a seat: settled, walking on or off, or in the water and wanting it back. */
const seated = (g: GameState): Customer[] => [...g.aboard, ...g.overboard, ...g.moving.filter((c) => c.phase === 'boarding' || c.phase === 'unloading')];

export const seatsFree = (g: GameState): number => g.seats - seated(g).length;

/** Who the player may take aboard now: those waiting at this stair, once it is clear of
 * passengers getting off. */
export function choices(g: GameState): Customer[] {
  if (g.docked === null || g.moving.some((c) => c.phase === 'unloading') || g.aboard.some((c) => c.to === g.docked && !touring(c))) return [];
  return g.waiting.filter((c) => c.from === g.docked);
}

/** Nobody steps into an open boat in the rain. */
export const refusing = (g: GameState): boolean => g.rain && !g.roof && !g.arcade;

/** Someone with no cash passes by a boat that does not take berangan. */
export const cannotPay = (g: GameState, c: Customer): boolean => !!c.cashless && !g.cashless && !g.arcade;

/** Seconds anyone waits before going home. */
export const patience = (g: GameState): number => WAIT_TIMEOUT * (g.arcade ? ARCADE.patience : 1);

/** Not to be taken after all; stepGame walks them back up. */
function letGo(c: Customer): void {
  delete c.picked;
  delete c.called;
}
/** Passengers still to get off at a dock. */
const leaving = (g: GameState, dock: number): number => g.aboard.filter((c) => c.to === dock && !touring(c)).length + g.moving.filter((c) => c.phase === 'unloading' && c.legDock === dock).length;
/** Seats nobody has yet, counting those who get off at `dock` and those picked there. */
export const roomAt = (g: GameState, dock: number): number => seatsFree(g) + leaving(g, dock) - g.waiting.filter((c) => c.picked && c.from === dock).length;

/** Pick a waiting customer, from the boat still on her way in, or leave them after all. They stay where they are until call(). */
export function pick(g: GameState, id: number): boolean {
  const c = g.waiting.find((w) => w.id === id);
  if (!c) return false;
  if (c.picked) letGo(c);
  else if (roomAt(g, c.from) <= 0 || refusing(g) || cannotPay(g, c)) return false;
  else c.picked = true;
  return true;
}
/** Those picked at `dock` come part of the way down, and step aboard once the boat is there. */
export function call(g: GameState, dock: number, now: number): void {
  for (const c of g.waiting) if (c.picked && c.from === dock) c.called ??= now;
}
/** Let go of everyone picked anywhere but at `dock`. */
export function release(g: GameState, dock: number | null): void {
  for (const c of g.waiting) if (c.picked && c.from !== dock) letGo(c);
}

/** Set a customer walking over the stair, behind anyone already on it. */
function transfer(g: GameState, c: Customer, phase: 'boarding' | 'unloading', dock: number, now: number): void {
  const ahead = g.moving.filter((m) => m.phase === phase).map((m) => m.moveAt + TRANSFER_GAP);
  c.phase = phase;
  c.legDock = dock;
  c.moveAt = Math.max(now - (c.down ?? 0), ...ahead); // on from where they stand
  c.moveDur = TRANSFER_TIME;
  delete c.balance;
  letGo(c);
  delete c.down;
  g.moving.push(c);
}

/** Take the chosen waiting customer aboard. False if they will not or cannot come (gone, no seat, no way to pay). */
export function board(g: GameState, id: number, now: number): boolean {
  const c = choices(g).find((w) => w.id === id);
  if (!c || g.docked === null || seatsFree(g) <= 0 || refusing(g) || cannotPay(g, c)) return false;
  const taken = new Set(seated(g).map((s) => s.seat));
  c.seat = 0;
  while (taken.has(c.seat)) c.seat++;
  g.waiting.splice(g.waiting.indexOf(c), 1);
  transfer(g, c, 'boarding', g.docked, now);
  return true;
}

/** Begin a departing walk from the Tambing back into a village building. */
export function startDeparting(c: Customer, legDock: number, legBuilding: number, layouts: DockLayout[], now: number): void {
  const layout = layouts[legDock];
  letGo(c);
  delete c.down;
  c.phase = 'departing';
  c.legDock = legDock;
  c.legBuilding = legBuilding;
  c.moveAt = now;
  c.moveDur = layout ? Math.max(0.8, polylineLength(villageWalk(layout, legBuilding, false)) / WALK_SPEED) : 1;
}

export function stepGame(
  g: GameState,
  docked: number | null,
  docks: Dock[],
  layouts: DockLayout[],
  now: number,
  dt: number,
): GameEvent[] {
  g.elapsed += dt;
  const events: GameEvent[] = [];
  g.docked = docked;

  // The boat left the stair mid-transfer. Whoever is already across, on the stair getting off
  // or in the boat getting on, carries on; the rest step back to where they were.
  for (let i = g.moving.length - 1; i >= 0; i--) {
    const c = g.moving[i];
    if ((c.phase !== 'boarding' && c.phase !== 'unloading') || c.legDock === docked) continue;
    if (transferProgress(c, now) >= (c.phase === 'unloading' ? ON_STAIR : IN_BOAT)) continue;
    g.moving.splice(i, 1);
    if (c.phase === 'boarding') {
      // Up the steps again, to come as soon as she is back.
      Object.assign(c, { phase: 'waiting', picked: true, called: now, down: Math.max(0, Math.min(MEET, now - c.moveAt)) });
      g.waiting.push(c);
    } else {
      c.phase = 'aboard';
      g.aboard.push(c);
    }
  }

  // Finish any walk that is due. Boarding settles the customer aboard; unloading
  // scores the fare and sends them walking back into the village.
  for (let i = g.moving.length - 1; i >= 0; i--) {
    const c = g.moving[i];
    if (now - c.moveAt < c.moveDur) continue;
    if (c.phase === 'arriving') {
      g.moving.splice(i, 1);
      if (g.waiting.filter((w) => w.from === c.from).length >= MAX_WAITING) continue; // queue full: turn away
      c.phase = 'waiting';
      c.waitSince = now;
      g.waiting.push(c);
    } else if (c.phase === 'boarding') {
      g.moving.splice(i, 1);
      c.phase = 'aboard';
      c.boardedAt = now; // the fare clock runs from here, not from the spawn
      g.aboard.push(c);
      events.push({ type: 'pickup', customer: c });
    } else if (c.phase === 'unloading') {
      const fare = fareFor(c, docks, now);
      const fee = c.cashless && g.cashless ? feeOn(fare) : 0;
      g.score += fare - fee;
      g.delivered++;
      events.push({ type: 'delivery', customer: c, fare, fee });
      // Walk on to a random building in the destination village.
      g.moving.splice(i, 1);
      startDeparting(c, c.to, c.destBuilding, layouts, now);
      g.moving.push(c);
    } else if (c.phase === 'departing') {
      g.moving.splice(i, 1); // gone for good
    }
  }

  // A waiting customer who has stood too long gives up and heads home. Their patience
  // holds while a boat is at the stair, or coming for them.
  for (let i = g.waiting.length - 1; i >= 0; i--) {
    const c = g.waiting[i];
    if (c.from === docked || c.picked) c.waitSince += dt;
    if (c.first || now - c.waitSince < patience(g)) continue;
    g.waiting.splice(i, 1);
    events.push({ type: 'gaveup', customer: c });
    startDeparting(c, c.from, c.building, layouts, now);
    g.moving.push(c);
  }

  // New customers trickle out of the village toward the Tambing.
  for (let i = 0; i < docks.length; i++) {
    if (now < g.spawnAt[i]) continue;
    // Count those still walking in too, or they arrive to a full queue and vanish.
    const queued = g.waiting.filter((c) => c.from === i).length + g.moving.filter((c) => c.phase === 'arriving' && c.from === i).length;
    if (queued >= (g.night && !g.arcade ? NIGHT.queue : MAX_WAITING)) {
      scheduleSpawn(g, i, now); // full; check again later
      continue;
    }
    spawnCustomer(g, i, docks, layouts, now);
    scheduleSpawn(g, i, now);
  }

  // At their stop, passengers get off by themselves. Getting on is the player's call: pick() and call().
  if (docked !== null) {
    for (const c of g.aboard.filter((a) => a.to === docked && !touring(a))) {
      g.aboard.splice(g.aboard.indexOf(c), 1);
      transfer(g, c, 'unloading', docked, now);
    }
  }
  // In arcade nobody has to be asked, but a tour takes a while: that stays the player's choice.
  if (g.arcade && docked !== null) for (const c of g.waiting) {
    if (c.from !== docked || c.picked || c.tour !== undefined || roomAt(g, docked) <= 0) continue;
    c.picked = true;
    c.called = now;
  }
  // Whoever is called comes down in single file, once nobody has to get past them, and steps aboard when she is there.
  const called = g.waiting.filter((c) => c.called !== undefined).sort((a, b) => a.called! - b.called!);
  for (const c of called) board(g, c.id, now);
  for (const c of g.waiting) {
    const place = called.filter((o) => o.from === c.from && g.waiting.includes(o)).indexOf(c);
    const to = place < 0 || leaving(g, c.from) ? 0 : Math.max(0, MEET - place * TRANSFER_GAP);
    const down = c.down ?? 0;
    if (down !== to) c.down = down < to ? Math.min(to, down + dt) : Math.max(to, down - dt);
  }

  return events;
}

/** The first of those waiting at a dock runs home, frightened. */
export function scareOff(g: GameState, dock: number, layouts: DockLayout[], now: number): Customer | null {
  const c = g.waiting.find((w) => w.from === dock);
  if (!c) return null;
  g.waiting.splice(g.waiting.indexOf(c), 1);
  startDeparting(c, c.from, c.building, layouts, now);
  g.moving.push(c);
  return c;
}

/** Tourists aboard at a sight take their pictures, while the boat, at (x, z) doing `speed`, lies still enough, or from the air as she passes. A `wild` one is
 * where `beast` is: there they want closer and closer ones, while he is up and `easy`; without one, its usual place will do. */
export function stepTours(g: GameState, x: number, z: number, speed: number, dt: number, beast?: { x: number; z: number; up: boolean; easy: boolean }, random = Math.random): GameEvent[] {
  if (g.aloft) for (const c of g.aboard) c.flown = true;
  return g.aboard.filter(touring).flatMap((c): GameEvent[] => {
    const { stops } = TOURS[c.tour!];
    const s = stops[c.stop ?? 0];
    const wild = s.wild && beast;
    const at = wild || s;
    const d = Math.hypot(x - at.x, z - at.z);
    const n = c.pics ?? 0;
    const done = (): GameEvent => {
      c.stop = (c.stop ?? 0) + 1;
      c.pics = c.film = 0;
      return { type: 'sight', customer: c, name: s.name, left: stops.length - c.stop, portrait: !g.aloft && random() < PORTRAIT.asks, x: at.x, z: at.z };
    };
    if (wild && n && d > 60) return [done()]; // driven off with what they have
    if (!(wild ? wild.up && wild.easy && d <= SHOTS[n].within : g.aloft ? !s.wild && d <= ALOFT.within : speed < PICTURES.still && d <= s.r)) return [];
    c.film = (c.film ?? 0) + dt;
    if (c.film < (g.aloft ? ALOFT.each : PICTURES.each)) return [];
    const of = wild ? SHOTS.length : PICTURES.count;
    const last = n + 1 >= of;
    const sen = wild ? SHOTS[n].sen + (last && !c.startled ? UNSEEN_BONUS : 0) : 0;
    c.extra = (c.extra ?? 0) + sen;
    c.pics = n + 1;
    c.film = 0;
    return [{ type: 'picture', customer: c, n: n + 1, of, sen }, ...(last ? [done()] : [])];
  });
}

/** Seconds a passenger can be left in the river before the river patrol fishes them out. */
export const SWIM_TIME = 75;
/** Metres from the boat, and metres per second, at which they can be pulled back in. */
export const REACH = 5;
export const REACH_SPEED = 2;
/** Seconds before anyone thrown can be pulled in: they have to land and come up first. */
export const TUMBLE = 3;

/** Someone goes over the side at (x, z). Null if nobody is aboard. */
export function spill(g: GameState, x: number, z: number, now: number): Customer | null {
  const [c] = g.aboard.splice(pickIndex(g.aboard.length), 1);
  if (c) soak(g, c, x, z, now);
  return c ?? null;
}
/** `c`, already taken off whichever list they were on, is in the river at (x, z). */
export function soak(g: GameState, c: Customer, x: number, z: number, now: number): void {
  Object.assign(c, { phase: 'overboard', soaked: true, fell: { x, z, at: now } });
  g.overboard.push(c);
}

/** Pull in whoever is in reach of a boat at (x, z) doing `speed`; give up those left too long. */
export function stepOverboard(g: GameState, x: number, z: number, speed: number, now: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (const c of [...g.overboard]) {
    const near = speed < REACH_SPEED && now - c.fell!.at > TUMBLE && Math.hypot(c.fell!.x - x, c.fell!.z - z) < REACH;
    if (!near && now - c.fell!.at < SWIM_TIME) continue;
    g.overboard.splice(g.overboard.indexOf(c), 1);
    if (near) {
      c.phase = 'aboard';
      g.aboard.push(c);
    }
    events.push({ type: near ? 'rescued' : 'lost', customer: c });
  }
  return events;
}
