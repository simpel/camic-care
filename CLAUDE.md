# Therapy

AI connector (Claude, Copilot, ChatGPT) exposing mental health techniques as MCP tools.

## Monorepo layout

| Path | Port | Role |
|------|------|------|
| `apps/api` | 8787 | Tool registry + HTTP API + MCP endpoint (`/mcp`) + OAuth (better-auth) — source of truth |
| `apps/web` | — | Landing page + admin (Astro + React) |
| `packages/db` | — | Drizzle schema + migrations |
| `packages/mcp-tools` | — | MCP tool registrations (mounted by `apps/api` at `/mcp`) |
| `packages/shared` | — | Shared types |

`apps/api` is both the OAuth 2.1 authorization server (better-auth `mcp()` plugin)
and the MCP resource server. The `/mcp` route uses `withMcpAuth` for in-process
token validation; discovery lives at root `/.well-known/oauth-*`. In production
Cloudflare routes `/api/*`, `/mcp*`, and `/.well-known/oauth-*` to this worker.

## Commands

```bash
pnpm dev                                    # all apps in parallel
pnpm --filter @therapy/api dev              # API only
pnpm --filter @therapy/web dev              # web only
pnpm typecheck                              # all packages
pnpm build                                  # all packages
```

## Adding a new tool — checklist

1. **API** — `apps/api/src/tools/<name>.ts` + import in `apps/api/src/index.ts`
2. **MCP tool** — `packages/mcp-tools/src/tools/<name>.ts` + register in `packages/mcp-tools/src/index.ts`
3. **Web** — add to tools catalogue in `apps/web`

See `apps/api/CLAUDE.md` for API tool pattern and DB rules.
See `apps/web/CLAUDE.md` for UI/admin patterns.

## Hard rules

- TypeScript everywhere; no `any`
- Zod for all tool input validation
- No `console.log` in production
- No raw D1 SQL — all DB access via `getDb()` (Drizzle)
- Never modify shadcn components in `apps/web/src/components/ui/` — wrap instead
- Environment variable: `API_BASE_URL` controls the API endpoint the MCP server calls
