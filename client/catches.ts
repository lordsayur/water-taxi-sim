import * as THREE from 'three';
import { CATCHES, type CatchKey, type Thing } from '../shared/fishing';
import { coconut } from './palms';
import { PAINT, Solid, place, type V } from './solid';

// Everything that comes out of the river, built in code: fish from one pattern, the rest by hand.
// Metres, at the usual size: nose or front to +z, its good side to ±x, standing on y = 0.

interface FishLook {
  /** Half its depth and half its width, as shares of the length. */
  deep: number;
  wide: number;
  back: string;
  belly: string;
  fin: string;
  tail: 'fork' | 'round' | 'eel';
  /** Whiskers, bars down the side, or spots. */
  barbels?: number;
  bars?: string;
  spots?: string;
  /** Height of the back fin. */
  crest?: number;
}
const FISH: Partial<Record<CatchKey, FishLook>> = {
  tilapia: { deep: 0.2, wide: 0.075, back: '#59646a', belly: '#b9bfb6', fin: '#6b5f63', tail: 'round', bars: '#434b52', crest: 0.09 },
  belanak: { deep: 0.115, wide: 0.075, back: '#6d8089', belly: '#e6ebea', fin: '#8f9a96', tail: 'fork', crest: 0.05 },
  duri: { deep: 0.12, wide: 0.1, back: '#6f7478', belly: '#e5e2d8', fin: '#7d7a78', tail: 'fork', barbels: 4, crest: 0.1 },
  sembilang: { deep: 0.095, wide: 0.075, back: '#4a3d33', belly: '#b79f7f', fin: '#3c3029', tail: 'eel', barbels: 8, crest: 0.04 },
  kitang: { deep: 0.29, wide: 0.075, back: '#8a8f62', belly: '#d8d4a4', fin: '#7a6a3a', tail: 'round', spots: '#2f2c22', crest: 0.09 },
  ungah: { deep: 0.17, wide: 0.085, back: '#9a3a2c', belly: '#e0a58a', fin: '#8a2f25', tail: 'round', crest: 0.09 },
  siakap: { deep: 0.155, wide: 0.08, back: '#6c7a72', belly: '#dfe3da', fin: '#4d5350', tail: 'round', crest: 0.09 },
  kerapu: { deep: 0.17, wide: 0.105, back: '#7c5b3c', belly: '#c9ac84', fin: '#5d4229', tail: 'round', spots: '#b4502c', crest: 0.08 },
  alu: { deep: 0.07, wide: 0.05, back: '#5a7180', belly: '#e9eef0', fin: '#3f4d57', tail: 'fork', bars: '#46596a', crest: 0.05 },
};

/** One metre long, its middle at y = 0. */
function fish(s: Solid, o: FishLook): void {
  const { deep, wide } = o;
  const rows: [z: number, k: number, w: number][] = o.tail === 'eel'
    ? [[-0.48, 0.12, 0.1], [-0.3, 0.4, 0.4], [-0.05, 0.75, 0.75], [0.2, 1, 1], [0.36, 0.9, 1], [0.46, 0.5, 0.7]]
    : [[-0.36, 0.24, 0.2], [-0.24, 0.42, 0.45], [-0.06, 0.85, 0.85], [0.12, 1, 1], [0.28, 0.86, 0.95], [0.4, 0.55, 0.7], [0.48, 0.22, 0.35]];
  const skin = (drop: number, depth: number, width: number, color: string) => s.tube(rows.map(([z, k]): V => [0, -drop * deep * k, z]), rows.map(([, k, w]): [number, number] => [wide * w * width, deep * k * depth]), color, 16, 0.6);
  skin(0, 1, 1, o.back);
  skin(0.3, 0.74, 1.05, o.belly);
  const topAt = (z: number) => {
    const i = Math.max(1, rows.findIndex(([q]) => q >= z));
    const [[a, p], [b, q]] = [rows[i - 1], rows[i]];
    return deep * (p + ((q - p) * (z - a)) / (b - a));
  };
  const fin = (...p: [y: number, z: number][]) => {
    const [a, b, c, d] = p.map(([y, z]): V => [0, y, z]);
    s.quad(a, b, c, d ?? c, o.fin, true);
  };
  const crest = o.crest ?? 0.07;
  const from = o.tail === 'eel' ? -0.44 : -0.24;
  // Back fin in two sails, the first with spines; belly fins; the tail.
  for (const [z0, z1, h] of [[0.2, 0.0, crest], [0.0, from, crest * 0.7]]) {
    fin([topAt(z0) * 0.92, z0], [topAt(z0 - 0.05) + h, z0 - 0.06], [topAt(z1) + h * 0.55, z1 - 0.02], [topAt(z1) * 0.9, z1]);
    for (let i = 0; i < 4; i++) {
      const z = z0 + (z1 - z0) * (0.1 + i * 0.25);
      s.rod([0, topAt(z) * 0.9, z], [0, topAt(z) + h * 0.85, z - 0.03], 0.004, 0.002, o.back, 4);
    }
  }
  fin([-topAt(-0.02) * 0.9, -0.02], [-topAt(-0.08) - crest * 0.7, -0.1], [-topAt(-0.22) - 0.02, -0.24], [-topAt(-0.2) * 0.85, -0.2]);
  if (o.tail === 'fork') {
    for (const e of [-1, 1]) fin([e * 0.045, -0.34], [e * Math.max(0.12, deep * 1.05), -0.53], [e * 0.03, -0.44], [0, -0.36]);
  } else if (o.tail === 'round') {
    const r = Math.max(0.1, deep * 0.72);
    fin([0.05, -0.34], [r, -0.46], [r * 0.6, -0.52], [0, -0.36]);
    fin([-0.05, -0.34], [-r, -0.46], [-r * 0.6, -0.52], [0, -0.36]);
    fin([0, -0.36], [r * 0.6, -0.52], [-r * 0.6, -0.52]);
  } else fin([0.05, -0.36], [0.03, -0.55], [-0.03, -0.55], [-0.05, -0.36]);
  for (const e of [-1, 1]) {
    const x = e * wide;
    s.quad([x * 0.94, -deep * 0.25, 0.24], [x * 1.9, -deep * 0.1, 0.1], [x * 1.8, -deep * 0.55, 0.07], [x * 0.94, -deep * 0.5, 0.2], o.fin, true);
    s.ball([x * 0.66, deep * 0.24, 0.375], 0.026, '#e9d9a0', [0.6, 1, 1], 10);
    s.ball([x * 0.8, deep * 0.24, 0.378], 0.016, '#0c0d0f', [0.7, 1, 1], 8);
    s.tube([[x * 0.92, deep * 0.4, 0.27], [x * 1.0, -deep * 0.05, 0.25], [x * 0.8, -deep * 0.55, 0.28]], [0.006, 0.007, 0.005], o.fin, 5); // gill
    s.tube([[x * 0.1, -deep * 0.13, 0.503], [x * 0.55, -deep * 0.2, 0.44]], [0.007, 0.004], '#4a2d2a', 5); // mouth
    for (let i = 0; i < (o.bars ? 6 : 0); i++) {
      const z = 0.22 - i * 0.085;
      s.tube([[x * 0.3, topAt(z) * 0.95, z], [x * (0.93 - i * 0.05), topAt(z) * 0.45, z], [x * (0.97 - i * 0.06), -topAt(z) * 0.05, z]], [0.008, 0.013, 0.005], o.bars!, 5);
    }
    for (let i = 0; i < (o.spots ? 17 : 0); i++) {
      const [z, y] = [0.26 - ((i * 0.618) % 1) * 0.5, (((i * 0.382) % 1) * 1.3 - 0.5) * 0.72];
      const h = topAt(z);
      const k = h / deep;
      s.ball([x * k * Math.sqrt(1 - y * y) * 1.0, y * h, z], 0.019, o.spots!, [0.35, 1, 1], 7);
    }
    for (let i = 0; i < (o.barbels ?? 0) / 2; i++) {
      const w = 1 + i * 0.35;
      s.tube([[x * 0.3, -deep * (0.1 + i * 0.12), 0.47], [x * 1.1 * w, -deep * (0.3 + i * 0.2), 0.53 - i * 0.02], [x * 1.9 * w, -deep * (0.8 + i * 0.1), 0.46 - i * 0.05]], [0.007, 0.005, 0.002], o.back, 5);
    }
  }
}

const BRASS = '#c99a3a';
const DARK = '#8a6420';
/** Everything that is not of the one pattern, in metres. */
const OTHERS: Partial<Record<CatchKey, (s: Solid) => void>> = {
  buntal(s) {
    s.ball([0, 0.075, 0], 0.075, '#c9b264', [1, 0.95, 1.1], 18);
    s.ball([0, 0.062, 0], 0.074, '#f2efe2', [1.01, 0.86, 1.1], 18);
    for (let i = 0; i < 70; i++) {
      const [y, a] = [1 - ((i + 0.5) / 70) * 2, i * 2.4];
      const r = Math.sqrt(1 - y * y);
      const d: V = [Math.cos(a) * r, y * 0.93, Math.sin(a) * r * 1.1];
      s.rod([d[0] * 0.073, 0.073 + d[1] * 0.073, d[2] * 0.073], [d[0] * 0.09, 0.073 + d[1] * 0.09, d[2] * 0.09], 0.003, 0.0005, '#8d7a3e', 4);
    }
    for (const e of [-1, 1]) {
      s.ball([e * 0.045, 0.108, 0.058], 0.014, '#f4f2e6', [1, 1, 1], 10);
      s.ball([e * 0.052, 0.111, 0.067], 0.008, '#101114', [1, 1, 1], 8);
      s.quad([e * 0.07, 0.085, 0.01], [e * 0.11, 0.1, -0.02], [e * 0.11, 0.065, -0.025], [e * 0.07, 0.065, -0.005], '#a58c42', true);
    }
    s.ball([0, 0.078, 0.084], 0.012, '#d8a08c', [1.2, 0.8, 0.8], 8);
    s.quad([0, 0.09, -0.08], [0, 0.11, -0.115], [0, 0.05, -0.115], [0, 0.07, -0.08], '#a58c42', true);
  },
  ketam(s) {
    s.ball([0, 0.04, 0], 0.05, '#4f5a35', [1.35, 0.45, 0.95], 16);
    s.ball([0, 0.034, 0], 0.05, '#c9b487', [1.3, 0.4, 0.9], 14);
    for (const e of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = 0.02 - i * 0.02;
        s.tube([[e * 0.055, 0.035, z], [e * 0.095, 0.052, z - 0.004 - i * 0.006], [e * 0.115, 0.002, z - 0.012 - i * 0.012]], [0.008, 0.007, 0.002], i % 2 ? '#5d6a3f' : '#6b5a35', 6);
      }
      s.tube([[e * 0.05, 0.036, 0.03], [e * 0.085, 0.04, 0.055], [e * 0.07, 0.04, 0.085]], [0.01, 0.014, 0.013], '#5d6a3f', 8);
      s.ball([e * 0.06, 0.04, 0.095], 0.022, '#b5532c', [0.8, 0.8, 1.2], 10);
      s.tube([[e * 0.068, 0.043, 0.11], [e * 0.058, 0.043, 0.132], [e * 0.042, 0.042, 0.142]], [0.009, 0.007, 0.003], '#d88a4a', 6);
      s.tube([[e * 0.05, 0.04, 0.11], [e * 0.042, 0.04, 0.128], [e * 0.038, 0.04, 0.138]], [0.007, 0.005, 0.002], '#d88a4a', 6);
      s.rod([e * 0.016, 0.05, 0.04], [e * 0.018, 0.064, 0.047], 0.003, 0.003, '#3a3a2a', 5);
      s.ball([e * 0.018, 0.067, 0.048], 0.005, '#0d0d10', [1, 1, 1], 6);
    }
  },
  udang(s) {
    const shell = '#7f9c94';
    for (let i = 0; i < 8; i++) {
      const k = i / 7;
      s.ball([0, 0.026 + 0.012 * Math.sin(k * 2.6), 0.045 - k * 0.12], 0.022 - k * 0.011, i % 2 ? '#93b0a6' : shell, [0.85, 1, 1.05], 10);
    }
    s.tube([[0, 0.034, 0.03], [0, 0.036, 0.07], [0, 0.044, 0.105]], [[0.019, 0.022], [0.013, 0.014], [0.002, 0.003]], '#6f8d88', 10);
    s.tube([[0, 0.046, 0.075], [0, 0.056, 0.115], [0, 0.066, 0.14]], [0.003, 0.0025, 0.0008], '#c26a4a', 5);
    for (const e of [-1, 0, 1]) s.quad([0, 0.02, -0.075], [e * 0.012 - 0.008, 0.016, -0.108], [e * 0.012 + 0.008, 0.016, -0.108], [0, 0.02, -0.075], '#c26a4a', true);
    for (const e of [-1, 1]) {
      // The long blue arms.
      s.tube([[e * 0.014, 0.022, 0.05], [e * 0.045, 0.042, 0.075], [e * 0.055, 0.03, 0.12]], [0.004, 0.0042, 0.0042], '#2458a8', 6);
      for (const f of [-0.5, 0.5]) s.tube([[e * 0.055, 0.03, 0.12], [e * 0.053 + f * 0.012, 0.03, 0.145], [e * 0.048, 0.03, 0.172]], [0.0035, 0.003, 0.001], '#3a78d0', 5);
      for (let i = 0; i < 4; i++) s.tube([[e * 0.012, 0.016, 0.035 - i * 0.016], [e * 0.03, 0.022, 0.034 - i * 0.02], [e * 0.034, 0.001, 0.03 - i * 0.022]], [0.0025, 0.002, 0.001], '#b98a6a', 5);
      s.tube([[e * 0.006, 0.04, 0.09], [e * 0.04, 0.07, 0.13], [e * 0.075, 0.06, 0.02]], [0.0016, 0.0012, 0.0006], '#c26a4a', 4);
      s.ball([e * 0.014, 0.044, 0.078], 0.005, '#101013', [1, 1, 1], 6);
    }
  },
  pari(s) {
    const [top, under] = ['#7a6a4f', '#efe6d4'];
    const rim = Array.from({ length: 21 }, (_, i): [number, number] => {
      const a = (i / 20) * Math.PI * 2;
      const c = Math.cos(a);
      return [Math.sin(a) * 0.29 * (1 - 0.12 * c), c * 0.2 + 0.09 * (1 - Math.abs(Math.sin(a))) * Math.sign(c)];
    });
    for (let i = 0; i < 20; i++) {
      const [[x0, z0], [x1, z1]] = [rim[i], rim[i + 1]];
      const y = (x: number) => 0.012 + 0.03 * Math.abs(x / 0.29) ** 2;
      s.quad([0, 0.065, 0.02], [x0 * 0.5, 0.045, z0 * 0.55], [x1 * 0.5, 0.045, z1 * 0.55], [0, 0.065, 0.02], top, true);
      s.quad([x0 * 0.5, 0.045, z0 * 0.55], [x0, y(x0), z0], [x1, y(x1), z1], [x1 * 0.5, 0.045, z1 * 0.55], i % 2 ? '#6f6048' : top, true);
      s.quad([0, 0.004, 0], [x0, y(x0) - 0.004, z0], [x1, y(x1) - 0.004, z1], [0, 0.004, 0], under, true);
    }
    for (let i = 0; i < 16; i++) {
      const [a, r] = [i * 2.4, 0.06 + ((i * 0.618) % 1) * 0.11];
      s.ball([Math.cos(a) * r * 1.2, 0.05 - r * 0.06, Math.sin(a) * r], 0.011, '#3f7fb5', [1, 0.35, 1], 7);
    }
    s.tube([[0, 0.045, -0.16], [0, 0.06, -0.33], [0.03, 0.05, -0.5]], [0.017, 0.008, 0.002], '#5e513c', 8);
    s.rod([0, 0.063, -0.27], [0, 0.08, -0.33], 0.004, 0.001, '#e9e0cc', 4);
    for (const e of [-1, 1]) s.ball([e * 0.035, 0.068, 0.1], 0.014, '#5e513c', [1, 1, 1], 8), s.ball([e * 0.042, 0.073, 0.106], 0.007, '#101114', [1, 1, 1], 7);
  },

  tin(s) {
    s.lathe([0, 0, 0], [[0.001, 0.002], [0.036, 0.002], [0.037, 0], [0.036, 0.004], [0.036, 0.03], [0.038, 0.032], [0.036, 0.036], [0.036, 0.074], [0.038, 0.076], [0.036, 0.08], [0.036, 0.106], [0.038, 0.11], [0.034, 0.11], [0.034, 0.012], [0.001, 0.012]], '#a5683c', 18);
    s.lathe([0, 0.04, 0], [[0.0372, 0], [0.0372, 0.03]], '#b8433a', 18);
    s.add(new THREE.CircleGeometry(0.036, 18), '#c0a58a', place([0, 0.128, -0.028], [-0.5, 0, 0]));
    s.add(new THREE.CircleGeometry(0.036, 18), '#8f5a34', place([0, 0.128, -0.028], [Math.PI - 0.5, 0, 0]));
  },
  bottle(s) {
    s.lathe([0, 0, 0], [[0.001, 0.004], [0.03, 0], [0.034, 0.008], [0.034, 0.05], [0.031, 0.056], [0.034, 0.062], [0.034, 0.15], [0.026, 0.185], [0.013, 0.205], [0.013, 0.222]], '#a9d4dc', 18);
    s.lathe([0, 0.075, 0], [[0.0345, 0], [0.0345, 0.055]], '#2f74a8', 18);
    s.lathe([0, 0.215, 0], [[0.015, 0], [0.015, 0.02], [0.001, 0.021]], '#e8eef0', 14);
  },
  slipper(s) {
    for (const [y, c] of [[0.008, '#24508a'], [0.02, '#f1efe6']] as const) s.tube([[0, y, -0.115], [0, y, -0.05], [-0.004, y, 0.04], [0, y, 0.1]], [[0.033, 0.0075], [0.036, 0.0075], [0.044, 0.0075], [0.04, 0.0075]], c, 14);
    for (const e of [-1, 1]) s.tube([[0, 0.026, 0.09], [e * 0.03, 0.06, 0.045], [e * 0.04, 0.02, -0.015]], [0.005, 0.007, 0.006], '#24508a', 7);
  },
  noodles(s) {
    s.lathe([0, 0, 0], [[0.001, 0.004], [0.034, 0.002], [0.048, 0.1], [0.05, 0.104], [0.046, 0.104], [0.036, 0.03], [0.001, 0.03]], '#f1ece0', 20);
    s.lathe([0, 0.03, 0], [[0.0386, 0], [0.0452, 0.045]], '#d9402f', 20);
    s.lathe([0, 0.048, 0], [[0.0415, 0], [0.0432, 0.012]], '#f2c33a', 20);
    s.quad([-0.045, 0.106, -0.015], [0.045, 0.106, -0.015], [0.03, 0.15, -0.05], [-0.03, 0.15, -0.05], '#d8dcdc', true);
    s.rod([0.02, 0.05, 0.02], [0.05, 0.17, 0.045], 0.0025, 0.002, '#d8b684', 5);
  },
  tyre(s) {
    s.add(new THREE.TorusGeometry(0.205, 0.08, 12, 28), '#232528', place([0, 0.285, 0], [0, Math.PI / 2, 0]), true);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      s.box([0, 0.285 + Math.sin(a) * 0.283, Math.cos(a) * 0.283], [0.11, 0.026, 0.012], '#17181a', [Math.PI / 2 - a, 0, 0]);
    }
    for (let i = 0; i < 9; i++) s.ball([(i % 2 ? 1 : -1) * 0.055, 0.285 + Math.sin(i * 1.9) * 0.25, Math.cos(i * 1.9) * 0.25], 0.022, i % 3 ? '#5b7a48' : '#b8b1a0', [0.8, 1, 1], 7);
  },
  net(s) {
    for (let i = 0; i < 26; i++) {
      const at = (k: number): V => [Math.sin(i * 2.1 + k * 2.6) * 0.16, 0.05 + 0.07 * Math.abs(Math.sin(i * 1.3 + k * 1.9)), Math.cos(i * 1.7 + k * 2.2) * 0.2];
      s.tube([0, 0.5, 1, 1.5].map(at), [0.006, 0.006, 0.006, 0.006], ['#3f8f7a', '#4aa38c', '#2f6f86'][i % 3], 5);
    }
    for (let i = 0; i < 4; i++) s.ball([Math.sin(i * 2.2) * 0.13, 0.1, Math.cos(i * 2.2) * 0.16], 0.025, i % 2 ? '#e2662a' : '#f1efe6', [1, 1.4, 1], 9);
  },
  handphone(s) {
    s.pad([0, 0.075, 0], [0.012, 0.145, 0.07], 0.005, '#1b1d21');
    for (const e of [-1, 1]) s.pad([e * 0.0062, 0.075, 0], [0.002, 0.132, 0.062], 0.0008, e > 0 ? '#2c4a58' : '#3a3f46');
    for (const [a, b] of [[[0.06, 0.02], [0.13, -0.025]], [[0.09, 0.0], [0.05, -0.028]], [[0.095, -0.004], [0.12, 0.028]]]) s.bar([0.0076, a[0], a[1]], [0.0076, b[0], b[1]], 0.001, 0.001, '#cfe0e6');
    s.tube([[0, 0.14, 0.02], [0.012, 0.155, 0.035], [0.008, 0.11, 0.045]], [0.004, 0.006, 0.002], '#4f7a42', 5); // weed
    s.box([0, 0.004, 0], [0.05, 0.008, 0.06], '#7a4a2a');
  },

  pitis(s) {
    // Strung on a cord between two pegs.
    for (const e of [-1, 1]) s.rod([0, 0, e * 0.075], [0, 0.105, e * 0.075], 0.005, 0.004, '#7a4a2a', 8);
    s.pad([0, 0.006, 0], [0.06, 0.012, 0.19], 0.004, '#8a5a34');
    const at = (k: number): V => [0, 0.1 - 0.032 * (1 - k * k), k * 0.075];
    s.tube([-1, -0.5, 0, 0.5, 1].map(at), [0.0015, 0.0015, 0.0015, 0.0015, 0.0015], '#b04a34', 5);
    for (let i = 0; i < 11; i++) {
      const [, y, z] = at(-0.85 + i * 0.17);
      const tone = ['#8d8f86', '#a7a99c', '#77796f'][i % 3];
      s.add(new THREE.TorusGeometry(0.014, 0.0055, 6, 18), tone, place([0, y - 0.011, z], [0, 1.0 + (i % 3) * 0.35, 0], [1, 1, 0.45]), true);
    }
  },
  celapa(s) {
    s.pad([0, 0.05, 0], [0.11, 0.07, 0.17], 0.012, BRASS);
    s.pad([0, 0.092, 0], [0.116, 0.022, 0.176], 0.008, '#dcb255');
    for (const y of [0.028, 0.07]) s.pad([0, y, 0], [0.114, 0.005, 0.174], 0.002, DARK);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.ball([x * 0.042, 0.009, z * 0.07], 0.01, DARK, [1, 1, 1], 8);
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.add(new THREE.TorusGeometry(0.011, 0.0022, 5, 12), DARK, place([e * 0.056, 0.05, (i - 1) * 0.046], [0, Math.PI / 2, 0]));
    s.lathe([0, 0.1, 0], [[0.04, 0], [0.03, 0.006], [0.008, 0.01], [0.007, 0.016], [0.012, 0.022], [0.001, 0.03]], '#dcb255', 16);
  },
  kettle(s) {
    s.lathe([0, 0, 0], [[0.05, 0], [0.056, 0.006], [0.04, 0.02], [0.07, 0.04], [0.092, 0.08], [0.088, 0.115], [0.06, 0.15], [0.04, 0.165], [0.042, 0.176], [0.03, 0.19], [0.012, 0.2], [0.008, 0.212], [0.013, 0.222], [0.001, 0.234]], BRASS, 24);
    for (const [y, r] of [[0.062, 0.086], [0.1, 0.0925], [0.17, 0.043]]) s.add(new THREE.TorusGeometry(r, 0.003, 6, 26), DARK, place([0, y, 0], [Math.PI / 2, 0, 0]), true);
    s.tube([[0, 0.075, 0.08], [0, 0.1, 0.125], [0, 0.15, 0.145], [0, 0.175, 0.17]], [0.017, 0.012, 0.009, 0.007], BRASS, 10);
    s.tube([[0, 0.14, -0.07], [0, 0.18, -0.12], [0, 0.13, -0.142], [0, 0.07, -0.09]], [0.007, 0.008, 0.008, 0.006], '#dcb255', 8);
  },
  gong(s) {
    // Hung in its frame.
    for (const e of [-1, 1]) {
      s.rod([0, 0, e * 0.225], [0, 0.42, e * 0.225], 0.013, 0.012, '#6a2f22', 10);
      s.pad([0, 0.012, e * 0.225], [0.16, 0.024, 0.045], 0.008, '#6a2f22');
      s.ball([0, 0.435, e * 0.225], 0.018, BRASS, [1, 1.2, 1], 10);
      s.rod([0, 0.4, e * 0.07], [0, 0.36, e * 0.06], 0.003, 0.003, '#e5dcc4', 5);
    }
    s.rod([0, 0.4, -0.25], [0, 0.4, 0.25], 0.012, 0.012, '#7d3a2a', 10);
    s.add(new THREE.CylinderGeometry(0.16, 0.17, 0.04, 30), '#9c7430', place([0, 0.215, 0], [0, 0, Math.PI / 2]), true);
    for (const e of [-1, 1]) for (const [r, c, x] of [[0.158, DARK, 0.0205], [0.142, '#b5883a', 0.022], [0.07, DARK, 0.0235], [0.062, '#c99a3a', 0.025]] as const) s.add(new THREE.CircleGeometry(r, 30), c, place([e * x, 0.215, 0], [0, (e * Math.PI) / 2, 0]));
    s.ball([0.022, 0.215, 0], 0.036, '#e0b85c', [0.8, 1, 1], 16);
  },
  bowl(s) {
    s.lathe([0, 0, 0], [[0.04, 0], [0.046, 0.002], [0.044, 0.016], [0.075, 0.03], [0.108, 0.062], [0.124, 0.104], [0.127, 0.11], [0.121, 0.109], [0.104, 0.066], [0.072, 0.037], [0.001, 0.024]], '#eef1ee', 30);
    for (const [y, r] of [[0.014, 0.0465], [0.037, 0.0865], [0.098, 0.1235]]) s.add(new THREE.TorusGeometry(r, 0.0022, 5, 34), '#2a4fa0', place([0, y, 0], [Math.PI / 2, 0, 0]), true);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const at = (r: number, y: number, d = 0): V => [Math.cos(a + d) * r, y, Math.sin(a + d) * r];
      s.tube([at(0.1, 0.05), at(0.114, 0.066, 0.14), at(0.117, 0.076, 0.3), at(0.119, 0.082, 0.42)], [0.0032, 0.003, 0.003, 0.001], '#2a4fa0', 5);
      s.ball(at(0.115, 0.07, -0.05), 0.011, '#3f68bd', [1, 1, 1], 7);
      for (const d of [-0.1, 0, 0.1]) s.ball(at(0.1185, 0.084, d - 0.05), 0.005, '#2a4fa0', [1, 1, 1], 5);
    }
  },
  tajau(s) {
    const [glaze, dragon] = ['#6e4526', '#c08a45'];
    s.lathe([0, 0, 0], [[0.1, 0], [0.112, 0.01], [0.12, 0.05], [0.17, 0.2], [0.195, 0.33], [0.185, 0.43], [0.13, 0.51], [0.092, 0.535], [0.09, 0.565], [0.112, 0.59], [0.1, 0.592], [0.078, 0.56], [0.078, 0.52]], glaze, 32);
    s.lathe([0, 0, 0], [[0.1125, 0.01], [0.122, 0.052], [0.133, 0.09]], '#9a7048', 32);
    const at = (a: number, y: number, r: number): V => [Math.cos(a) * r, y, Math.sin(a) * r];
    // The dragon, all the way round, after its pearl.
    const coil = Array.from({ length: 23 }, (_, i): V => at(i * 0.245, 0.32 + 0.045 * Math.sin(i * 0.95), 0.194 - 0.022 * Math.abs(Math.sin(i * 0.95))));
    s.tube(coil, coil.map((_, i) => 0.006 + 0.012 * Math.sin(((i + 1) / 24) * Math.PI)), dragon, 7);
    for (let i = 1; i < 22; i += 2) {
      const [a, y] = [i * 0.245, 0.32 + 0.045 * Math.sin(i * 0.95)];
      s.tube([at(a, y - 0.01, 0.193), at(a + 0.06, y - 0.05, 0.19)], [0.006, 0.003], dragon, 5);
      s.rod(at(a, y + 0.01, 0.192), at(a - 0.03, y + 0.036, 0.196), 0.005, 0.001, '#d9a860', 4);
    }
    s.ball(coil[22], 0.022, '#d9a860', [1, 1, 1], 9);
    s.ball(at(5.8, 0.34, 0.193), 0.014, '#ead3a0', [1, 1, 1], 9);
    for (let i = 0; i < 4; i++) {
      const a = 0.4 + (i * Math.PI) / 2;
      s.tube([at(a - 0.2, 0.47, 0.158), at(a, 0.495, 0.17), at(a + 0.2, 0.47, 0.158)], [0.009, 0.01, 0.009], '#8a5a34', 7);
    }
  },
  keris(s) {
    s.pad([0, 0.01, 0], [0.09, 0.02, 0.34], 0.006, '#5a3420');
    for (const z of [-0.09, 0.09]) s.rod([0, 0.015, z], [0, 0.085, z], 0.007, 0.006, '#5a3420', 8);
    // Thirteen waves, to a point.
    const n = 40;
    const at = (i: number, w: number): V => {
      const k = i / n;
      return [0, 0.105 + 0.011 * Math.sin(k * 13 * Math.PI) * (1 - k * 0.4) + w * 0.015 * (1 - k * 0.92), -0.09 + k * 0.29];
    };
    for (let i = 0; i < n; i++) {
      for (const e of [-1, 1]) {
        const x = e * 0.0035;
        const mid = (j: number): V => [x, (at(j, 1)[1] + at(j, -1)[1]) / 2, at(j, 0)[2]];
        s.quad(at(i, 1), at(i + 1, 1), mid(i + 1), mid(i), '#9aa3a8', true);
        s.quad(mid(i), mid(i + 1), at(i + 1, -1), at(i, -1), '#6d777d', true);
      }
    }
    s.tube([[0, 0.14, -0.088], [0, 0.105, -0.095], [0, 0.075, -0.09]], [[0.005, 0.006], [0.008, 0.01], [0.004, 0.005]], '#7d868b', 8);
    s.ball([0, 0.105, -0.112], 0.013, '#e0b040', [1, 1, 0.7], 12);
    s.tube([[0, 0.105, -0.12], [0, 0.11, -0.15], [0, 0.128, -0.18], [0, 0.15, -0.19], [0, 0.15, -0.21]], [0.009, 0.011, 0.013, 0.014, 0.007], '#6a3a1f', 12);
    for (const z of [-0.125, -0.165]) s.add(new THREE.TorusGeometry(0.0118, 0.002, 5, 14), '#e0b040', place([0, z < -0.15 ? 0.118 : 0.106, z], [0.25, 0, 0]), true);
  },
  meriam(s) {
    // Muzzle to +z, on a wooden cradle.
    for (const [z, h] of [[-0.18, 0.09], [0.14, 0.1]]) s.pad([0, h / 2, z], [0.13, h, 0.045], 0.008, '#6a4428');
    for (const e of [-1, 1]) s.pad([e * 0.045, 0.015, -0.02], [0.03, 0.03, 0.42], 0.006, '#7a5232');
    s.tube([[0, 0.13, -0.27], [0, 0.13, -0.24], [0, 0.132, -0.1], [0, 0.136, 0.1], [0, 0.138, 0.27], [0, 0.138, 0.31]], [0.04, 0.052, 0.046, 0.037, 0.031, 0.045], '#6f7f5a', 18, 0.3);
    for (const [z, r] of [[-0.22, 0.054], [-0.12, 0.05], [0.02, 0.043], [0.18, 0.036]]) s.add(new THREE.TorusGeometry(r, 0.005, 6, 22), '#a08a45', place([0, 0.133, z]), true);
    s.ball([0, 0.13, -0.3], 0.02, '#a08a45', [1, 1, 1], 10);
    s.rod([0, 0.138, 0.318], [0, 0.138, 0.322], 0.024, 0.024, '#15160f', 14);
    // The crocodile it is cast as: jaws round the muzzle, eyes behind.
    for (const e of [-1, 1]) {
      s.tube([[e * 0.012, 0.138 + 0.035, 0.26], [e * 0.01, 0.138 + 0.052, 0.31], [e * 0.006, 0.138 + 0.05, 0.36]], [0.013, 0.011, 0.005], '#7f8f62', 7);
      s.ball([e * 0.024, 0.178, 0.235], 0.011, '#a08a45', [1, 1, 1], 8);
      s.rod([e * 0.04, 0.135, 0.02], [e * 0.075, 0.135, 0.02], 0.012, 0.012, '#6f7f5a', 10);
    }
    s.tube([[0, 0.18, -0.06], [0, 0.205, -0.02], [0, 0.178, 0.03]], [0.007, 0.008, 0.007], '#a08a45', 7);
    s.ball([0, 0.183, -0.21], 0.007, '#15160f', [1, 0.4, 1], 6);
  },
  gigi(s) {
    // A tooth on a little block of wood, as a hunter would show it.
    s.pad([0, 0.012, 0], [0.07, 0.024, 0.055], 0.006, '#5a3420');
    s.rod([0, 0.02, 0], [0, 0.034, 0], 0.017, 0.014, '#d9b04a', 14);
    s.tube([[0, 0.03, 0], [0.001, 0.055, 0.002], [0.004, 0.08, 0.008], [0.009, 0.1, 0.018], [0.013, 0.112, 0.026]], [0.0135, 0.0135, 0.011, 0.0065, 0.0015], '#efe6cf', 14);
  },
  pearl(s) {
    // In its shell, open like a book.
    const shell = (rot: number, out: string) => {
      for (const [r, c, d] of [[1, out, 0], [0.93, '#efe4ee', 0.004]] as const) s.add(new THREE.SphereGeometry(0.068 * r, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, place([0, 0.022 + d, 0], [Math.PI + rot, 0, 0], [1, 0.32, 1]), true);
    };
    shell(0, '#5a5248');
    const lid = new Solid();
    lid.add(new THREE.SphereGeometry(0.068, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#5a5248', place([0, 0, 0.068], [0, 0, 0], [1, 0.32, 1]), true);
    lid.add(new THREE.SphereGeometry(0.0635, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(-1, 1, 1), '#e9dcec', place([0, -0.001, 0.068], [0, 0, 0], [1, 0.3, 1]), true);
    s.take(lid.geometry().applyMatrix4(place([0, 0.024, -0.066], [-1.15, 0, 0])));
    s.ball([0, 0.034, 0.008], 0.02, '#fffaf2', [1, 1, 1], 20);
    s.ball([0.007, 0.043, 0.018], 0.006, '#ffffff', [1, 1, 1], 8);
  },
  kelapa(s) {
    coconut(s, [0, 0.13, 0], 0.11);
  },
};

const made = new Map<string, THREE.BufferGeometry>();
/** A copy to keep, at its own size. A fish on show gets a stand to swim over. */
export function catchGeometry({ k, cm }: Thing, stand = false): THREE.BufferGeometry {
  const key = `${k}${stand}`;
  let g = made.get(key);
  if (!g) {
    const s = new Solid();
    const look = FISH[k];
    if (look) fish(s, look);
    else OTHERS[k]!(s);
    g = s.geometry();
    if (look) {
      const lift = stand ? 0.14 : 0;
      g.translate(0, look.deep + lift + 0.05, 0);
      if (stand) {
        const base = new Solid();
        base.pad([0, 0.02, 0], [0.2, 0.04, 0.5], 0.012, '#5a3420');
        base.pad([0.1, 0.02, 0], [0.004, 0.022, 0.16], 0.001, '#e0b040');
        base.pad([-0.1, 0.02, 0], [0.004, 0.022, 0.16], 0.001, '#e0b040');
        base.rod([0, 0.03, 0], [0, lift + 0.08, 0], 0.009, 0.007, '#b8bdc0', 8);
        g = base.join([g]);
      }
      g.scale(CATCHES[k].cm / 100, CATCHES[k].cm / 100, CATCHES[k].cm / 100);
    }
    made.set(key, g);
  }
  const size = cm / CATCHES[k].cm;
  return g.clone().scale(size, size, size);
}
export function catchModel(what: Thing): THREE.Mesh {
  const m = new THREE.Mesh(catchGeometry(what), PAINT);
  m.castShadow = true;
  return m;
}
/** Where its picture is best taken from. */
export const POSE: Partial<Record<CatchKey, { yaw: number; pitch: number }>> = {
  ketam: { yaw: 0.4, pitch: 0.75 }, udang: { yaw: 0.9, pitch: 0.7 }, pari: { yaw: 0.7, pitch: 0.85 }, buntal: { yaw: 0.7, pitch: 0.2 }, slipper: { yaw: 0.8, pitch: 0.7 }, net: { yaw: 0.6, pitch: 0.6 },
  handphone: { yaw: 1.1, pitch: 0.15 }, celapa: { yaw: 0.7, pitch: 0.45 }, bowl: { yaw: 0.6, pitch: 0.4 }, pearl: { yaw: 0.45, pitch: 0.4 }, meriam: { yaw: 0.9, pitch: 0.35 }, gong: { yaw: 1.15, pitch: 0.12 }, tyre: { yaw: 1, pitch: 0.2 }, noodles: { yaw: 0.5, pitch: 0.4 }, tin: { yaw: 0.5, pitch: 0.4 },
};
