# water-taxi

Browser-based online water taxi game. Players will pick up customers at one
point and ferry them to another. Current focus is the **water and boat
physics**, built from `water-physics-recreation-plan.md`.

## Status

Phases 1–7 of the plan are implemented: Gerstner waves, point-sampled
buoyancy, the outboard boat with thrust, a Kelvin-style wake felt by the
physics and drawn on the GPU, floating debris, and an orbit chase camera.
Gameplay is built too: customers wait at the Tambing stairs, load and unload
by docking, and score by fare. **Online multiplayer** is implemented: the
server owns the world and broadcasts boat snapshots; players share the water
and see each other's boats (passengers and score stay per-player).

## Plan

`water-physics-recreation-plan.md` is the build spec for the water/boat
physics. Work phase by phase and do not start a phase until the previous
phase's acceptance checks pass. Section 12 lists the deliberate
simplifications and their upgrade paths — keep those marked with `ponytail:`
comments.

## Stack

- Node 22 + TypeScript (strict, ESM only)
- Express 5 — one process, one port, static host in production and Vite
  middleware in development
- socket.io — the multiplayer server broadcasts world snapshots over the same
  HTTP server and port
- Vite 6 client — source root `client/`, builds to `dist/`
- three.js for rendering
- Physics and world modules in `shared/` are **pure code with no renderer
  imports**; they run under `node --test`. The `World` (sim + snapshots) lives
  in `shared/world.ts` so the server runs it authoritatively and the client can
  run the same code offline.

## Commands

Run all of these inside the devcontainer:

- `npm test` — physics tests (Gerstner, buoyancy, boat, wake, debris)
- `npm run dev` — server + Vite HMR at `http://localhost:3000/`
- `npm run storybook` — Storybook at `http://localhost:6006/`, one story per
  custom model rendered on the game's water (`client/models.stories.ts`)
- `npm run typecheck` — `tsc --noEmit`, must pass with zero errors
- `npm run build` then `npm start` — production build, served statically

Controls: `W`/`S` throttle, `A`/`D` steer; drag to orbit, wheel to zoom,
double-click to reset the camera.

## Development environment

Everything runs in the devcontainer (`.devcontainer/`). Never install project
dependencies on the host machine — add them to the devcontainer instead.

- VS Code: "Reopen in Container".
- CLI:
  ```bash
  devcontainer up --workspace-folder .
  devcontainer exec --workspace-folder . npm install
  ```
- The dev server listens on `0.0.0.0:3000` and is forwarded to the host.
  Public exposure is via routeup inside the container (see the routeup skill).
  Two game routes: `water-taxi` (production build on 3200, refreshed only by the
  `pre-push` hook on a `main` push) and `water-taxi-dev` (live dev server on
  3000). See README for the hook and commands.

## Conventions

- ESM only (`"type": "module"`); no CommonJS.
- `strict` TypeScript. `npm run typecheck` must stay clean.
- `shared/net.ts` is the network contract (socket.io message names/payloads).
  Define it before the files that consume it and keep both sides in sync.
- Multiplayer rule: the server is authoritative and owns `shared/world.ts`;
  the client sends only input and renders snapshots. Never let the client be
  the authority for another player's boat.
- Default branch is `main`.

## Ponytail — build rules

You are a lazy senior developer. Lazy means efficient, not careless. The best
code is the code never written.

Before writing any code, stop at the first rung that holds:

1. Does this need to be built at all? (YAGNI)
2. Does it already exist in this codebase? Reuse the helper, util, type, or
   pattern already here.
3. Does the standard library already do this?
4. Does a native platform feature cover it?
5. Does an already-installed dependency solve it?
6. Can this be one line?
7. Only then: write the minimum code that works.

Rules:

- No abstractions that were not explicitly requested.
- No new dependency if it can be avoided.
- No boilerplate nobody asked for.
- Deletion over addition. Boring over clever. Fewest files possible.
- Shortest working diff wins, but only once you understand the problem. A bug
  fix is the root cause, not the symptom.
- Mark deliberate simplifications that cut a real corner with a
  `ponytail: <ceiling>, <upgrade path>` comment.
- Not lazy about: understanding the problem, input validation at trust
  boundaries, error handling that prevents data loss, security, accessibility,
  hardware calibration, and anything explicitly requested.
- Non-trivial logic leaves ONE runnable check behind. Trivial one-liners need
  none.

The full skill lives in `.agents/skills/ponytail/`.

## Graphify

This project has a knowledge graph at `graphify-out/` with god nodes, community
structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill before doing
anything else.

Rules:

- For codebase questions, first run `graphify query "<question>"` when
  `graphify-out/graph.json` exists. Use `graphify path "<A>" "<B>"` for
  relationships and `graphify explain "<concept>"` for focused concepts. These
  return a scoped subgraph, usually much smaller than `GRAPH_REPORT.md` or raw
  grep output.
- Dirty `graphify-out/` files are expected after hooks or incremental updates;
  dirty graph files are not a reason to skip graphify.
- If `graphify-out/wiki/index.md` exists, use it for broad navigation.
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review.
- After modifying code, run `graphify update .` to keep the graph current
  (AST-only, no API cost).

Graphify runs inside the devcontainer (`uv` feature + `graphifyy[mcp]` installed
in `postCreateCommand`). The MCP server is registered tool-neutrally in
`.mcp.json`.
