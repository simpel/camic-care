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
  `/admin/images` also reads `costForImageModel`, the reverse lookup
  `estimateCostUsd` doesn't provide: totaling *historical* spend from
  already-generated rows goes from the stored `ArticleImage`/
  `TechniqueImage.model` to a cost, and rows from a model since removed (the
  pre-Azure Imagen images) come back `undefined`.

- **`./azure-models`** is the list of Azure deployment names (`AZURE_MODELS`)
  — no imports, so `/admin/models`' client components can read it. It's the
  one place model ids live in code; simpel/infra `azure/variables.tf` is where
  the deployments themselves are defined.

- **`./embedding-models`** is the same fix once more: `EMBEDDING_MODELS`,
  `EMBEDDING_DIMENSIONS` and the cost estimate are read *client-side* by
  `/admin/operations`' embedding-model picker, and the module they would
  otherwise live in (`technique-embedding.ts`) is `server-only` and reaches
  Prisma. Anything needing a database or a provider call stays on that side; this
  file is the allowlist and the arithmetic, and it is also the dimension lock —
  `TechniqueCue.embedding` is `vector(1536)`, every entry produces exactly that,
  and a test asserts it.

- `./jitai` is the decision layer's barrel and is server-only by construction —
  `decide.ts` and `veto.ts` both start with `import "server-only"`, since they
  reach `@repo/db` and the model provider. Importing that barrel for a pure function
  drags the whole server-only surface along with it, and under `apps/web`'s
  vitest (which does not set the `react-server` condition) it fails at the
  `server-only` marker rather than anywhere near the cause — same class of
  problem as `./insights/kinds` and `./admin-image`, and the reason the pure
  half has a subpath of its own. **`./jitai/policy` is that pure half** — availability, state, features,
  sampling, the Bayesian fit, the off-policy estimator, the training-row
  assembler and the promotion rule — and exists because the policy simulator
  (`evals/src/policy/`) runs the entire decision loop with no database, no
  Azure key and no credits, which is the only reason it can run in CI. The
  `./jitai` barrel is now `export * from "./policy"` plus `decide.ts`/`veto.ts`,
  so nothing has two names and a server-side caller still has one import. The
  promotion rule lives there rather than beside its cron for the same reason:
  the simulator's job is to say whether its floors are set right, and it can
  only do that by running the rule that ships.
