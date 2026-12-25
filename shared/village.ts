import type { Dock } from './docks';

// The shape of a village: the manifest's docks and buildings grouped by authored
// village (assets/blender/organisms/village_<i>.blend, exported to
// client/village.manifest.json).

export interface Placement {
  name: string;
  x: number;
  z: number;
  /** Degrees, aligned to the village. */
  yaw: number;
  /**
   * The authored walk from the manifest (legacy): building centre -> its bridge
   * receiver -> the spine. The game no longer walks it; villageLayouts derives
   * each walk from the walkways that exist (shared/villageManifest.ts).
   */
  path: [number, number][];
}

export interface Village {
  /** The Tambings in this village; a region may have several. */
  docks: Dock[];
  buildings: Placement[];
}
