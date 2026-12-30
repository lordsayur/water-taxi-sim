import type { Body } from './boat';
import { WIND } from './waves';

// The weather: five kinds that turn into one another, and what each does to the river, the air and
// the boat. Pure; client/main.ts runs the clock and client/ocean.ts draws it.

/** Everything 0 to 1, but `sea`, a share of the ordinary waves' height. */
export interface Air {
  rain: number;
  cloud: number;
  mist: number;
  wind: number;
  sea: number;
}
export type WeatherKey = 'clear' | 'breezy' | 'mist' | 'rain' | 'storm';
interface Weather extends Air {
  name: string;
  /** Said when it comes. */
  news: string;
  /** Seconds it stays, at least and at most. */
  lasts: [number, number];
  /** What it turns into, and how likely each is. */
  next: Partial<Record<WeatherKey, number>>;
}
export const WEATHERS: Record<WeatherKey, Weather> = {
  clear: { name: '☀️ Clear', news: '☀️ The sky is clearing', rain: 0, cloud: 0, mist: 0, wind: 0.25, sea: 0.85, lasts: [150, 300], next: { breezy: 4, mist: 2, rain: 3 } },
  breezy: { name: '💨 Windy', news: '💨 The wind is getting up: hold her steady at the stairs', rain: 0, cloud: 0.35, mist: 0, wind: 0.65, sea: 1.3, lasts: [100, 200], next: { clear: 4, rain: 2, storm: 3 } },
  mist: { name: '🌫️ Fog', news: '🌫️ Fog on the river: slow down and watch the map', rain: 0, cloud: 0.4, mist: 1, wind: 0.05, sea: 0.55, lasts: [90, 170], next: { clear: 5, breezy: 1 } },
  rain: { name: '🌧️ Rain', news: '🌧️ Rain!', rain: 0.7, cloud: 1, mist: 0.25, wind: 0.45, sea: 1.1, lasts: [80, 160], next: { clear: 3, mist: 3, storm: 2 } },
  storm: { name: '⛈️ Storm', news: '⛈️ A storm! Big waves: go slowly, and press her to the stairs', rain: 1, cloud: 1, mist: 0.4, wind: 1, sea: 1.8, lasts: [70, 120], next: { rain: 4, breezy: 3 } },
};
export const WEATHER_KEYS = Object.keys(WEATHERS) as WeatherKey[];

/** What comes after `now`, by a throw of `dice` (0 to 1). Fog likes the hours round dawn, storms the afternoon. */
export function nextWeather(now: WeatherKey, hour: number, dice: number): WeatherKey {
  const odds = Object.entries(WEATHERS[now].next).map(([k, w]) => [k as WeatherKey, w * (k === 'mist' ? (hour > 4 && hour < 9 ? 4 : 1) : k === 'storm' && hour > 13 && hour < 19 ? 2 : 1)] as const);
  let left = dice * odds.reduce((sum, [, w]) => sum + w, 0);
  return (odds.find(([, w]) => (left -= w) < 0) ?? odds[odds.length - 1])[0];
}

export const airOf = (k: WeatherKey): Air => {
  const { rain, cloud, mist, wind, sea } = WEATHERS[k];
  return { rain, cloud, mist, wind, sea };
};
/** Seconds each takes to go all the way: clouds come before the rain, and the waves are the last to rise and to fall. */
const TAKES: Air = { rain: 10, cloud: 8, mist: 22, wind: 12, sea: 28 };
export function stepAir(air: Air, to: Air, dt: number): void {
  for (const k of Object.keys(TAKES) as (keyof Air)[]) {
    const most = dt / TAKES[k];
    air[k] += Math.max(-most, Math.min(most, to[k] - air[k]));
  }
}

/** The hardest the wind pushes a boat along, m/s². */
const BLOW = 0.3;
export function blow(boat: Body, wind: number, dt: number): void {
  boat.vel = [boat.vel[0] + WIND.x * BLOW * wind * dt, boat.vel[1], boat.vel[2] + WIND.z * BLOW * wind * dt];
}
