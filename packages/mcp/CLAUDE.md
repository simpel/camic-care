# @repo/mcp

## Purpose

MCP (Model Context Protocol) server for this monorepo, built on Vercel's
`mcp-handler` (wraps `@modelcontextprotocol/sdk`). Exposes tools over
Streamable HTTP in **stateless** mode only — no stdio, no SSE, no in-memory
session state. Mounted at `apps/web/app/api/mcp/route.ts`, gated behind a
Better Auth session check before delegating to `mcpHandler`.

## Key commands

- `pnpm --filter @repo/mcp check-types` — type-check the package.

## Conventions

- Add new tools in `src/` via `server.registerTool(...)` inside
  `src/server.ts`. Keep each tool's logic in its own module if it grows
  beyond a few lines, and import it into `server.ts`.
- The handler must stay stateless: no module-level mutable state, no
  caching across invocations. Any state that needs to persist goes through
  `@repo/db`, never through in-memory variables here.
- Do not enable SSE or a `sessionIdGenerator` — both break the stateless
  serverless assumption this package is built on.
- `src/index.ts` re-exports the public surface (`mcpHandler`), imported by
  `apps/web/app/api/mcp/route.ts`.
