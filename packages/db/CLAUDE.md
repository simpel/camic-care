# @repo/db

## Purpose

Prisma schema, migrations, and a shared `PrismaClient` singleton (`src/index.ts`) backed by Neon Postgres via `@prisma/adapter-pg` (standard Node driver, not the Neon serverless/edge adapter — this app runs on the standard Node.js runtime).

## Key commands

- `pnpm --filter @repo/db db:migrate` — create + apply a migration locally (`prisma migrate dev`)
- `pnpm --filter @repo/db db:deploy` — apply pending migrations (CI/production, `prisma migrate deploy`)
- `pnpm --filter @repo/db db:generate` — regenerate the Prisma client after schema changes
- `pnpm --filter @repo/db db:studio` — open Prisma Studio

## Conventions

- Connection strings live in `.env` (see `.env.example`): `DATABASE_URL` is the pooled connection used at runtime, `DIRECT_URL` is the direct/unpooled connection used by the Prisma CLI for migrations (configured in `prisma.config.ts`, not in `schema.prisma` — Prisma 7 moved datasource URLs out of the schema file).
- The generated client lives in `generated/prisma/` (gitignored) — always import from `@repo/db`, never reach into `generated/` directly from other packages.
- Better Auth's required models (`Session`, `Account`, `Verification`, plus fields merged onto `User`) were added via `npx @better-auth/cli generate --config apps/web/lib/auth.ts --output packages/db/prisma/schema.prisma`, run from `apps/web`. Re-run that if Better Auth plugins change.
- `apps/web/.env` duplicates `DATABASE_URL`/`DIRECT_URL` from here — Next.js doesn't read env files outside its own app directory, so both need updating together.
