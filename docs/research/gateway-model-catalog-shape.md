# What `gateway.getAvailableModels()` actually returns

Resolves [#158](https://github.com/simpel/camic-health/issues/158). No
`docs/research/` convention existed in this repo before this file (checked
`docs/plans/`, `docs/agents/`, `docs/decisions/` — none hold this kind of
API-shape note); placing it here per the ticket's fallback instruction.

## Scope

Exact TypeScript shape of `gateway.getAvailableModels()`'s return value in
`@ai-sdk/gateway@4.0.24` (paired with `ai@7.0.32`), the version this repo
pins against per the doc comment at the top of
`packages/ai/src/models.ts:7-9`. This checkout's `node_modules` isn't
installed (monorepo not bootstrapped in this worktree), so the primary
source used here is the published npm tarball for that exact version —
`https://registry.npmjs.org/@ai-sdk/gateway/-/gateway-4.0.24.tgz`,
`package/dist/index.d.ts` — which is the same file `node_modules` would
contain after `pnpm install`, not a docs paraphrase.

## Repo call sites (primary in-repo evidence)

- `packages/ai/src/admin-image.ts:20-28` — doc comment, verified live: only
  models the Gateway reports as `modelType: "image"` work with
  `generateImage`/`gateway.imageModel()`; multimodal LLMs the Gateway
  exposes as `modelType: "language"` (e.g. `google/gemini-3-pro-image`,
  "Nano Banana Pro") reject `generateImage` with
  `GatewayInvalidRequestError: ... is a language model, not an image
  model`. Confirms `modelType` is a real, present field on catalog entries
  and that the language/image split is meaningful at runtime, not just
  documentation.
- `packages/ai/src/admin-image.ts:42-45` — doc comment: "the Gateway's
  `getAvailableModels()` reports $0 input/output for every non-OpenAI
  image-only model", which is why `MODEL_CATALOG` in that file hand-enters
  flat `costPerImageUsd` instead of reading a live rate for Imagen/etc.
- `packages/ai/src/admin-image-generate.ts:2,37-43` — calls
  `gateway.imageModel(config.gatewayId)` (not `getAvailableModels()`
  directly) to run the actual `generateImage` call; confirms the catalog's
  `id`/gateway-id strings (e.g. `"google/imagen-4.0-ultra-generate-001"`)
  are literally the ids passed to `gateway.imageModel()`.
- `packages/ai/src/reconciliation.ts:105-111` — does **not** call
  `getAvailableModels()`; it calls `gateway.getSpendReport()`, a different
  method with a different response shape (`GatewaySpendReportRow` — actual
  observed spend/token/request-count per model over a date window, not the
  static catalog). Included in scope by the ticket as a second live call
  site, but it's evidence about `getSpendReport`, not
  `getAvailableModels`; noted here so the distinction is explicit and this
  file doesn't conflate the two.
- No call site in this repo actually invokes `getAvailableModels()` today —
  `admin-image.ts`'s doc comment says the claims were "verified live
  against the Gateway's own catalog", implying a one-off manual check, not
  a committed call. `costForGatewayModel()`
  (`packages/ai/src/admin-image.ts:98-100`) does the reverse id→cost
  lookup entirely from the repo's own hand-maintained `MODEL_CATALOG`, not
  from a live catalog fetch.

## The type, field by field

Source: `package/dist/index.d.ts` inside the `@ai-sdk/gateway@4.0.24` npm
tarball (`https://registry.npmjs.org/@ai-sdk/gateway/-/gateway-4.0.24.tgz`).

```ts
// index.d.ts:679, inside `interface GatewayProvider`
getAvailableModels(): Promise<GatewayFetchMetadataResponse>;

// index.d.ts:134-136
interface GatewayFetchMetadataResponse {
    models: GatewayLanguageModelEntry[];
}

// index.d.ts:84-85
declare const KNOWN_MODEL_TYPES: readonly ["embedding", "image", "language",
  "realtime", "reranking", "speech", "transcription", "video"];
type KnownModelType = (typeof KNOWN_MODEL_TYPES)[number];

// index.d.ts:86-131
interface GatewayLanguageModelEntry {
    /** The model id used by the remote provider in model settings and for
     * specifying the intended model for text generation. */
    id: string;
    /** The display name of the model for presentation in user-facing
     * contexts. */
    name: string;
    /** Optional description of the model. */
    description?: string | null;
    /** Optional pricing information for the model. */
    pricing?: {
        /** Cost per input token in USD. */
        input: string;
        /** Cost per output token in USD. */
        output: string;
        /** Cost per cached input token in USD. Only present for
         * providers/models that support prompt caching. */
        cachedInputTokens?: string;
        /** Cost per input token to create/write cache entries in USD. Only
         * present for providers/models that support prompt caching. */
        cacheCreationInputTokens?: string;
    } | null;
    /** Additional AI SDK language model specifications for the model. */
    specification: GatewayLanguageModelSpecification;
    /** Optional field to differentiate between model types. */
    modelType?: KnownModelType | null;
}

// index.d.ts:132
type GatewayLanguageModelSpecification =
  Pick<LanguageModelV4, 'specificationVersion' | 'provider' | 'modelId'>;
```

Despite the name, `GatewayLanguageModelEntry` is the entry type for
**every** row `models` can contain, image and video models included —
`modelType` is what tells them apart, not a separate interface per model
kind. (The SDK's own public re-export even aliases it:
`type GatewayLanguageModelEntry as GatewayModelEntry`, `index.d.ts:1066`.)

### Field-by-field answer to the ticket's question

| Asked for | Present? | Field | Notes |
|---|---|---|---|
| id | yes | `id: string` | Provider-qualified, e.g. `"openai/gpt-5"`, `"google/imagen-4.0-ultra-generate-001"`. Same string `gateway.languageModel()`/`gateway.imageModel()` take, and what `generateHeroImage` persists (`admin-image-generate.ts:64`). |
| display name | yes | `name: string` | Human-facing label. |
| provider | yes | `specification.provider` | Via `GatewayLanguageModelSpecification` (`Pick<LanguageModelV4, 'specificationVersion' \| 'provider' \| 'modelId'>`) — not a flat top-level `provider` field, it's nested one level under `specification`, alongside `specificationVersion` and a duplicate `modelId`. |
| `modelType` | yes | `modelType?: KnownModelType \| null` | One of `"embedding" \| "image" \| "language" \| "realtime" \| "reranking" \| "speech" \| "transcription" \| "video"`. Optional/nullable — a catalog entry is not guaranteed to carry it, matching `admin-image.ts`'s own `modelType?:` narrowing when it filters the catalog. |
| context window | **no** | — | No `contextWindow`, `maxTokens`, `contextLength`, or similar field anywhere on `GatewayLanguageModelEntry`. Confirmed by grepping the full `.d.ts` for `context`/`window`/`maxTokens` — the only hits are unrelated (JSDoc prose, a `maxTokensPerPage` on an unrelated search-tool config, and `GatewayProviderOptions`/routing types). If a caller needs context-window size per model, this API does not supply it. |
| pricing/rate fields | yes, partial | `pricing?: { input, output, cachedInputTokens?, cacheCreationInputTokens? } \| null` | All four values are **strings** (USD per token, not per-1M), not numbers — callers must parse. Whole `pricing` object is optional/nullable. Matches `admin-image.ts`'s observation that non-OpenAI image-only models report all-zero pricing here, which is why that file hand-maintains `costPerImageUsd` instead of trusting this field for image models. |
| capability flags | **no** | — | No boolean/array capability field (e.g. no `supportsTools`, `supportsVision`, `supportsCaching`) on the entry itself. The only "capability" concept in the package is `GatewayProviderOptions.has?: Array<'implicit-caching'>` (`index.d.ts:842-845`), which is a *request-time routing filter* passed when calling a model ("only route to models that support implicit caching") — not a field returned describing a specific catalog entry. |

### What's conspicuously absent

Nothing in `GatewayLanguageModelEntry` exposes: context window / max
input or output tokens, rate limits, or capability booleans (vision, tool
calling, structured output, caching support, etc). A caller that needs any
of those today has to hardcode them — which is exactly the pattern
`packages/ai/src/model-pricing.ts` (`MODEL_PRICES`, per
`packages/ai/CLAUDE.md`) and `packages/ai/src/admin-image.ts`
(`MODEL_CATALOG`, flat `costPerImageUsd`) already follow: this endpoint is
consulted for spot-checks, not depended on as a live source of model
metadata.

## Adjacent methods, for disambiguation

`GatewayProvider` (`index.d.ts:666-720+`) exposes several other metadata
methods worth not confusing with `getAvailableModels()`:

- `getCredits(): Promise<GatewayCreditsResponse>` — `{ balance: string,
  totalUsed: string }` (`index.d.ts:137-142`), account-level credit
  balance, unrelated to per-model catalog data.
- `getSpendReport(params): Promise<GatewaySpendReportResponse>` — the
  method `reconciliation.ts` actually calls. Row shape
  (`GatewaySpendReportRow`, `index.d.ts:164-195`) has `totalCost`,
  `marketCost?`, `inputTokens?`, `outputTokens?`, `cachedInputTokens?`,
  `cacheCreationInputTokens?`, `reasoningTokens?`, `requestCount?`, plus
  whichever grouping key was requested (`model?`, `provider?`, `day?`,
  etc). This is *observed usage*, not catalog metadata — no `modelType`,
  no `name`, no context window here either.
- `getGenerationInfo(params): Promise<GatewayGenerationInfo>` — per-request
  cost/latency/token detail for one generation id (`index.d.ts:207-232`
  approx.), not catalog data.

## Version / changelog notes

- `package/package.json` inside the tarball confirms `"version": "4.0.24"`,
  matching `packages/ai/src/models.ts:9`'s doc comment.
- `package/CHANGELOG.md:1-8` — 4.0.24's own patch notes: removed the
  `hipaaCompliant` provider option and "update gateway model settings
  files"; nothing about `getAvailableModels()`'s shape changing in this
  release.
- Earlier changelog entries show the shape has grown additively over time
  and is still evolving: `c9994f9` "Add cache pricing fields to model
  metadata" (added `cachedInputTokens`/`cacheCreationInputTokens` under
  `pricing`), `97fedf9` "include description and pricing info in model
  list" (added `description`/`pricing` at all), `6331826` "Hide Cohere
  embedding models with no pricing info", `ba2e254` "add 'reranking' to
  modelType validation schema and type so getAvailableModels() accepts
  reranking models from the gateway API" (grew `KnownModelType`). None of
  these add a context-window or capability-flag field — the absence above
  isn't a recent regression, this API has never carried either.

## Bottom line

`gateway.getAvailableModels()` → `{ models: GatewayLanguageModelEntry[] }`,
where each entry is `{ id, name, description?, pricing?: { input, output,
cachedInputTokens?, cacheCreationInputTokens? } (all USD-per-token
strings), specification: { specificationVersion, provider, modelId },
modelType?: one of 8 known strings | null }`. It has id, display name,
provider (nested under `specification`), and `modelType`. It does **not**
have context window or any capability flags, and its pricing is
unreliable for at least one whole class of models (non-OpenAI image-only
models report $0/$0, per `admin-image.ts`'s own verified note) — so
anything in this repo that needs context window, capabilities, or trusted
image pricing has to keep hardcoding it rather than reading it from this
endpoint.
