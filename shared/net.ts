import type { BoatState, SpawnPose, WorldSnapshot } from './world';
import type { BoatInput } from './boat';

// The wire contract between client and server. Kept tiny and JSON-only so both
// sides import the same names and can never disagree about a message shape.
//
// Server-authoritative: the client sends only its input and renders the boat
// snapshots the server returns. Nothing about the world's truth travels the
// other way.

/** Snapshots per second the server broadcasts. The client interpolates between
 * them, so a higher rate means smoother motion at the cost of bandwidth. */
export const SNAPSHOT_HZ = 60;

/** Client -> server message names and payloads. */
export interface ClientMessages {
  /** The client's latest control input, applied on every server tick until replaced. */
  input: BoatInput;
  /** The player's chosen display name, shown above their boat. */
  name: string;
  /**
   * Place the player's boat at this pose (a spawn, a teleport, or a reset after
   * a flip). The server zeroes velocity so the boat does not carry old momentum.
   */
  spawn: SpawnPose;
}

/** Server -> client message names and payloads. */
export interface ServerMessages {
  /** The player's assigned id on join. */
  welcome: { id: number };
  /** A world snapshot: every player's boat, including the receiving client's. */
  snapshot: WorldSnapshot;
  /** A player left; drop their boat. */
  left: { id: number };
}

export type { BoatState, WorldSnapshot, BoatInput, SpawnPose };