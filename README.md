# water-taxi

Browser-based online water taxi game. Pick up customers at a *Tambing* and
ferry them to another village; fares score by how quickly you deliver. The
water and boat physics follow `water-physics-recreation-plan.md`, the gameplay
loop follows `water-taxi-gameplay-plan.md`. The game runs **offline by default**, entirely in
the browser; Settings has a **Multiplayer** switch when the build has a server. Online, one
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
| Dev server (live source) | 3000 | https://water-taxi-dev.try.routeup.dev |
| Storybook (production build) | 3000 | `/storybook/` on the dev server |

The published game is on GitHub Pages (see below); there is no self-hosted production server.
`scripts/git-hooks/pre-push` (enabled via `git config core.hooksPath scripts/git-hooks`) only
uploads the git-lfs files.
The `-dev` route serves the Vite dev server from source, without hot reload:
edits show after `npm run restart` and a page reload, so nobody's testing is interrupted.

`npm run restart` also rebuilds Storybook, which the dev server serves at `/storybook/`. Its **Features** stories open the real
game in the situation a feature is about, with a memory of their own, so no saved game is touched.

Token-less public URLs are under `try.routeup.dev` and are session-only.

## GitHub Pages

`.github/workflows/pages.yml` tests, builds and publishes the client to
https://lordsayur.github.io/water-taxi-sim/ on every push to `main`. That build has no server,
so the Multiplayer switch is hidden. To turn it on once a backend exists:

1. Set the repository variable `VITE_SERVER` to the backend's URL, and re-run the workflow.
2. Allow the Pages origin with the `cors` option in `server/multiplayer.ts`.

`VITE_SERVER` left undefined (dev, `npm run build`) means "the server that served this page".

### Feedback

Players send bugs and ideas from the phone without a GitHub account. `server/feedback.ts`, a
Cloudflare Worker, posts them as issues. The same workflow deploys it and builds its address into
the game, given two repository secrets (Settings > Secrets and variables > Actions):

- `CLOUDFLARE_API_TOKEN`: made from Cloudflare's "Edit Cloudflare Workers" template.
- `FEEDBACK_GITHUB_TOKEN`: fine-grained, this repository only, Issues: read and write.

Without them the buttons link to GitHub's own forms.

### Visitor count

The published game counts visits with Cloudflare Web Analytics (free). `VITE_ANALYTICS` in `pages.yml` is the
site's token, which is public; without it, as in dev, nothing is counted. Players can turn it off in Settings.

### Relay for friends' rooms

Friends' devices connect directly. Networks that block that (some mobile data) need a TURN relay. Set the
repository variable (not secret: it ends up in the page) `VITE_TURN` to the address Metered's free plan gives,
`https://<app>.metered.live/api/v1/turn/credentials?apiKey=<key>`, and re-run the workflow. Use a credential's
`apiKey`, never the account's `secretKey`. The free plan needs no card and stops at its monthly limit instead of
charging; a relayed friend uses about 0.05 GB an hour. Without it, rooms work over direct lines only.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server, no hot reload |
| `npm run restart` | Rebuild Storybook and restart the server in the background to show edits (log: `/tmp/water-taxi-dev.log`) |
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
| Molecules | `assets/blender/molecules/*.blend` | same (bridge, arch_bridge, flyover_bridge) |
| Organisms | `assets/blender/organisms/village_<i>.blend` | `client/assets/scenes/village_<i>.glb` (Storybook) |
| Template | `assets/blender/templates/game_scene.blend` | `client/assets/world/village.glb` + `client/village.manifest.json` + `client/scene.manifest.json` |

Tiers are **linked** and, above the atom, **collection-instanced**, so an edit
propagates up the hierarchy: an atom mesh is File->Linked (shared mesh data) by
the molecules, each village organism links its molecules/atoms, and the
game-scene template links every organism and instances it as **one object** (a
`COLLECTION`-instanced Empty you drag as a unit). Each village is its own
organism (`village_0..N`); the template (`game_scene.blend`) is the world, and
`tools/export_world.py` derives `village.glb`/`village.manifest.json` from it by
flattening those instances through the dependency graph (`tools/atomic.py`),
since `bpy.data.objects` alone cannot see instanced geometry. Edit a `.blend`
that the kit does not own (or its script) and run `npm run assets`; the derived `.blend`s already show the change (open
them in Blender) and the re-exported `.glb`s/manifests feed the stories and the
game. `npm run assets:relink` re-establishes the atom links if a `.blend` was
rebuilt from scratch by an older generator script.

**The kit is scripted.** `tools/build_kampong.py` (with the mesh builder in
`tools/kampong_kit.py`) writes every atom and molecule `.blend` in its `KIT` table:
houses, school, mosque, shops, fire station, Tambing, walkways, bridges, poles, rails,
wires. Edit the script, not those `.blend`s: rebuilding overwrites hand edits.

**Village layout** is generated, not hand-placed. `tools/design_villages.ts` lays out each
village from a table: trunk walkways, houses reached by gangways, 8 m lanes crossed by an
`arch_bridge`, 17 m channels crossed by a `flyover_bridge`, then railings, power poles with
wires, and moored boats. It runs through the game's own `villageLayouts` and writes
`tools/village_layout.json`, which `tools/build_villages.py` turns into the organisms, one per village.

**The river** is the real one: `tools/trace_river.py` traces the banks from OpenStreetMap into
`shared/river.json` (needs shapely, run only to change the scale or the extent), and `shared/shore.ts` answers for
them everywhere. River data © OpenStreetMap contributors, available under the Open Database License
(https://www.openstreetmap.org/copyright). Village positions (`at`, `turn`) are in the same axes.

```bash
B="blender --background --factory-startup --python"
$B tools/build_kampong.py && npm run assets:models          # the models changed
node --import tsx tools/design_villages.ts                  # the layout changed (devcontainer)
$B tools/build_villages.py && npm run assets:world && npm run assets:scenes
```

`tools/apply_village_layout.py`, `tools/molecules_blend.py` and `tools/relink_tiers.py`
(`assets:relink`) belong to the earlier hand-modelled kit and are superseded.

**Built in three.js, not Blender:** the boat (`client/boatModel.ts`), people
(`client/people.ts`) and the horizon with the RIPAS bridge (`client/landmarks.ts`; its
piers collide via `RIPAS_PIERS` in `shared/islands.ts`). The boat is modular: a spec picks
one part per slot (hull, deck, bow, seats, canopy, engine, extras) from `PARTS`, plus a
livery. Add an entry to a slot to add an option. The `Yard` story previews every combination.

`tests/village.test.ts` checks the result: nothing diagonal, every arch spans water and lands
on flat deck, and a 1.6 m boat corridor runs through every lane and under every arch.

Placement is the transform: each organism's semantic empties (`DOCK_*`,
`BUILDING_*`, `BRIDGE_*`, `FLYOVER_*`) are placed where their building is, and
`tools/export_world.py` reads their world transform (including a village's offset
in the template) for the manifest. Customer walks are derived at load
(`villageLayouts`): a search over the bridge and Tambing footprints from each
Tambing's stair to each building's door, so walkers stay on walkways. The
authored `path` JSON props are legacy (the export still fails if one ends more
than 15 m from its village's dock).
`tests/village.test.ts` checks `village.glb` draws a Tambing at every manifest dock.

Rule 1 (Single Root Collection): every atom/molecule/organism holds its assets
in exactly one root collection named after the asset (`Atom_HouseA`,
`Molecule_Bridge`, `Organism_Village0`), with `ref` (the `WATER_PLANE` authoring
aid) beside it as a top-level collection, excluded from every export.

Conventions: a `ref` collection holds the `WATER_PLANE` (excluded from export and
measurement); an object named with the `_Col` suffix is a collision proxy the
boat collides with; `STAIR`/`STAIR_HI` empties on a Tambing pin its stair
(replacing the silhouette heuristic); custom props (`deck`, `at`) reach glTF
`extras` and are read by `tools/measure_models.py`.

Regenerate and commit the artifacts (`.glb` and manifests are stored with
git-lfs; CI has no Blender, so they must be committed):

```bash
BLENDER=/path/to/blender npm run assets   # models, world, organism scenes, scene
```

The kit and layout scripts are the source of truth (`.blend` for the template): never edit a
`.glb` or a manifest by hand. `tools/export_models.py` is deterministic, so a
re-export with no source change produces no diff.

Blender is needed only to regenerate assets, not to run or test the game. The
devcontainer ships git-lfs but not Blender: point `BLENDER` at a Blender install
whose version matches the one the artifacts were baked with, or run the export
on the host. Normal `npm test` / `npm run build` / CI never need Blender.

### Web Blender (browser, NVIDIA GPU)

Inspect or edit the `.blend` sources from a browser without installing Blender
on the host. It is a **standalone host service**, not part of the devcontainer,
because the app container has no Docker socket:

```bash
cp .devcontainer/.env.example .devcontainer/.env   # set BLENDER_PASSWORD
docker compose -f .devcontainer/blender-compose.yml up -d
```

- UI: https://localhost:3043 (self-signed cert; accept the warning, then log in).
- Routeup feeds off `http://localhost:3050`, so the app's port 3000 is untouched.
- The repo is mounted at `/config/workspace`, so `assets/blender/` is editable
  in place. Exports still run in the devcontainer/host (`npm run assets`).
- `BLENDER_PASSWORD` is required: the web UI has a passwordless root shell.

Public URL (routeup runs on the host):

```bash
~/.local/bin/routeup serve water-taxi-blender --port 3050 --expose
# -> https://water-taxi-blender.try.routeup.dev  (HTTP basic auth)
```

GPU: `lscr.io/linuxserver/blender` needs the **NVIDIA Container Toolkit** on the
host (`sudo pacman -S nvidia-container-toolkit`, then
`sudo nvidia-ctk runtime configure --runtime=docker && sudo systemctl restart
docker`, accepting that restarting Docker drops the running devcontainers).
Driver 580+ is required (this host has 580.178.04). Verify with
`docker exec -it devcontainer-web-blender nvidia-smi`. On a CPU-only host,
first `docker compose -f .devcontainer/blender-compose.yml config` then delete
the `deploy.resources` block.

Multiplayer is server-authoritative: `shared/world.ts` holds the `World` (every
player's boat + passenger game) and `shared/room.ts` steps it at 120 Hz
and emits snapshots at 20 Hz (`SNAPSHOT_HZ`). `server/multiplayer.ts` carries a room over socket.io;
`client/peer.ts` carries one from a player's browser over PeerJS (phone > Friends, up to 8 boats, also on
GitHub Pages). Friends' devices need a direct line: a network that blocks it needs a TURN relay, not set up yet. `client/net.ts` sends input and receives
snapshots; the client simulates its own boat, corrected by them, and draws the others from them,
interpolated, and falls back to local simulation when offline.

See `AGENTS.md` for stack conventions and agent build rules (ponytail,
Graphify).
