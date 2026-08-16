# camic-health — agent instructions

Turborepo monorepo, `pnpm`-managed. Cross-tool project instructions — Claude Code loads this file automatically via the `@AGENTS.md` import in `CLAUDE.md`; other agents (Codex, Cursor, Copilot, etc.) read it directly.

## Branch strategy

- **`main` is production.** Deployed live; never target it directly with a feature PR.
- **`preview` is the default/integration branch.** It's the GitHub repo's default branch, and where all new work lands first.
- New branches fork from `preview`. Pull requests target `preview` (`gh pr create --base preview`, or the equivalent GitHub MCP tool where `gh` isn't available — see `docs/agents/issue-tracker.md`) — though `preview` being the repo default means this is now the default target anyway. `main` only receives merges from `preview` (a release/promotion step), never a feature branch directly.

## Testing

- **Default to verifying via the PR's preview deployment, not local infrastructure.** Pushing a branch triggers a Vercel preview build against a real, freshly-cloned Neon Postgres branch — migrations, env wiring, and the built app all get exercised for real, without any local setup. The person who owns this repo tests in preview themselves; don't spend turns provisioning a local dev server or a throwaway database to pre-verify something the preview loop already covers for free. Push, then check build/runtime results (Vercel MCP tools) rather than reproducing the environment locally first.
- Unit/type tests that don't need real infrastructure (`check-types`, package `test` scripts against mocked data) are cheap and fine to run locally as you go — this is about not standing up a database, dev server, or other real backing service just to self-verify before a push.
- Reserve local environment setup (a throwaway Postgres, a running dev server) for when the preview loop is genuinely too slow for what you're debugging, or the user explicitly asks for local verification.

## Monorepo structure

See root `README.md` for install/build commands and env vars. Each package documents its own commands and conventions in its own package-level file — read the linked file before working in that area rather than relying on a summary here, so there's one place these can't drift out of sync:

- [`apps/web`](apps/web/CLAUDE.md) — Next.js 16 App Router app: pages, API routes, Better Auth, Vercel cron jobs, the MCP route
- [`packages/db`](packages/db/CLAUDE.md) — Prisma schema/migrations, Neon Postgres client, shared query layer
- [`packages/ai`](packages/ai/CLAUDE.md) — Server-side LLM calls via Vercel AI SDK + AI Gateway, metered wrappers, insights, chat tools
- [`packages/billing`](packages/billing/CLAUDE.md) — Stripe integration, subscription tiers, credit holds, entitlements
- [`packages/ui`](packages/ui/AGENTS.md) — Shared UI primitives (shadcn + Base UI) and composed components
- [`packages/mcp`](packages/mcp/AGENTS.md) — Stateless MCP server
- [`packages/config`](packages/config/AGENTS.md) — Shared ESLint/TypeScript configs

**Why some are `AGENTS.md` and some are `CLAUDE.md`:** every one of these is meant to be read by any agent working in that directory, but the two loading mechanisms have different limits. Claude Code loads a directory's `CLAUDE.md` in full, however long, the moment it reads a file there. Google Antigravity's equivalent — a nested `AGENTS.md`, auto-loaded once you enable **Settings → Agent → "Load nested AGENTS.md files"** — silently truncates anything past ~12,000 characters with no warning, so a file too big for that limit is worse off named `AGENTS.md` than left alone. `packages/ui`, `packages/mcp`, and `packages/config` fit comfortably under that limit, so they're `AGENTS.md` (single source of truth; each package's `CLAUDE.md` is a one-line `@AGENTS.md` import, same pattern as this file and root `CLAUDE.md`). `apps/web`, `packages/billing`, `packages/ai`, and `packages/db` are at or over it, so they stay plain `CLAUDE.md` — Antigravity won't auto-load them, but the pointers above still work for any agent that reads a linked file when told to, which is why this list exists at all.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`simpel/camic-health`). See `docs/agents/issue-tracker.md`.

### Domain docs

Multi-context — root `CONTEXT-MAP.md` + per-package `CONTEXT.md`/`docs/adr/` under `apps/*` and `packages/*`. See `docs/agents/domain.md`.

## Design & product context

- [`.design-system.md`](.design-system.md) — brand, typography, color tokens, and motion/UI-polish conventions (e.g. `NumberFlow` for metrics). Read before writing or reviewing UI code.
- [`.agents/product-marketing.md`](.agents/product-marketing.md) — audience, positioning, glossary, and voice. Read before writing user-facing copy (marketing pages, emails, articles).

## Multi-agent & worktree conventions

- **Worktree isolation**: if another agent (e.g. Antigravity) is active in the primary checkout, work in a dedicated git worktree instead of alongside it: `git worktree add ../camic-health-<tool> -b <tool>/<task>`. Remove it once the branch's PR is merged or abandoned.
- **Branch naming**: `claude/<feature-name>` for Claude Code; `<tool>/<feature-name>` for other agents.
- **Never edit files directly on `preview` or `main`.**
- **Shared packages** (`@repo/db`, `@repo/ui`, and anything else cross-cutting): rebase on latest `preview` before opening a PR if another agent may have touched the same package concurrently.
- **Concurrent dev servers**: override the port if one's already running, e.g. `PORT=3001 pnpm --filter web dev`.
