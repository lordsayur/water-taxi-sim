# water-taxi

Browser-based online water taxi game. (Scaffold only — no gameplay implemented
yet.)

## Status

Repository scaffold. The devcontainer, toolchain, and a minimal three.js page
exist so development can start. The game itself is not built.

## Stack

- Node 22 + TypeScript (strict, ESM only)
- Express 5 — one process, one port, static host in production and Vite
  middleware in development
- Vite 6 client — source root `client/`, builds to `dist/`
- three.js for rendering
- Shared types in `shared/types.ts`

## Commands

Run all of these inside the devcontainer:

- `npm run dev` — server + Vite HMR at `http://localhost:3000/`
- `npm run typecheck` — `tsc --noEmit`, must pass with zero errors
- `npm run build` then `npm start` — production build, served statically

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

## Conventions

- ESM only (`"type": "module"`); no CommonJS.
- `strict` TypeScript. `npm run typecheck` must stay clean.
- `shared/types.ts` is the network contract. Define it before the files that
  consume it and keep both sides in sync with it.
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
