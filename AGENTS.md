# camic-health — agent instructions

Camic Health is a therapy-support web app: users work through evidence-based CBT/DBT/ACT techniques via in-app chat or a bundled MCP server, backed by a free tier and five paid credit tiers (every account gets every feature — credits only gate how much AI it can run). Turborepo monorepo, `pnpm`-managed, Next.js + Prisma/Postgres + Stripe + Vercel AI SDK. See `README.md`/`FEATURES.md` for the full product description.

Cross-tool project instructions — Claude Code loads this file automatically via the `@AGENTS.md` import in `CLAUDE.md`; other agents (Antigravity, Codex, Cursor, Copilot, etc.) read it directly.

## Essential commands

```sh
pnpm install
pnpm check    # lint + typecheck + tests, cached. The same command CI runs.
pnpm build
```

Run tasks for one package through turbo, which generates the Prisma client first: `pnpm turbo run check-types test --filter=@repo/ai`.

Per-package commands (migrations, seeding, MCP inspector, etc.) live in that package's own `AGENTS.md` — see "Monorepo structure" below.

## Boundaries

The scannable version of the rules with real, hard-to-reverse consequences if skipped. Each is explained in full where noted — read that file before touching the area it covers.

- **Never edit a Prisma migration that's already been applied anywhere** (`packages/db/AGENTS.md`) — Prisma's checksum rejects it; fix forward with a new migration instead. (A mistake this exact instruction has already caught once.)
- **Never call `generateText`/`generateObject`/`streamText` from `ai` directly** — every model call goes through `packages/ai/src/run-llm.ts`'s wrappers, which is what makes credit metering and safety-model-allowlisting work at all (`packages/ai/AGENTS.md`).
- **Never add a `userId` column to a new user-owned table** — reference `profileId` instead; `User` is a login credential, `Profile` is the durable data owner (`packages/db/AGENTS.md`).
- **Never send PII (names, emails, user ids) to an LLM** — only redacted free text and coarse (day-granularity) dates, via `packages/ai/src/redact.ts` (`packages/ai/AGENTS.md`).
- **Never hand-edit `packages/ui/src/shadcn/`** (except `form.tsx`, a documented exception) — the next `shadcn update` silently overwrites it (`packages/ui/AGENTS.md`).
- **Never inline a `role !== "admin"` check** — use `apps/web/lib/require-admin.ts`'s helpers, the one place this has already drifted and been re-consolidated once (`apps/web/AGENTS.md`).
- **Never push directly to `main`**, or edit files on it directly.
- **Before starting non-trivial work on an issue, check for an existing PR that already addresses it** (`gh pr list --search "<issue number or keywords>"`, or the equivalent GitHub MCP search tool) — see `docs/agents/issue-tracker.md`. Prefer building on existing work over a duplicate, near-identical PR.

## Branch strategy

- **`main` is the only long-lived branch** and the repo's default. New branches fork from `main`, and pull requests target `main` (`gh pr create --base main`, or the equivalent GitHub MCP tool where `gh` isn't available — see `docs/agents/issue-tracker.md`).
- **PR titles are Conventional Commits** (`feat: …`, `fix: …`, `chore: …`, `docs: …`, `refactor: …`, `test: …`, `ci: …`; `!` after the type for a breaking change). The `PR title` check enforces it. PRs are squash-merged, so the title becomes the commit on `main`.
- **Merging to `main` does not deploy.** release-please keeps one open release PR that bumps the version and writes `CHANGELOG.md` from those titles (`fix` = patch, `feat` = minor). Merging the release PR tags `vX.Y.Z` and deploys that commit to production (`.github/workflows/release.yml`). Never edit the version or `CHANGELOG.md` by hand.
- **Rollback:** run the Release workflow by hand with an earlier SHA; it redeploys that image without building.

## Code quality

- **Done means `pnpm check` passes.** Zero warnings: fix the cause rather than disabling a rule. A disable comment needs a reason after `--`.
- **No `any`.** Use `unknown` and narrow it, or the generated Prisma types. `next build` skips type errors, so `check-types` is the only thing that catches them.
- **A bug fix comes with a test that fails without it.** Don't write tests for coverage alone.
- **Keep the diff to the task.** No drive-by refactors or reformatting; most files aren't Prettier-formatted, so don't run `pnpm format` as part of other work.
- **Delete what you replace.** No dead code, unused exports or commented-out blocks. Git has the history.
- **Look for an existing helper before writing one**, and add a dependency only when the alternative is worse.

## CI

- `ci.yml` runs on pull requests and `main`, except for docs-only changes: `check` (`pnpm check`), and `database-and-build` (every migration from empty, seed, production build).
- GitHub can't enforce checks on this plan. **Don't merge until CI is green**, the release PR included, since merging that one deploys.
- For anything that needs a real database, use the Docker one: `pnpm db:up`, then `pnpm db:deploy` and `pnpm db:seed`. Never point local tools at production.
- The person who owns this repo tests features themselves; don't automate the full feature flow.

## Monorepo structure

Each package documents its own commands and conventions in its own package-level file — read the linked file before working in that area rather than relying on a summary here, so there's one place these can't drift out of sync:

- [`apps/web`](apps/web/AGENTS.md) — Next.js 16 App Router app: pages, API routes, Better Auth, Vercel cron jobs, the MCP route
- [`packages/db`](packages/db/AGENTS.md) — Prisma schema/migrations, Postgres client, shared query layer
- [`packages/ai`](packages/ai/AGENTS.md) — Server-side LLM calls via Vercel AI SDK + OpenAI, metered wrappers, insights, chat tools
- [`packages/billing`](packages/billing/AGENTS.md) — Stripe integration, subscription tiers, credit holds, entitlements
- [`packages/ui`](packages/ui/AGENTS.md) — Shared UI primitives (shadcn + Base UI) and composed components
- [`packages/mcp`](packages/mcp/AGENTS.md) — Stateless MCP server
- [`packages/config`](packages/config/AGENTS.md) — Shared ESLint/TypeScript configs

A package's `CLAUDE.md` is always a one-line `@AGENTS.md` import, so every tool reads the same text.

**Topic rules** live in [`.agents/rules/`](.agents/rules/), one file per topic, and load only when a matching file is touched. `.claude/rules` is a symlink to it. The frontmatter carries both formats: `paths` for Claude Code, `trigger`/`glob` for Antigravity. When adding or editing one:

- Keep `paths` and `glob` in step and as narrow as they can be.
- Never `@`-import a rule from an `AGENTS.md`: an import loads every time and defeats the scoping.
- Quote the `description`. Invalid YAML makes Claude Code ignore `paths` and load the rule in every session.
- Stay under ~10,000 characters per file. Antigravity silently truncates past ~12,000.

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
- **Shared packages** (`@repo/db`, `@repo/ui`, and anything else cross-cutting): rebase on latest `main` before opening a PR if another agent may have touched the same package concurrently.
- **Concurrent dev servers**: the dev server defaults to port 3030 — override it if one's already running, e.g. `PORT=3031 pnpm --filter web dev`.
