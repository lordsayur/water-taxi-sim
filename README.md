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
