# @repo/db

## Purpose

Prisma schema, migrations, and a shared `PrismaClient` singleton (`src/index.ts`) backed by Postgres (with pgvector) via `@prisma/adapter-pg`.

## Key commands

- `pnpm --filter @repo/db db:migrate` — create + apply a migration locally (`prisma migrate dev`)
- `pnpm --filter @repo/db db:deploy` — apply pending migrations (CI/production, `prisma migrate deploy`)
- `pnpm --filter @repo/db db:generate` — regenerate the Prisma client after schema changes
- `pnpm --filter @repo/db db:studio` — open Prisma Studio
- `pnpm --filter @repo/db db:seed` — run `prisma/seed/index.ts` (dev users, schools/categories/techniques, session threads, goals, mood check-ins, technique usage, conversation summaries, LLM usage, MCP tool events)
- `pnpm --filter @repo/db test` — vitest unit tests (currently `prisma/seed/dev-users.ts`'s billing enrollment, mocked Prisma). Regression tests for specific seed failures, not coverage for its own sake.

## Conventions

- `DATABASE_URL` in `.env` (copy `env.example`) is the only connection string: the app and the Prisma CLI (via `prisma.config.ts`) both use it. Locally it points at the Docker database (`pnpm db:up`, see the root `README.md`).
- The generated client lives in `generated/prisma/` (gitignored) — always import from `@repo/db`, never reach into `generated/` directly from other packages.
- Better Auth's required models (`Session`, `Account`, `Verification`, plus fields merged onto `User`) were added via `npx auth@1.6.35 generate --config apps/web/lib/auth.ts --output packages/db/prisma/schema.prisma`, run from `apps/web`. Re-run that if Better Auth plugins change.
- `apps/web/.env.local` duplicates `DATABASE_URL` from here — Next.js doesn't read env files outside its own app directory, so both need updating together.
- `src/queries/` (exported as `@repo/db/queries`) holds the shared, pure data-access functions with explicit `userId` params. The MCP tool modules (`@repo/mcp`) and the chat tools (`@repo/ai/chat`) both delegate here — put new user-data reads/writes in this layer so every surface stays behaviorally identical, and keep presentation (URLs, MCP response envelopes) out of it.
- User-owned data hangs off **`Profile`**, not `User` (see `docs/decisions/profile-vs-user.md`). A `User` is a login credential with a required `profileId`; a `Profile` is the durable owner of everything a person accumulates (data + billing + the `email`/`name`/`onboardedAt` in-app identity). New user-owned tables must reference `profileId` (relation to `Profile`), **not** `userId`. The query layer keeps `userId`-shaped signatures and resolves to `profileId` internally via `resolveProfileId(userId)` (`src/queries/profile.ts`); follow that pattern for new reads/writes. Every new `User` gets a `Profile` minted by the `user.create.before` hook in `auth.ts`. (Anonymous/guest sign-in was removed — every `User` is created via magic-link or a social login, never a guest conversion.)
- `build` only generates the client; no build touches a database. Migrations run when the production container starts (`docker-entrypoint.sh`), in CI's `database` job, and locally via `db:deploy`.

## Topic rules

Loaded automatically when you touch a matching file. Open one yourself if you are planning before editing.

- [`db/migrations.md`](../../.agents/rules/db/migrations.md): how to write and verify a migration
- [`db/seeding.md`](../../.agents/rules/db/seeding.md): what is safe against production, what a seeded user needs
- [`db/decision-layer.md`](../../.agents/rules/db/decision-layer.md): the decision layer's tables and invariants
- [`db/technique-retrieval.md`](../../.agents/rules/db/technique-retrieval.md): technique cues, embeddings, retrieval config
