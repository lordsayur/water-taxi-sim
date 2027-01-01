import type { Body } from './boat';
import { createBoat } from './boat';
import { kindle, type Fire } from './fire';
import { DECK_Y, PREFAB_SCALE, measure } from './prefabs';
import { costAt } from './race';
import { VILLAGE_MANIFEST } from './villageManifest';

// What the fire brigade is called to in the villages: a house alight, a kitten on a roof, a snake indoors. Boats on fire
// are shared/fire.ts. Pure; client/main.ts plays them.

export type CallKind = 'house' | 'kitten' | 'snake';
export interface Call {
  kind: CallKind;
  /** The house's middle and the top of its roof. */
  x: number;
  z: number;
  top: number;
  /** Open water beside it. */
  at: [number, number];
  /** The nearest village, as said over the radio. */
  where: string;
  /** For a house alight: its body never moves. */
  fire?: Fire;
  /** The ladder: 0 stowed, 1 up and the kitten down. */
  up: number;
  /** The snake: caught this many times of `GRABS`, what it is doing, and until when. */
  snake?: { got: number; mood: SnakeMood; until: number };
}
/** How near a boat has to lie to its spot, and how still, m/s; seconds the ladder takes. */
export const BESIDE = { within: 12, speed: 1.6, ladder: 6 };
export type SnakeMood = 'hides' | 'looks' | 'turns';
export const GRABS = 3;
/** A house has more in it to burn than a boat, seconds. */
const LONGER = 150;

const HOUSES = VILLAGE_MANIFEST.buildings.filter((b) => /^(house|kedai|restaurant)/.test(b.name));
const FAR = { least: 60, most: 420 };

/** A house with open water by it, not too far from `from`, that `reach` can find a way to. Null if none was found. */
export function newCall(kind: CallKind, from: [number, number], grid: Float32Array, nameOf: (x: number, z: number) => string, reach: (at: [number, number]) => boolean, random = Math.random): Call | null {
  const off = (b: { x: number; z: number }) => Math.hypot(b.x - from[0], b.z - from[1]);
  const about = HOUSES.filter((b) => off(b) > FAR.least && off(b) < FAR.most);
  const some = about.length ? about : [...HOUSES].sort((a, b) => off(a) - off(b)).slice(0, 20);
  for (let tries = 0; tries < 12; tries++) {
    const b = some[Math.floor(random() * some.length)];
    const at = berthBy(b.x, b.z, grid);
    if (!at || !reach(at)) continue;
    const { deck, top } = measure(b.name);
    const call: Call = { kind, x: b.x, z: b.z, top: DECK_Y + (top - (deck ?? 0)) * PREFAB_SCALE, at, where: nameOf(b.x, b.z), up: 0 };
    if (kind === 'house') {
      const body: Body = { ...createBoat([b.x, call.top - 2, b.z], (b.yaw * Math.PI) / 180) };
      call.fire = { ...kindle(body), age: -LONGER };
    }
    if (kind === 'snake') call.snake = { got: 0, mood: 'hides', until: 0 };
    return call;
  }
  return null;
}
/** The nearest open water to a house. */
function berthBy(x: number, z: number, grid: Float32Array): [number, number] | null {
  for (let r = 6; r <= 17; r += 1.5) for (let i = 0; i < 16; i++) {
    const at: [number, number] = [x + Math.cos((i * Math.PI) / 8) * r, z + Math.sin((i * Math.PI) / 8) * r];
    if (costAt(grid, at) <= 2) return at;
  }
  return null;
}

/** The snake turns this way and that. */
export function stepSnake(s: NonNullable<Call['snake']>, now: number, random = Math.random): void {
  if (now < s.until) return;
  s.mood = s.mood === 'turns' ? 'hides' : s.mood === 'hides' ? 'looks' : random() < 0.6 ? 'turns' : 'hides';
  s.until = now + (s.mood === 'turns' ? 1.5 - 0.2 * s.got : 0.9 + random() * 0.9);
}
/** A hand goes out: only from behind does it get hold of her; faced, she is off again. */
export function grab(s: NonNullable<Call['snake']>, now: number): 'got' | 'caught' | 'bit' {
  const hit = s.mood === 'turns';
  s.got = Math.max(0, s.got + (hit ? 1 : -1));
  s.mood = 'hides';
  s.until = now + 1;
  return !hit ? 'bit' : s.got >= GRABS ? 'caught' : 'got';
}
