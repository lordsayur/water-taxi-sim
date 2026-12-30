import * as THREE from 'three';
import sceneJson from './scene.manifest.json';
import { HAZE } from './weather';

// What the hour of the day does to the light. Brunei sits on the equator, near enough: up at
// six, down at six, all year. Everything is a blend of three moments (night, low sun, day), so
// any hour works and nothing steps.

const SCENE = sceneJson as unknown as { sun: { color: number[]; intensity: number }; hemisphere: { sky: number[]; ground: number[]; intensity: number } };
const rgb = (c: number[]) => new THREE.Color(c[0], c[1], c[2]);
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: THREE.Color, b: THREE.Color, k: number) => new THREE.Color().lerpColors(a, b, k);

export interface Sky {
  /** The way to the sun, which may be under the horizon. */
  sun: THREE.Vector3;
  /** The way to what lights the scene: the sun, or the moon. Never too low to cast a sane shadow. */
  light: THREE.Vector3;
  lightColor: THREE.Color;
  lightLevel: number;
  sunTint: THREE.Color;
  haze: THREE.Color;
  zenith: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiLevel: number;
  /** 0 at night, 1 by day. */
  day: number;
  /** How much the sun is in one's eyes when facing it: low, but up. */
  glare: number;
}

export function skyAt(hour: number): Sky {
  // The city faces +x across the river and is on the north bank, so east is -z.
  const a = ((hour - 6) / 12) * Math.PI;
  const sun = new THREE.Vector3(0.45, Math.sin(a), -Math.cos(a)).normalize();
  const h = sun.y;
  const day = step(-0.12, 0.2, h);
  const low = Math.exp(-((h / 0.2) ** 2)); // the glow either side of sunrise and sunset
  const isDay = h > 0;
  const light = isDay ? sun.clone() : new THREE.Vector3(0.5, 0.75, 0.45);
  light.y = Math.max(light.y, 0.14);
  light.normalize();
  // The lower it is the more air the light comes through: gold, then a deep orange.
  const warm = mix(new THREE.Color(1, 0.36, 0.12), new THREE.Color(1, 0.56, 0.28), step(0.02, 0.16, h));
  return {
    sun,
    light,
    lightColor: isDay ? mix(warm, rgb(SCENE.sun.color), step(0.02, 0.5, h)) : new THREE.Color(0.55, 0.68, 1),
    lightLevel: isDay ? SCENE.sun.intensity * step(-0.02, 0.35, h) : 1.15 * step(0, 0.25, -h),
    sunTint: mix(new THREE.Color(1, 0.55, 0.25), new THREE.Color(1, 0.9, 0.75), step(0.05, 0.5, h)).multiplyScalar(step(-0.12, 0.02, h)),
    haze: mix(mix(new THREE.Color(0.022, 0.034, 0.062), HAZE, day), new THREE.Color(0.8, 0.45, 0.28), 0.45 * low),
    zenith: mix(mix(new THREE.Color(0.006, 0.011, 0.034), new THREE.Color(0.17, 0.4, 0.78), day), new THREE.Color(0.2, 0.17, 0.36), 0.45 * low),
    hemiSky: mix(new THREE.Color(0.32, 0.42, 0.75), rgb(SCENE.hemisphere.sky), day),
    hemiGround: mix(new THREE.Color(0.1, 0.1, 0.14), rgb(SCENE.hemisphere.ground), day),
    hemiLevel: SCENE.hemisphere.intensity * (0.38 + 0.62 * day),
    day,
    glare: step(-0.04, 0.03, h) * (1 - step(0.12, 0.45, h)),
  };
}
