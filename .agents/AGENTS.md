# Project Rules & Conventions (camic-health)

This file consolidates repository-wide guidelines, monorepo architecture rules, and package conventions. All AI agents working in this repository must follow these rules.

---

## 1. Repository & Branch Strategy

- **Default Branch**: `preview` is the integration branch and default target for PRs (`gh pr create --base preview`). All new feature work lands on `preview` first.
- **Production Branch**: `main` is live production. Never target `main` directly with a feature PR. `main` only receives releases/promotions merged from `preview`.
- **Package Manager**: `pnpm` is used across this Turborepo workspace.

---

## 2. Monorepo Structure & Package Index

- **`apps/web`**: Next.js 16 App Router app (pages, API routes, Better Auth, Vercel cron jobs, MCP endpoint `/api/mcp`).
  - Detailed Docs: [apps/web/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/apps/web/CLAUDE.md)
- **`packages/db`**: Prisma schema, migrations, Neon Postgres client (`@repo/db`), and shared query layer (`@repo/db/queries`).
  - Detailed Docs: [packages/db/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/packages/db/CLAUDE.md)
- **`packages/ai`**: Server-side LLM calls via Vercel AI SDK (v7) & AI Gateway, metered `run-llm` wrappers, insights engine, chat tools.
  - Detailed Docs: [packages/ai/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/packages/ai/CLAUDE.md)
- **`packages/billing`**: Stripe integration, subscription tiers, credit hold reservations, entitlements (`@repo/billing`).
  - Detailed Docs: [packages/billing/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/packages/billing/CLAUDE.md)
- **`packages/ui`**: Shared UI primitives (shadcn + Base UI) and composed components (`@repo/ui`).
  - Detailed Docs: [packages/ui/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/packages/ui/CLAUDE.md)
- **`packages/mcp`**: Stateless MCP server built on Vercel's `mcp-handler`.
  - Detailed Docs: [packages/mcp/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/packages/mcp/CLAUDE.md)
- **`packages/config`**: Shared ESLint (`@repo/eslint-config`) and TypeScript (`@repo/typescript-config`) configurations.
  - Detailed Docs: [packages/config/CLAUDE.md](file:///Users/joel.sanden/Code/privat/camic-health/packages/config/CLAUDE.md)

---

## 3. Core Development Commands

```bash
# Web App
pnpm --filter web dev          # Dev server on port 3000
pnpm --filter web build        # Production build
pnpm --filter web check-types  # Typecheck web app

# Database
pnpm --filter @repo/db db:migrate  # Run prisma migrate dev locally
pnpm --filter @repo/db db:generate # Regenerate Prisma client
pnpm --filter @repo/db db:seed     # Seed dev data

# Other Packages
pnpm --filter @repo/ai check-types
pnpm --filter @repo/ui check-types
pnpm --filter @repo/mcp check-types
```

---

## 4. Architecture & Coding Conventions

### Data & DB Guidelines (`@repo/db`)
1. **User Identity & Ownership**:
   - User-owned tables **MUST** reference `profileId` (relation to `Profile`), **NEVER** `userId` directly (except on `User`/`Account`/`Session` auth tables).
   - `User` is a login credential; `Profile` is the durable owner of user data, preferences, and billing.
   - Query signatures accept `userId` and resolve internally via `resolveProfileId(userId)`.
2. **Data Access Layer**:
   - Put all shared database reads/writes in `@repo/db/queries` (`src/queries/`).
   - Web API routes, MCP tools, and AI chat tools must all delegate to `@repo/db/queries` to maintain identical behavior.
3. **Database Migrations for AI Agents**:
   - Prefer hand-writing `migration.sql` in `packages/db/prisma/migrations/YYYYMMDDHHMMSS_snake_case/migration.sql` to avoid interactive `prisma migrate dev` prompts.
   - **Never edit an existing applied migration file.** Fix schema changes forward with a new migration.

### AI & LLM Guidelines (`@repo/ai`)
1. **Model Calls**:
   - **EVERY model call MUST go through `packages/ai/src/run-llm.ts`** (`runGenerateText`, `runGenerateObject`, `runStreamText`). Never import `generateText` / `streamText` directly from `ai` in feature code.
   - Model selection is governed by feature tiers in `src/models.ts`.
   - Token rates live in `src/model-pricing.ts`. New models must have rates registered there.

### UI & Component Guidelines (`@repo/ui` & `apps/web`)
1. **Forms**:
   - Always build forms using shadcn `Form` + `react-hook-form` + `zod` (`useForm({ resolver: zodResolver(schema) })`).
   - Use non-transforming zod schemas (`z.string()`, not `.transform(...)`).
2. **Save-State UI Flow**:
   - Every write action must have a pending state: disable input fields and render a spinning icon (`Loader2` + `animate-spin`) **inside the action button**.
   - A spinning icon may **only** appear inside a button (or inside sonner loading toasts). Use `Shimmer` (`@repo/ui/components/shimmer`) for text-level loading states.
   - Use `sonner` (`toast.loading(...)` -> `toast.success(...)` / `toast.error(...)`) with a **stable flow `id`** as the single feedback channel.
3. **Base UI Primitives**:
   - Use Base UI primitive props (`render`), not Radix `asChild`.
   - Do **NOT** hand-edit components under `@repo/ui/src/shadcn/` (except `form.tsx`, which contains custom Base UI adaptations).

---

## 5. Security & Access Control

- **Admin Routes**: Gate with `lib/require-admin.ts` using `isAdminSession(session)` for pages/layouts or `requireAdmin()` for API routes.
- **Paid Features**: Gate LLM usage via `@repo/billing` entitlement checks and credit hold reservations in `@repo/ai`.

---

## 6. Motion Design & UI Polish

1. **NumberFlow for Metrics**:
   - Always use `@number-flow/react` (`<NumberFlow value={...} />`) when displaying standalone metrics, statistics, or scores that may update or stream in. Avoid rendering raw numbers in `<span>` or `<p>` tags for data displays (e.g. check-ins, balances, insights).
2. **Micro-Animations & Hover States**:
   - Add subtle hover states to interactive list items or cards to make them feel responsive.
   - Use Tailwind's `group`, `transition-colors duration-300`, `hover:border-border/50` (or `hover:border-primary/50`), and `hover:bg-background/50` for standard row interactions.
   - For entrance animations, favor `animate-in fade-in-0 slide-in-from-bottom-1 duration-300` (already applied on chat shells).

---

## 7. Multi-Agent & Worktree Conventions

1. **Worktree Isolation for Concurrent Agent Sessions**:
   - When running multiple AI agents concurrently (e.g. Claude Code CLI and Antigravity), **each agent session MUST run in its own dedicated git worktree**.
   - Create a worktree linked to a separate feature branch:
     `git worktree add ../camic-health-claude -b feature/claude-<task-name>`
     `git worktree add ../camic-health-antigravity -b feature/ag-<task-name>`
   - Clean up worktrees when tasks and PRs are completed: `git worktree remove ../camic-health-claude`.

2. **Branch & PR Discipline**:
   - Never edit files directly on `preview` or `main`.
   - Prefix agent feature branches clearly (`claude/<feature>` or `antigravity/<feature>`).
   - Always target `preview` for Pull Requests (`gh pr create --base preview`).

3. **Shared Package & Migration Protection**:
   - Do not edit shared packages (`@repo/db`, `@repo/ui`) concurrently across agents without rebasing.
   - Rebase feature branches on latest `preview` before creating PRs (`git rebase preview`).
   - If running dev servers concurrently in separate worktrees, specify distinct ports (e.g. `PORT=3001 pnpm --filter web dev`).
