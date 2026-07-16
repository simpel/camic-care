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
- `proxy.ts` (Next 16's renamed `middleware.ts`) does two things: (1) answers CORS (incl. OPTIONS preflight) with `Access-Control-Allow-Origin: *` for the MCP OAuth + transport endpoints (`/api/auth/mcp/*`, `/api/mcp`) so browser-based MCP clients (claude.ai, Inspector's "Direct" mode) can reach them — these authenticate with a bearer token/PKCE, never cookies, so wildcard-origin is safe; Better Auth also sets `*` on the actual responses. (2) Injects an `x-pathname` request header on page routes so authed layouts can build redirect-after-login URLs. The credentialed session endpoints (`/api/auth/sign-in/*`, `get-session`) deliberately get **no** CORS — they must stay same-origin, which is why `lib/auth-client.ts` sets no `baseURL` (defaults to the current origin) and `auth.ts` trusts `VERCEL_URL` + `AUTH_TRUSTED_ORIGINS` for CSRF on preview deploys.
