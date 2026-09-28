import type { V3 } from './boat';

export interface DebrisType {
  name: string;
  dims: V3;
  density: number;
  color: number;
  shape: 'cylinder' | 'box' | 'sphere';
}

export const DEBRIS_TYPES: DebrisType[] = [
  { name: 'driftwood', dims: [0.35, 0.35, 3], density: 650, color: 0x5a3d24, shape: 'cylinder' },
  { name: 'crate', dims: [0.6, 0.45, 0.8], density: 350, color: 0x9c7a4c, shape: 'box' },
  { name: 'coconut', dims: [0.22, 0.22, 0.22], density: 550, color: 0x4f5a26, shape: 'sphere' },
  { name: 'buoy', dims: [0.5, 0.5, 0.5], density: 150, color: 0xe8631c, shape: 'sphere' },
  { name: 'jerrycan', dims: [0.25, 0.35, 0.18], density: 200, color: 0x2c64c8, shape: 'box' },
];

export const DEBRIS_COUNT = 40;
