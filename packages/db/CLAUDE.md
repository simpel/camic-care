# @repo/db

## Purpose

Prisma schema, migrations, and a shared `PrismaClient` singleton (`src/index.ts`) backed by Neon Postgres via `@prisma/adapter-pg` (standard Node driver, not the Neon serverless/edge adapter — this app runs on the standard Node.js runtime).

## Key commands

- `pnpm --filter @repo/db db:migrate` — create + apply a migration locally (`prisma migrate dev`)
- `pnpm --filter @repo/db db:deploy` — apply pending migrations (CI/production, `prisma migrate deploy`)
- `pnpm --filter @repo/db db:generate` — regenerate the Prisma client after schema changes
- `pnpm --filter @repo/db db:studio` — open Prisma Studio
- `pnpm --filter @repo/db db:seed` — run `prisma/seed.ts` (dev users, schools/categories/techniques)

## Conventions

- Never hand-write or hand-edit files under `prisma/migrations/`. Always let `pnpm --filter @repo/db db:migrate` (`prisma migrate dev`) generate migrations from schema changes, and `db:deploy` (`prisma migrate deploy`) apply them. Hand-written SQL drifts from what Prisma's migration history and shadow database expect, and breaks `migrate dev`/`migrate status` for everyone else.
- `prisma migrate dev` refuses to run in this environment because it can't detect a TTY ("non-interactive environment... not supported"), even with `--create-only`. Do not fall back to hand-writing `migration.sql` — wrap the command in a fake TTY instead: `script -q /dev/null npx prisma migrate dev --name <name>` (run from `packages/db`). This lets Prisma generate and apply the migration normally. For migrations needing a manual data backfill (e.g. adding a required column to a populated table), use `script -q /dev/null npx prisma migrate dev --name <name> --create-only`, then hand-edit the generated `migration.sql` to add the backfill step before the `NOT NULL`/unique constraints — this is Prisma's own sanctioned workflow for unsafe migrations, not a hand-written migration from scratch.
- Connection strings live in `.env` (see `.env.example`): `DATABASE_URL` is the pooled connection used at runtime, `DIRECT_URL` is the direct/unpooled connection used by the Prisma CLI for migrations (configured in `prisma.config.ts`, not in `schema.prisma` — Prisma 7 moved datasource URLs out of the schema file). Vercel's native Neon integration sets its own env var names on deployments — `DATABASE_URL` matches, but it uses `DATABASE_URL_UNPOOLED` instead of `DIRECT_URL`; `prisma.config.ts` falls back to that so `migrate deploy` works there too. Both names are listed in the root `turbo.json`'s `globalEnv` so either one busts the build cache when it changes.
- The generated client lives in `generated/prisma/` (gitignored) — always import from `@repo/db`, never reach into `generated/` directly from other packages.
- Better Auth's required models (`Session`, `Account`, `Verification`, plus fields merged onto `User`) were added via `npx @better-auth/cli generate --config apps/web/lib/auth.ts --output packages/db/prisma/schema.prisma`, run from `apps/web`. Re-run that if Better Auth plugins change.
- `apps/web/.env` duplicates `DATABASE_URL`/`DIRECT_URL` from here — Next.js doesn't read env files outside its own app directory, so both need updating together.
- `src/queries/` (exported as `@repo/db/queries`) holds the shared, pure data-access functions with explicit `userId` params. The MCP tool modules (`@repo/mcp`) and the chat tools (`@repo/ai/chat`) both delegate here — put new user-data reads/writes in this layer so every surface stays behaviorally identical, and keep presentation (URLs, MCP response envelopes) out of it.
- User-owned data hangs off **`Profile`**, not `User` (see `docs/decisions/profile-vs-user.md`). A `User` is a login credential with a required `profileId`; a `Profile` is the durable owner of everything a person accumulates (data + billing + the `email`/`name`/`onboardedAt` in-app identity). New user-owned tables must reference `profileId` (relation to `Profile`), **not** `userId`. Because of this, `anonymous().onLinkAccount` in `apps/web/lib/auth.ts` no longer migrates data table-by-table — it just re-points the converting user at the guest's Profile — so adding a table needs no change there. The query layer keeps `userId`-shaped signatures and resolves to `profileId` internally via `resolveProfileId(userId)` (`src/queries/profile.ts`); follow that pattern for new reads/writes. Every new `User` gets a `Profile` minted by the `user.create.before` hook in `auth.ts`.
- The `build` script runs `prisma migrate deploy` after `prisma generate`. `web`'s turbo build task depends on `^build`, so this runs before every `next build` — including on Vercel, against whatever branch that deployment's `DATABASE_URL`/`DIRECT_URL` point to (Vercel's Neon integration assigns a fresh preview branch per deployment, cloned from `production`, which otherwise never gets this PR's pending migrations applied to it). Safe to run repeatedly: `migrate deploy` is a no-op when there's nothing pending.
