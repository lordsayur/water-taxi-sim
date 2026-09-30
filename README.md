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
`storybook-static/` (`python3 -m http.server 6100`) and

```bash
devcontainer exec --workspace-folder . ~/.local/bin/routeup serve water-taxi-storybook --port 6100 --expose
```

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
```

Multiplayer is server-authoritative: `shared/world.ts` holds the `World` (every
player's boat + passenger game) and `server/multiplayer.ts` steps it at 120 Hz
and emits snapshots at 30 Hz. `client/net.ts` sends input and receives
snapshots; the client renders its own and every other boat from those snapshots,
interpolated, and falls back to local simulation when offline.

See `AGENTS.md` for stack conventions and agent build rules (ponytail,
Graphify).
