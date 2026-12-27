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
- Tool modules are thin adapters: read `requestContext` for the userId,
  delegate the actual work to `@repo/db/queries`, then re-attach
  presentation (`site-url.ts` links) on the way out. New tool logic
  belongs in the query layer so the in-app chat tools stay behaviorally
  identical.
- The serialized JSON output of the free tools is a **compatibility
  contract** — connected assistants parse it. Don't reorder fields,
  rename keys, or "improve" wording in existing tool responses or
  descriptions.
- There's no free/paid feature split — every tool runs for every user, and
  no MCP tool gates per-call on AI credits: `billing_status.ts` is a plain
  read (`getEntitlements()` from `@repo/billing`) so a client can check
  balance, but nothing here spends. LLM compute (insights) runs on a daily
  cron (`apps/web/app/api/cron/insights-refresh`), never inside a tool
  call — `insights-get.ts` only ever reads the cache
  (`getCachedInsightWithMeta` from `@repo/ai/insights`). Never register
  tools conditionally per user — stateless mode gives you no reliable
  per-request registration point, and a stable tool list with gated behavior
  is what MCP clients expect.
