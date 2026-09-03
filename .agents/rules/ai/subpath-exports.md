---
trigger: glob
glob: packages/ai/src/**
description: @repo/ai subpath exports — why ./insights/kinds, ./admin-image, ./admin-image-generate exist separately from the barrel. Also loaded via packages/ai/AGENTS.md's import for Claude Code.
---

# @repo/ai — subpath exports

- Subpath exports: `./insights`, `./insights/kinds`, `./chat`, `./reports`,
  `./admin-image`, `./admin-image-generate`. `./insights/kinds` exists
  because the barrel pulls in Prisma via `getInsight` — **client components
  must import shared constants from `@repo/ai/insights/kinds` (or use
  `import type` from the barrel), never value-import the barrels**, or the
  production build breaks bundling `pg` into the browser. `./admin-image`
  (`src/admin-image.ts`) is the same fix for the same reason: it has no
  Prisma dependency, unlike the barrel it would otherwise be re-exported
  through (via `run-llm.ts`). `generateHeroImage` itself needs Prisma (it
  writes an `LlmUsage` row) so it lives in the separate
  `src/admin-image-generate.ts` / `./admin-image-generate` instead —
  keeping it in `admin-image.ts` once broke the `/admin/images` client
  bundle, since `MODEL_CATALOG`/`estimateCostUsd` are imported client-side
  there and would have dragged Prisma along with them. The admin
  hero-images generator imports `MODEL_CATALOG`/`MODEL_LABELS` and
  `estimateCostUsd` client-side to render its cost estimate — always from
  `@repo/ai/admin-image`, never `@repo/ai`. **Every file under `src/` that
  imports `@repo/db` (directly or via `@repo/db/queries`) must start with
  `import "server-only";`** — this package depends on the `server-only` npm
  package for exactly that. It doesn't prevent a client-safe module from
  gaining a Prisma import by mistake, but it turns that mistake into an
  explicit `server-only` build error at the offending file instead of a
  multi-hop Turbopack chunking failure surfaced three imports away (the
  original form of the `admin-image.ts` break above).
  `/admin/images` also reads `costForGatewayModel`, the reverse lookup
  `estimateCostUsd` doesn't provide: `ArticleImage`/`TechniqueImage.model`
  stores the Gateway id (`generateHeroImage`'s return, e.g.
  `"google/imagen-4.0-ultra-generate-001"`), not the shorter
  `ArticleImageModelId` catalog key, so totaling *historical* spend from
  already-generated rows has to go id → cost rather than key → cost.

- `./jitai` is the decision layer's barrel and is server-only by construction —
  `decide.ts` and `veto.ts` both start with `import "server-only"`, since they
  reach `@repo/db` and the Gateway. **`./jitai/reward` is the narrow subpath for
  the reward function**, which is pure arithmetic with no Prisma and no model
  call, and is needed by `apps/web`'s reward-accrual cron and its unit tests.
  Same reasoning as `./insights/kinds` and `./admin-image`: importing the barrel
  for a pure function drags the whole server-only surface along with it, and
  under `apps/web`'s vitest (which does not set the `react-server` condition)
  that fails at the `server-only` marker rather than anywhere near the cause.
