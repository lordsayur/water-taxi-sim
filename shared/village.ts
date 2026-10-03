import type { Dock } from './docks';

// The shape of a village, used by the baked manifest loader and the retired
// generators' consumers. The generators are gone (the world is authored in
// assets/blender/world/village.blend and exported to client/village.manifest.json),
// but these types remain the contract between the manifest and the game.

export interface Placement {
  name: string;
  x: number;
  z: number;
  /** Degrees, aligned to the village. */
  yaw: number;
  /**
   * World waypoints from the building to the Tambing end of the spine, following
   * its bridge: building centre -> its bridge receiver -> the spine -> the spine
   * origin. Customers walk this so they use the bridges, never the water.
   */
  path: [number, number][];
}

/** One run of bridges connecting two points, in world metres. */
export interface BridgeSegment {
  from: [number, number];
  to: [number, number];
}

export interface Village {
  /** The Tambings in this village; a region may have several. */
  docks: Dock[];
  /** The signature building for this village (tower, school or billboard). */
  special: string;
  buildings: Placement[];
  /** Ordinary (black) bridge runs, drawn one bridge unit at a time. */
  segments: BridgeSegment[];
  /** Flyover (orange) bridge runs: a road rising over its own span. */
  flyovers: BridgeSegment[];
}
