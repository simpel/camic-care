---
trigger: glob
glob: packages/ai/**
description: "@repo/ai technique cue embeddings — one vector per cue rather than per technique, the seed-and-embed command, and why scripts/ needs tsx --conditions react-server. Paired with .agents/rules/db/technique-retrieval.md on the query side. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — technique retrieval

The write side of technique search: turning cues into vectors. The read side
— `searchTechniques`, `bestCueProximity`, and the cue seeders — is in
`.agents/rules/db/technique-retrieval.md`.

- **`src/technique-embedding.ts` embeds one vector per `TechniqueCue`, not per technique.** The old single vector over `name + description + triggerExamples` was a centroid, and a centroid of heterogeneous text sits near none of its parts — clinical copy averaged with colloquial utterances landed between two registers. `searchTechniques` (`@repo/db/queries`) scores a technique as `MAX()` over its cues. Consequence for authoring: more cues are now monotonically better, where under a centroid each new example diluted the others.
- A cue embeds **its own text verbatim** — no technique name, no kind label, no surrounding prose. Prefixing anything shared pulls one technique's cues toward each other, which is the averaging this design removes.
- `cueEmbeddingSourceHash` folds `TECHNIQUE_EMBEDDING_MODEL_ID` into the hash, so changing the model invalidates every stored hash on its own. Without that a model swap leaves every row's hash matching while its vector belongs to a different space — stale in the one way nothing detects.
- **`scripts/seed-content-and-embed.ts` is the command for a complete catalogue**, in any environment including production. Seeding and embedding sit on opposite sides of a one-way dependency (`@repo/db` can't import this package), and splitting them across two commands is what let every preview deployment serve a seeded catalogue with no vectors. It reports the invariant rather than the counts: non-zero exit if any cue lacks a vector or is unreviewed.
- **Scripts under `scripts/` that import anything from `src/` need `tsx --conditions react-server`.** Those modules start with `import "server-only"`, whose default export throws unless that condition is set; Next sets it, a bare `tsx` does not. The predecessor of `embed-cues.ts` was permanently broken for exactly this reason — its documented invocation threw on the first import, which is why nobody noticed preview deployments had no embeddings.
- `embedText`/`embedQuery`/`embedAndSaveCue` stay a **sanctioned exception** to the `run-llm.ts` rule (alongside `admin-image-generate.ts`): catalogue curation and bounded lookups, with no `Profile` to charge. `scripts/draft-cues.ts` is *not* an exception — it's open-ended generation, so it goes through `runGenerateObject` with the `technique_cue_draft` feature.
- `src/suggestion-policy-cache.ts` fronts the single `SuggestionPolicy` row the same way `feature-preset-cache.ts` fronts presets. `/admin/suggestions` calls `refreshSuggestionPolicyCache()` after its write, because the way that row gets tuned is by changing a number and watching the next few conversations.
