# water-taxi

Browser-based online water taxi game. Pick up customers at a *Tambing* and
ferry them to another village; fares score by how quickly you deliver. The
water and boat physics follow `water-physics-recreation-plan.md`, the gameplay
loop follows `water-taxi-gameplay-plan.md`. **Multiplayer is online**: one
authoritative server owns the shared world and broadcasts boat snapshots, so
players share the water and see each other's boats (passengers and score stay
per-player).

## Quick start

Everything runs inside the devcontainer. Never install project dependencies on
the host.

```bash
# VS Code: "Reopen in Container"
# or from the CLI:
devcontainer up --workspace-folder .
devcontainer exec --workspace-folder . npm run dev
```

Then open `http://localhost:3000/`.

Public exposure runs **inside the container** (outbound tunnel, no published
host port) with routeup, installed by `postCreateCommand`:

```bash
devcontainer exec --workspace-folder . ~/.local/bin/routeup setup --no-bind --port 8443 --server https://edge.routeup.dev
devcontainer exec --workspace-folder . ~/.local/bin/routeup serve water-taxi --port 3000 --expose
```

Both user-facing surfaces get a public route. The game is the core (all
gameplay, physics and layout logic); Storybook is the model/bridge verification
view:

| Surface | Port | Public URL |
| --- | --- | --- |
| Production build | 3200 | https://water-taxi.try.routeup.dev |
| Dev server (live source) | 3000 | https://water-taxi-dev.try.routeup.dev |
| Storybook | 6100 | https://water-taxi-storybook.try.routeup.dev |

The production route serves a **built** bundle and only refreshes on a push to
`main`: `scripts/git-hooks/pre-push` (enabled via `git config core.hooksPath
scripts/git-hooks`) runs `npm run build` when `main` advances, and the prod
server serves `dist/` statically so the new build is live without a restart.
The `-dev` route serves the Vite dev server from source, so it picks up edits
immediately.

To serve the Storybook too: `npm run build-storybook`, then serve
`storybook-static/` with `python3 tools/serve_storybook.py` (it sends no-cache
headers, so a browser never shows a story list from a previous build), and

```bash
devcontainer exec --workspace-folder . ~/.local/bin/routeup serve water-taxi-storybook --port 6100 --expose
```

The static build does not live-reload: after editing stories or models, re-run
`npm run build-storybook` and restart the script. For live reload instead, point
the same route at the dev server (`npm run storybook`, port 6006).

Token-less public URLs are under `try.routeup.dev` and are session-only.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Server + Vite HMR |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` / `npm start` | Production build / serve `dist/` |

## Repository layout

```
shared/     pure sim + wire contract (world, physics, gameplay, prefabs, net)
server/     Express host, Vite middleware, socket.io multiplayer (one port)
client/     Vite app root (three.js entry: main.ts, remote boats in net.ts)
assets/blender/  the Blender sources and the export tools (see below)
```

## Assets & Blender

Everything geometric is authored in Blender and baked to committed artifacts,
so the server (headless, no three.js) and the client read the same data:

| Tier | Source | Artifact |
| --- | --- | --- |
| Atoms | `assets/blender/atoms/*.blend` | `client/assets/models/*.glb` + `client/models.manifest.json` |
| Molecules | `assets/blender/molecules/*.blend` | same (bridge, flyover_bridge) |
| Organism | `assets/blender/world/village.blend` | `client/assets/world/village.glb` + `client/village.manifest.json` |
| Template | `assets/blender/world/game_scene.blend` | `client/scene.manifest.json` |

Tiers are **linked**, so an edit propagates up the hierarchy: an atom mesh is
File->Linked (shared mesh data) by the molecules, which are linked by the
organism, which is linked by the game-scene template. Edit any `.blend` and run
`npm run assets`; the derived `.blend`s already show the change (open them in
Blender) and the re-exported `.glb`s/manifests feed the stories and the game.
`npm run assets:relink` re-establishes the links if a `.blend` was rebuilt from
scratch by an older generator script.

Conventions: a `ref` collection holds the `WATER_PLANE` (excluded from export and
measurement); an object named with the `_Col` suffix is a collision proxy the
boat collides with; `STAIR`/`STAIR_HI` empties on a Tambing pin its stair
(replacing the silhouette heuristic); custom props (`deck`, `at`) reach glTF
`extras` and are read by `tools/measure_models.py`.

Regenerate and commit the artifacts (`.glb` and manifests are stored with
git-lfs; CI has no Blender, so they must be committed):

```bash
BLENDER=/path/to/blender npm run assets   # models, then world, then scene
```

`.blend` is the source of truth: edit it in Blender and re-export, never edit a
`.glb` or a manifest by hand. `tools/export_models.py` is deterministic, so a
re-export with no source change produces no diff.

Blender is needed only to regenerate assets, not to run or test the game. The
devcontainer ships git-lfs but not Blender: point `BLENDER` at a Blender install
whose version matches the one the artifacts were baked with, or run the export
on the host. Normal `npm test` / `npm run build` / CI never need Blender.

Multiplayer is server-authoritative: `shared/world.ts` holds the `World` (every
player's boat + passenger game) and `server/multiplayer.ts` steps it at 120 Hz
and emits snapshots at 30 Hz. `client/net.ts` sends input and receives
snapshots; the client renders its own and every other boat from those snapshots,
interpolated, and falls back to local simulation when offline.

See `AGENTS.md` for stack conventions and agent build rules (ponytail,
Graphify).
