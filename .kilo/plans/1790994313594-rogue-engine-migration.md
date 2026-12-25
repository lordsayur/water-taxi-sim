# Blender as the asset & scene authoring source of truth

## Goal

Replace the code-generated asset pipeline with Blender-authored `.blend`
sources, using atomic-design tiers, so editing an atom propagates to every
molecule, organism, story and the live scene with one command. Rogue Engine is
dropped (scratch that): the authoring tool is Blender, run on the host by
cloning the repo, editing a `.blend`, and pushing.

All authoritative gameplay/collision data comes from Blender via
`village.manifest.json`, which the multiplayer server and the client both load.

## Decisions already made

- **Village is a baked Blender artifact; the `.blend` is the source of truth.**
  `shared/village.ts`, `shared/authoredVillage.ts`, `shared/villageLayout.ts`
  and `shared/worldDocks.ts` are retired as runtime generators — placement is
  authored, not seeded.
- **All gameplay data comes from Blender.** The export emits
  `village.manifest.json`: pillar colliders, stair/berth, dock positions +
  names, building centres and customer walk paths.
- **Atomic design** uses Blender **File->Linked object meshes** below the
  organism (molecules link/share atom mesh data) and **collection instances**
  above it: the game-scene template File->Links every organism collection and
  instances it as one object. Editing an atom and re-exporting propagates on the
  next export. *(Superseded: the original note claimed collection instancing was
  infeasible because `use_selection` exports 0 meshes for an `instance_collection`.
  That was wrong — the glTF exporter resolves instance collections; the exporters
  just have to walk the evaluated dependency graph (`depsgraph.object_instances`,
  `tools/atomic.py`) rather than `bpy.data.objects`, which only sees the instance
  Empty.)* Your term "molecule" is used for both derived tiers (bridge and elevated bridge are
  both molecules); the hierarchy enforces the rest.
- **Water reference plane** is a named `WATER_PLANE` object (Y=0) plus a `ref`
  collection in every atom/molecule/organism `.blend`, excluded from export and
  ignored by measurement.
- **Fares and story text are constants** and stay in code; everything geometric
  is data.
- **The game scene is also a `.blend`** (`assets/blender/templates/game_scene.blend`).
  It owns the static environment — sun direction/colour/intensity, hemisphere
  light, camera FOV/near/far, water-plane size — exported as
  `scene.manifest.json`, which `client/ocean.ts` applies when it builds the
  scene. The procedural GLSL — Gerstner waves, the wake field and the sky/fog
  colours that live in the shader source — stays code (physics-coupled and
  derivative of `shared/waves.ts`), per the user's decision. `client/ocean.ts`
  keeps its shaders; only its hard-coded environment numbers move to data.

## Why a manifest of instances, not one monolithic `village.glb`

The multiplayer server is authoritative and runs headless in the container
(`shared/world.ts` → `buildWorldGeometry`). A single baked `village.glb` has no
runtime class loader in Node three.js and would leave the server unable to
derive collision. Instead the organism `.blend` writes a `village.manifest.json`
listing **instances** (model name, world x/z/yaw, and per-instance stair/berth
for docks). The server loads the manifest + per-atom `models.manifest.json`
colliders and rebuilds `WorldGeometry` purely; the client renders
`village.glb`. This keeps determinism, the server authority, and the ability to
validate colliders headlessly, while the `.blend` remains the single source of
truth. `village.glb` is the visual product; the JSON is the collision product —
both emitted from the same organism file by the same script.

## Current state (what exists, what changes)

| Concern | Today | Target |
|---|---|---|
| Atoms | `assets/models/Model/*.blend` → GLB via `tools/export_models.py` | same, reorganized into `assets/blender/atoms/`, each with `ref` water plane |
| `models.manifest.json` | `tools/measure_models.py` reads GLBs, derives foot/deck/pillars/stair | same tool, must ignore `WATER_PLANE`/`ref` |
| Molecules (bridge, flyover) | code-only in `shared/prefabs.ts:197` `COMPOSITES` | `assets/blender/molecules/{bridge,flyover_bridge}.blend` linking atom meshes; baked GLB; manifest no longer code-assembled |
| Organism (village) | generated: `shared/village.ts:110`, `shared/authoredVillage.ts:39` | `assets/blender/organisms/village_<i>.blend` linking molecule/atom collections; export emits `village.glb` + `village.manifest.json` |
| Dock defs | hand-coded `shared/docks.ts:31` `DOCKS` | dock empties + custom props in the organism; exported into `village.manifest.json` |
| Bridge receivers | `shared/receivers.ts:25` guesses | receiver empties in each molecule/atom `.blend`, exported |
| Server geometry | builds from TS generators | loads `village.manifest.json` (no code generation) |
| Stories/scene | import GLBs via `import.meta.glob` | unchanged discovery; regenerate after export |
| GLB storage | committed in git | **git-lfs** (add `.gitattributes`) since atoms/molecules/organism multiply GLB count/size |
| Game scene environment | hard-coded in `client/ocean.ts` (`SUN`, hemisphere/directional light, camera FOV, water size) | `assets/blender/templates/game_scene.blend` + `scene.manifest.json`; shaders stay code |

## Blender authoring conventions (normative)

1. **Units/axes**: metres, Z-up in Blender; export `export_yup=True` as today.
2. **`WATER_PLANE`**: a plane at Z=0 named exactly `WATER_PLANE`, in collection
   `ref`. It is a visual/reference object only. It must be:
   - excluded from export (`hide_render=True` + exporter `use_renderable`, or a
     per-job name filter), and
   - skipped by `measure_models.py` and by manifest generation.
3. **Named anchors** (empties) carry semantics, exported as glTF `extras` via
   `export_extras=True`:
   - `STAIR` in atoms with a stair (low/high ends) — replaces the heuristic in
     `measure_models.py:209`.
   - `RECEIVER` in buildings/molecules (replaces `shared/receivers.ts`).
   - `DOCK` in the organism, with custom props `name` (string) and `berth`
     (vector) — replaces `shared/docks.ts`.
   - `_Col` / `_Col_2` collision meshes per `assets/prefabs/README.md` — the
     source of pillar colliders (replaces the silhouette heuristic in
     `measure_models.py:185`).
4. **Instance the atom, don't copy**: molecules link atom objects from the atom
   `.blend` and use collection instances; organisms link molecules and atoms.
5. **One command per tier**:
   - `npm run assets:atoms` → export atom GLBs → `measure_models.py` →
     `client/models.manifest.json`
   - `npm run assets:molecules` → bake molecule GLBs (+ manifests)
   - `npm run assets:world` → bake `village.glb` + `village.manifest.json`
   - `npm run assets` → all three in order; then client/scene/stories pick the
     new files up (dev HMR; prod needs a rebuild)
6. **Blender version pinning**: container installs the matching Blender version
   in `postCreateCommand` (currently `blender` is neither on the host nor in the
   container). Export runs headless in the container; authoring is host-side GUI.

## Ordered tasks

1. **Repo/asset layout + LFS.** Create `assets/blender/{atoms,molecules,world}/`,
   move existing `assets/models/Model/*.blend` under `atoms/`. Add `.gitattributes`
   for `*.blend`, `*.glb` via git-lfs; migrate tracked binaries (`git lfs
   migrate import`). Update `tools/export_models.py` paths.
2. **Atom refactor.** Add a `ref` collection with `WATER_PLANE` to every atom
   `.blend`; add explicit `STAIR` and `_Col` objects where the measurement
   heuristics currently guess. Update `tools/export_models.py` and
   `tools/measure_models.py` to respect the new conventions (ignore `ref`,
   prefer named anchors over heuristics, keep heuristics as fallback for the
   packs that lack anchors).
3. **Molecule blends.** Create `bridge.blend` and `flyover_bridge.blend` by
   linking the pier-kit atom meshes and placing instances to reproduce
   `shared/prefabs.ts:145` `flyoverParts()` exactly (the span/ramp/pillar
   ladder). Export baked molecule GLBs + a molecule manifest. Delete
   `COMPOSITES` assembly in `shared/prefabs.ts` / `client/prefabs.ts:35`
   `assemble()`; `measure()`/`placePrefab` read the baked molecule manifest
   instead.
4. **Organism blend.** Create `village.blend` reproducing the authored region
   (`shared/authoredVillage.ts:39`) with atom/molecule instances, `DOCK` empties
   (names, yaw, berth), `RECEIVER`-aligned bridges, and building instances. Drop
   the procedural generated villages (`worldVillages`' first three) unless you
   want them reproduced as additional scenes — decide as part of this task.
5. **World export script.** New `tools/export_world.py`: bake `village.glb`
   (instances applied) and write `village.manifest.json` with schema
   `{ version, docks:[{name,x,z,yaw,berth,wait}], buildings:[{name,x,z,yaw,path}],
   segments:[...], flyovers:[...], pillars:[...] }`. `path` comes from
   `RECEIVER`/bridge-node empties so customers still walk bridges.
6. **Runtime loaders.** Replace `buildWorldGeometry` (`shared/world.ts:89`) with
   a loader that reads the committed `village.manifest.json` + per-atom
   colliders. Replace `client/villageScene.ts` generation with GLB instantiation
   from the manifest. Keep `mapToVillage` (`shared/map.ts:42`) as the shape
   target — `village.manifest.json` should be compatible with `MapData` where
   possible.
7. **Retire generators + tests.** Remove `shared/village.ts`,
   `shared/authoredVillage.ts`, `shared/villageLayout.ts`, `shared/worldDocks.ts`,
   `shared/receivers.ts`. Replace `tests/village.test.ts` (generator invariants)
   with manifest-validation tests: no overlapping building AABBs, every dock has
   a stair/berth, every building has a `path`, colliders within map bounds.
8. **Game-scene blend.** Create `assets/blender/templates/game_scene.blend`: a
   `ref` collection with `WATER_PLANE`, the sun (`SUN` empty, with direction,
   colour and intensity custom props), a hemisphere-light empty (sky/ground
   colour, intensity), and a `CAMERA` (fov/near/far). New
   `tools/export_scene.py` writes `client/scene.manifest.json`:
   `{ version, sun:{dir,color,intensity}, hemisphere:{sky,ground,intensity},
   camera:{fov,near,far}, water:{size} }`. `client/ocean.ts` reads it in place of
   its hard-coded `SUN`/light/FOV/size values (shader GLSL untouched). Add
   `npm run assets:scene`; `assets` runs atoms → molecules → world → scene.
   The scene also gets a Storybook story (`client/gameScene.stories.ts`) that
   renders the authored environment on the water with a **free fly camera**
   (WASD + mouse-look, pointer lock; not the orbit chase used by the game), so
   the user can fly around the scene to inspect it. Add a `attachFly` helper
   next to `attachOrbit` in `client/ocean.ts` (orbit stays for gameplay).
9. **CI hook.** No host Blender is assumed in CI, so `village.glb` +
   `village.manifest.json` + `scene.manifest.json` are **committed artifacts**,
   and CI runs `npm test` + `npm run typecheck` against them. Add a guard test
   that the manifest version matches and that every instance's model exists in
   `models.manifest.json`.

## Validation

- `npm run assets` on the host/container reproduces GLBs + all three manifests
  (`models`, `village`, `scene`) with no diff (deterministic export).
- `npm test` green: new manifest-validation tests + existing
  `physics/gameplay/multiplayer/prefabs/collide` tests (prefabs tests rewritten
  to read baked molecules instead of `COMPOSITES`).
- `npm run typecheck` clean.
- `npm run storybook`: every model still appears (auto-discovery) and the
  village story renders the authored organism.
- Targeted edit check: move a wall in one atom `.blend`, `npm run assets`, and
  confirm the atom story, the molecule story, the village story and the live
  game all change — the propagation requirement.
- Server smoke: start server, connect two clients, confirm collision still
  matches the rendered village (authoritative geometry == visual).

## Risks

- **Server no longer runs generators**: collision correctness now depends on the
  committed `village.manifest.json`; the guard test is the safety net.
- **Named anchors vs heuristics**: atoms without `_Col`/`STAIR` fall back to
  today's measurement, so migration can be incremental per model.
- **Git-LFS is required** once molecules/organism GLBs are committed; without it
  the repo grows fast. LFS must be installed in CI and the devcontainer.
- **Blender version drift** changes exports; pin the version and treat GLB+
  manifests as generated artifacts.
- **Procedurally generated villages**: the current world includes three seeded
  villages in addition to the authored region. If they should survive, they must
  be reproduced as additional organism scenes; this is an explicit open item in
  task 4.

## Open questions

- Should the three seeded villages (`worldVillages` first entries) be kept as
  authored scenes, or is the single authored region the whole world now?
- Docker/devcontainer Blender vs host-only: export in the container (reproducible
  CI) needs a pinned Blender image; confirm that's acceptable alongside host GUI
  authoring.
