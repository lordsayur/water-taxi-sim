# water-taxi

Browser-based online water taxi game. This repository is currently a scaffold:
the devcontainer, toolchain, and a minimal three.js page exist so development
can start. Gameplay is not implemented yet.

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
| Game (core) | 3000 | https://water-taxi.try.routeup.dev |
| Storybook | 6100 | https://water-taxi-storybook.try.routeup.dev |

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
shared/     shared types (the network contract)
server/     Express host + Vite middleware (one port)
client/     Vite app root (three.js entry: main.ts)
```

See `AGENTS.md` for stack conventions and agent build rules (ponytail,
Graphify).
