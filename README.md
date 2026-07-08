# therapy

Turborepo monorepo.

## Structure

- `apps/web` — Next.js 16 App Router app: pages, API routes, Better Auth, MCP route
- `packages/ui` — shadcn/ui on Base UI primitives + Tailwind
- `packages/db` — Prisma schema + client (Neon Postgres)
- `packages/mcp` — stateless MCP server (Streamable HTTP), mounted into `apps/web`
- `packages/config` — shared ESLint/TypeScript configs

Each package has its own `CLAUDE.md` with commands and conventions.

## Commands

```sh
pnpm install
pnpm build
pnpm lint
pnpm run check-types
```

## Environment variables

See `.env.example` at the root, `apps/web/.env.example`, and `packages/db/.env.example`.
