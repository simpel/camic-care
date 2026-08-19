# camic-health — agent instructions

Camic Health is a therapy-support web app: users work through evidence-based CBT/DBT/ACT techniques via in-app chat or a bundled MCP server, backed by a free tier and five paid credit tiers (every account gets every feature — credits only gate how much AI it can run). Turborepo monorepo, `pnpm`-managed, Next.js + Prisma/Neon Postgres + Stripe + Vercel AI SDK. See `README.md`/`FEATURES.md` for the full product description.

Cross-tool project instructions — Claude Code loads this file automatically via the `@AGENTS.md` import in `CLAUDE.md`; other agents (Antigravity, Codex, Cursor, Copilot, etc.) read it directly.

## Essential commands

```sh
pnpm install
pnpm build
pnpm lint
pnpm run check-types
```

Per-package commands (migrations, seeding, MCP inspector, etc.) live in that package's own `AGENTS.md` — see "Monorepo structure" below.

## Boundaries

The scannable version of the rules with real, hard-to-reverse consequences if skipped. Each is explained in full where noted — read that file before touching the area it covers.

- **Never edit a Prisma migration that's already been applied anywhere** (`packages/db/AGENTS.md`) — Prisma's checksum rejects it; fix forward with a new migration instead. (A mistake this exact instruction has already caught once.)
- **Never call `generateText`/`generateObject`/`streamText` from `ai` directly** — every model call goes through `packages/ai/src/run-llm.ts`'s wrappers, which is what makes credit metering and safety-model-allowlisting work at all (`packages/ai/AGENTS.md`).
- **Never add a `userId` column to a new user-owned table** — reference `profileId` instead; `User` is a login credential, `Profile` is the durable data owner (`packages/db/AGENTS.md`).
- **Never send PII (names, emails, user ids) to an LLM** — only redacted free text and coarse (day-granularity) dates, via `packages/ai/src/redact.ts` (`packages/ai/AGENTS.md`).
- **Never hand-edit `packages/ui/src/shadcn/`** (except `form.tsx`, a documented exception) — the next `shadcn update` silently overwrites it (`packages/ui/AGENTS.md`).
- **Never inline a `role !== "admin"` check** — use `apps/web/lib/require-admin.ts`'s helpers, the one place this has already drifted and been re-consolidated once (`apps/web/AGENTS.md`).
- **Never push directly to `preview` or `main`**, or edit files on either branch directly.
- **Before starting non-trivial work on an issue, check for an existing PR that already addresses it** (`gh pr list --search "<issue number or keywords>"`, or the equivalent GitHub MCP search tool) — see `docs/agents/issue-tracker.md`. Prefer building on existing work over a duplicate, near-identical PR.

## Branch strategy

- **`main` is production.** Deployed live; never target it directly with a feature PR.
- **`preview` is the default/integration branch.** It's the GitHub repo's default branch, and where all new work lands first.
- New branches fork from `preview`. Pull requests target `preview` (`gh pr create --base preview`, or the equivalent GitHub MCP tool where `gh` isn't available — see `docs/agents/issue-tracker.md`) — though `preview` being the repo default means this is now the default target anyway. `main` only receives merges from `preview` (a release/promotion step), never a feature branch directly.

## Testing

- **Default to verifying via the PR's preview deployment, not local infrastructure.** Pushing a branch triggers a Vercel preview build against a real, freshly-cloned Neon Postgres branch — migrations, env wiring, and the built app all get exercised for real, without any local setup. The person who owns this repo tests in preview themselves; don't spend turns provisioning a local dev server or a throwaway database to pre-verify something the preview loop already covers for free. Push, then check build/runtime results (Vercel MCP tools) rather than reproducing the environment locally first.
- Unit/type tests that don't need real infrastructure (`check-types`, package `test` scripts against mocked data) are cheap and fine to run locally as you go — this is about not standing up a database, dev server, or other real backing service just to self-verify before a push.
- Reserve local environment setup (a throwaway Postgres, a running dev server) for when the preview loop is genuinely too slow for what you're debugging, or the user explicitly asks for local verification.

## Monorepo structure

Each package documents its own commands and conventions in its own package-level file — read the linked file before working in that area rather than relying on a summary here, so there's one place these can't drift out of sync:

- [`apps/web`](apps/web/AGENTS.md) — Next.js 16 App Router app: pages, API routes, Better Auth, Vercel cron jobs, the MCP route
- [`packages/db`](packages/db/AGENTS.md) — Prisma schema/migrations, Neon Postgres client, shared query layer
- [`packages/ai`](packages/ai/AGENTS.md) — Server-side LLM calls via Vercel AI SDK + AI Gateway, metered wrappers, insights, chat tools
- [`packages/billing`](packages/billing/AGENTS.md) — Stripe integration, subscription tiers, credit holds, entitlements
- [`packages/ui`](packages/ui/AGENTS.md) — Shared UI primitives (shadcn + Base UI) and composed components
- [`packages/mcp`](packages/mcp/AGENTS.md) — Stateless MCP server
- [`packages/config`](packages/config/AGENTS.md) — Shared ESLint/TypeScript configs

Every package's conventions live in its own `AGENTS.md`, same status as this file — a package's `CLAUDE.md` is always just a one-line `@AGENTS.md` import, so Claude Code and Antigravity end up with identical content everywhere in the tree, not just at the root.

**Why some packages also have files under `.agents/rules/`:** Claude Code loads a directory's `CLAUDE.md`/`AGENTS.md` in full, however long, the moment it reads a file there. Google Antigravity's equivalent — a nested `AGENTS.md`, auto-loaded once you enable **Settings → Agent → "Load nested AGENTS.md files"** — silently truncates anything past ~12,000 characters with no warning. `apps/web`, `packages/billing`, `packages/ai`, and `packages/db` had content that didn't fit a single file under that limit, so the overflow is split out into topic files under [`.agents/rules/`](.agents/rules/) (e.g. `.agents/rules/web/admin-cms.md`), each glob-scoped to the paths it covers and independently under the limit. Claude Code still gets everything in one shot — each package's `AGENTS.md` pulls its rule files back in via `@` imports — while Antigravity loads the package index plus whichever rule files match the path it's working in, all still under the limit individually. Don't grow one of these package or rule files back past ~10,000 characters without re-splitting; there's no warning when Antigravity silently drops the rest.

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
- **Shared packages** (`@repo/db`, `@repo/ui`, and anything else cross-cutting): rebase on latest `preview` before opening a PR if another agent may have touched the same package concurrently.
- **Concurrent dev servers**: the dev server defaults to port 3030 — override it if one's already running, e.g. `PORT=3031 pnpm --filter web dev`.
