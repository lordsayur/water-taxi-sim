# Gameplay plan: water taxi vertical slice

A build plan for the first playable loop on top of the finished water/boat
physics (`water-physics-recreation-plan.md`, phases 1–7). Scope: **docks, one
waiting passenger per dock, pickup/drop-off by docking, and a score with a
time-based fare.** Single-player, client-side.

Later features (multiple trips, upgrades, obstacles, game-over, multiplayer)
are listed in section 6 and are explicitly *not* built here.

Work phase by phase. Do not start a phase until the previous phase's acceptance
checks pass.

---

## 0. Ground rules

1. **Gameplay state is pure and serializable.** Dock data, the docking test, and
   the passenger/fare state machine live in `shared/` with no renderer imports,
   so they run under `node --test` and can move to a server later unchanged.
2. **Physics stays the source of truth for the boat.** Gameplay only *reads*
   `Body` (position, yaw, speed) and never writes it. A dock does not add
   collision forces in this slice.
3. **Reuse what exists.** `Body`, `horizontalSpeed`, `rotate`, `V3` come from
   `shared/boat.ts`; the frame loop, scene, and mesh-sync pattern come from
   `client/main.ts`.
4. **Fixed step, same as physics.** Gameplay ticks inside the existing
   `while (acc >= STEP)` loop at `STEP = 1/120` so fares and timers are
   frame-rate independent.
5. **SI units and metres**, matching the physics modules.
6. **Every non-trivial piece leaves one small automated test behind** (listed
   per phase).
7. Mark deliberate simplifications with `ponytail: <ceiling>, <upgrade path>`.

---

## 1. Phase 1: Docks

### 1.1 Data (`shared/docks.ts`)

```ts
export interface Dock {
  name: string;
  pos: V3;          // waterline point at the dock's centre
  yaw: number;      // pier long axis; the berth sits on the +x side
  size: [number, number, number]; // pier width (x), thickness (y), length (z)
  berthOffset: number;            // metres from centre to the berth point
}
```

A small fixed list, spread across the existing 240 m water plane:

| Name | pos (x, z) | yaw | berth point |
|---|---|---|---|
| Ferry Terminal | (0, −45) | 0 | (2.5, −45) |
| Market Pier | (62, 18) | −π/2 | (62, 15.5) |
| Marina | (−70, 34) | π/2 | (−70, 36.5) |

`berthOffset = 2.5` for all three. The boat must be able to start outside the
`radius = 4.5` gate and glide in; a scripted approach (throttle 0.35 until 6 m
out, then −0.3 to brake) reaches the Ferry Terminal berth within the
`maxSpeed = 1.5` gate, so the loop is reachable from a normal run-in.

The berth point is a pure helper so CPU and renderer agree:

```ts
export function berthPoint(dock: Dock): V3; // pos + rotate(yaw, [berthOffset, 0, 0])
```

`berthOffset` ≈ pier half-width + ~2 m, so the boat lies alongside the pier
rather than inside it.

**Yaw convention (verify against `shared/boat.ts`):** yaw θ maps local `+z` to
`(sin θ, 0, cos θ)`, so local `+x` maps to `(cos θ, 0, −sin θ)`. A berth on the
local `+x` side therefore lands at `pos + berthOffset·(cos θ, 0, −sin θ)`. Reuse
the existing `rotate` helper with the quaternion `[0, sin(θ/2), 0, cos(θ/2)]`
rather than writing the trig by hand. This was checked for θ = 0, ±π/2.

### 1.2 Docking test (pure)

```ts
export function dockedAt(
  boat: Body,
  docks: Dock[],
  radius = 4.5,     // metres from the berth point
  maxSpeed = 1.5,   // m/s; you must be slow to tie up
): number | null;   // nearest dock index in range, else null
```

Horizontal distance from `boat.pos` to `berthPoint(dock)` under `radius` **and**
`horizontalSpeed(boat)` under `maxSpeed`. Nearest qualifying dock wins; ties
broken by index for determinism. This is the only coupling point between
gameplay and physics.

### 1.3 Acceptance tests

- `berthPoint` equals `pos + rotate(yaw, [off,0,0])` for the four cardinal yaws
  (θ = 0, ±π/2, π). Verified for 0 and π/2 while planning.
- `dockedAt` returns `null` when far, when in range but too fast, and the index
  when both hold (a boat at the berth with zero velocity returns the dock).
- With two docks in range at different distances, the nearer index is returned.
- A scripted throttle-in approach reaches a berth and stays inside the gate,
  proving the loop is playable, not just the predicate.

---

## 2. Phase 2: Passengers, score, fare (`shared/game.ts`)

### 2.1 State

```ts
export type CustomerState = 'waiting' | 'aboard';

export interface Customer {
  id: number;
  from: number;     // dock index picked up at
  to: number;       // destination dock index
  boardedAt: number;
}

export interface GameState {
  elapsed: number;
  score: number;
  delivered: number;
  waiting: Customer[];   // passengers standing at docks
  aboard: Customer[];    // passengers on the boat
  nextId: number;
}
```

`MAX_ABOARD` = 4 (a small taxi load). Each waiting customer has a destination
different from where it waits.

### 2.2 Functions

```ts
export function createGame(docks: Dock[], now = 0): GameState;

// One gameplay tick. Returns events for the HUD/audio to react to.
export type GameEvent =
  | { type: 'pickup'; customer: Customer }
  | { type: 'delivery'; customer: Customer; fare: number };

export function stepGame(
  g: GameState,
  docked: number | null,
  docks: Dock[],
  now: number,
  dt: number,
): GameEvent[];
```

Tick logic:

1. `g.elapsed += dt`.
2. If `docked !== null`:
   - **Deliver:** every `aboard` customer with `to === docked` is removed and
     scored. Fare rewards speed: `fare = max(25, round(100 − (now − boardedAt)))`
     (100 points for an on-time drop, floor 25).
   - **Pick up:** move waiting customers at `docked` onto the boat while
     `aboard.length < MAX_ABOARD`.
   - **Respawn:** keep one waiting customer at each dock by adding a new one if
     that dock has none.
3. No event fires twice while the boat sits parked at a dock: boarding requires
   a *transition* into docked (entering the radius), not merely being inside it.

To make (3) exact, track `g.lastDocked: number | null` and act only when
`docked !== g.lastDocked` (including `docked === null`). This is the one piece
of hidden state and the likely source of a double-score bug if omitted.

### 2.3 Determinism and later networking

`stepGame` is a pure function of `(state, docked, now, dt)`, so replaying the
same inputs gives the same score. `GameState` is plain JSON. When a server
eventually owns the loop it can call the same function at `TICK_RATE`
(`shared/types.ts`) and ship `GameState` snapshots; the client would only
predict the boat, not the score. Do not build any of that now.

### 2.4 Acceptance tests

- Picking up at a dock adds the waiting customer to `aboard` and removes it
  from `waiting`; a new waiting customer appears at that dock.
- Delivering at a customer's `to` removes it, increments `score` and
  `delivered`, and the fare matches the formula.
- Docking twice without leaving the radius produces exactly one pickup and one
  delivery (no double-score).
- Capacity: with `MAX_ABOARD` aboard, docking does not exceed the cap.

---

## 3. Phase 3: Render docks and passengers

All render-only, in `client/main.ts`, following the existing mesh pattern.

### 3.1 Docks

A dock is a low pier slab plus a few pilings. Build one group per `Dock`:

```ts
// slab: BoxGeometry(size) at pos, rotated by yaw
// 2–4 pilings: thin boxes/cylinders sunk below the waterline at the berth edge
```

Use `MeshStandardMaterial` with `renderOrder = 0`, matching the boat and debris
so the water mask (`renderOrder` 1/2) still sorts correctly.

### 3.2 Passengers

One `THREE.Mesh` per customer (a capsule ≈ 1.7 m tall, distinct colours for
waiting vs aboard so boarding is visible):

- `waiting`: positioned at the customer's dock, offset along the pier so
  several don't overlap.
- `aboard`: positioned on the boat deck (a local point in `boatGroup`, e.g.
  `(0, 0.9, z)` staggered by seat index), so it heaves with the hull for free by
  parenting to `boatGroup`.

### 3.3 Destination marker

A faint vertical beacon or ring at the `to` dock of the customer currently
aboard, so the objective is visible in the world. Reuse one marker mesh and
move it, rather than allocating per customer.

### 3.4 Acceptance

Docks sit on the water with no clipping or z-fighting, passengers stand on the
pier and visibly move to the deck on pickup, and the marker tracks the current
destination.

---

## 4. Phase 4: HUD and controls

### 4.1 HUD

A DOM overlay in `client/index.html` plus a little CSS in `client/style.css`
(no framework, no canvas text). Show:

- score and delivered count,
- elapsed time,
- the current objective: `Pick up at <dock>` when empty, `Deliver to <dock>`
  when carrying (list each destination if several),
- a short prompt when docked: `Boarding…` / `Delivered +N`.

Update the overlay only when a value changes, not every frame, to avoid layout
thrash.

### 4.2 Controls

W/S/A/D and the mouse orbit already exist (`client/main.ts`). Add only a
**dock/board key** if a manual trigger is wanted; the default is automatic
boarding on entering the berth slow, so no new key is required for the slice.

### 4.3 Acceptance

The objective text matches the passenger's destination, the score updates on
delivery, and the timer is the simulated `t`, not wall-clock.

---

## 5. Phase 5: Integration and final checks

### 5.1 Loop order

Extend the existing loop (`client/main.ts:396`), inside the fixed-step `while`:

```
stepBoat(...); emitWake(...); step debris + pushAside(...)   // unchanged
docked = dockedAt(boat, DOCKS)
events = stepGame(game, docked, DOCKS, t, STEP)
apply events (score popups, marker move, passenger reparent)
t += STEP
```

After the loop, sync dock/passenger/marker transforms alongside the existing
boat and debris sync (`client/main.ts:416`), then update the HUD.

### 5.2 Acceptance checks

1. `npm test` passes (physics plus the new gameplay tests).
2. `npm run typecheck` is clean.
3. Drive to the nearest dock slowly: the prompt appears, the passenger boards,
   and the marker points at their destination.
4. Reach the destination dock slowly: `Delivered +N`, score rises once, and a
   fresh passenger waits at a dock.
5. Arrive too fast: no boarding until slowed below the threshold.
6. Sit parked at a dock: no repeated pickups or scores.
7. Frame budget unchanged in spirit: gameplay adds only a few distance checks
   and a state machine per tick (no per-frame allocation in the hot loop).

---

## 6. Deliberate simplifications

| Simplification | Limit | Upgrade when |
|---|---|---|
| Floating docks, no land or terrain | Scene reads as open water | Add an island/land mesh and place docks on its edge |
| Docking = radius + speed test | Cannot nudge a pier, no fenders or damage | Add berth rails and a soft collision, or two-point bow/stern test |
| One passenger waiting per dock | Sparse world | Queues that grow with demand and time of day |
| Automatic boarding on slow contact | No agency in choosing who to take | A board/drop prompt key and per-passenger destination choice |
| Linear fare, no tips or penalties | Shallow economy | Multiplier by distance, surge pricing, late penalties |
| Passengers are static capsules | No walk cycle | Rigged/animated characters |
| No obstacles or other boats | Empty water | Static rocks/buoys with `pushAside`, then AI boats |
| No game-over or restart | Open sandbox | A session timer and a results screen |
| Single-player, client-side state | No shared world | Server-owned `stepGame` at `TICK_RATE`, snapshots + client prediction |
| `Math.random` spawns | Not reproducible across peers | Seeded RNG carried in `GameState` for lockstep/replay |

---

## 7. Out of scope for this slice

Do not build: upgrades, money/shop, multiple boats, other AI traffic,
passenger animation, sound, save/load, menus, or networking. They are listed in
section 6 as upgrade paths and should only start once the seven acceptance
checks in 5.2 pass.
