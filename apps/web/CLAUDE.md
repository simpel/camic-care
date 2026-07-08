# apps/web

## Purpose

Next.js 16 App Router app — pages, API routes, the MCP route, and UI composition. Auth (Better Auth) lives here since sessions are request-scoped to this app.

## Key commands

- `pnpm --filter web dev` — dev server (port 3000)
- `pnpm --filter web build` — production build
- `pnpm --filter web check-types` — typecheck (also runs `next typegen`)
- `pnpm --filter web mcp:inspector` — launch MCP Inspector's UI (paste `http://localhost:3000/api/mcp`, transport Streamable HTTP, header `Authorization: Bearer <MCP_API_KEY>`); requires `pnpm dev` running
- `pnpm --filter web mcp:inspector:cli` — non-interactive `tools/list` check against the local MCP route via `MCP_API_KEY`

## Conventions

- Env vars live in `.env` (local) — see `.env.example` for the full list. `DATABASE_URL`/`DIRECT_URL` are duplicated here from `packages/db/.env` because Next.js only loads env files from the app directory, not the monorepo root.
- Import shadcn primitives from `@repo/ui/shadcn/components/ui/*`, composed components from `@repo/ui/components/*`. Never edit `@repo/ui`'s `src/shadcn/` directly from this app.
- `lib/auth.ts` (server) and `lib/auth-client.ts` (browser) are the only places that construct Better Auth instances — import `auth`/`authClient` from there, don't re-instantiate.
- `app/api/[transport]/route.ts` (matches `mcp-handler`'s expected mount convention — URL is still `/api/mcp`) is auth-gated (Better Auth OAuth session via `withMcpAuth`, or `MCP_API_KEY` bearer token as a dev-only shortcut for non-browser clients like MCP Inspector's CLI) before delegating to `@repo/mcp`'s stateless handler — keep it that way when adding real tools.
- `proxy.ts` (Next 16's renamed `middleware.ts`) adds CORS headers to `/api/auth/*` and `/api/[transport]`, allowlisted via `lib/mcp-cors.ts`. This exists only so browser-based MCP tools (Inspector's "Direct" mode) can reach the server from a different origin — real MCP clients (Claude Desktop, `mcp-remote`) run outside a browser and never hit CORS at all.
