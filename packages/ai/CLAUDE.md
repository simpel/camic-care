# @repo/ai

## Purpose

All server-side LLM usage for the paid tier, on the Vercel AI SDK (v7)
routed through the Vercel AI Gateway: the metered `run-llm` wrappers, the
insights engine, the chat tool set + persona, and progress-report
generation.

## Key commands

- `pnpm --filter @repo/ai check-types` — type-check the package.
- `scripts/smoke.ts` (tsx, manual only) — end-to-end sanity of one metered
  call; needs `AI_GATEWAY_API_KEY`, `DATABASE_URL`, and a paid test user.

## Conventions

- **Every model call in the repo goes through `src/run-llm.ts`**
  (`runGenerateText` / `runGenerateObject` / `runStreamText`). Never import
  `generateText`/`generateObject`/`streamText` from `ai` anywhere else.
  The wrappers do, in order: `assertLlmAllowed(userId)` (the enforcement
  short-circuit — free or out-of-tokens users never reach the provider),
  the model call with `MAX_OUTPUT_TOKENS[feature]`, an `LlmUsage` row, and
  a deferred `reportUsageToStripe`. Usage-recording failures never fail the
  user-facing call.
- Model selection lives in `src/models.ts` only, one model per `Feature`
  (`DEFAULT_MODELS`), not a shared tier — swap a single feature without
  touching the others. `getModel(feature)` checks an `AI_MODEL_<FEATURE>`
  env var first (e.g. `AI_MODEL_CHAT`) before falling back to the default,
  so a model can be changed per environment without a code deploy. Plain
  `"provider/model"` strings route through the AI Gateway automatically
  when `AI_GATEWAY_API_KEY` is set. Current defaults are chosen for lowest
  cost, not quality — see the comment in `src/models.ts` before changing
  them.
- Privacy rules for prompts: only redacted free text and coarse
  (day-granularity) dates go to the model — never user ids, names, or
  emails. Use `src/redact.ts` (`redactPii`, `buildCorpusEntry`) when
  building corpora. Never log prompt or response bodies anywhere;
  `LlmUsage` stores token counts only.
- Insights (`src/insights/`) are cached in the `Insight` table keyed by
  `(userId, kind, windowDays)` with a source-data fingerprint + 7-day TTL;
  `getInsight` serves stale (flagged) results instead of recomputing when
  the user can't spend tokens. LLM calls are skipped entirely below
  minimum-data thresholds — empty payloads are a first-class state the UI
  renders as "not enough data yet".
- Subpath exports: `./insights`, `./insights/kinds`, `./chat`, `./reports`.
  `./insights/kinds` exists because the barrel pulls in Prisma via
  `getInsight` — **client components must import shared constants from
  `@repo/ai/insights/kinds` (or use `import type` from the barrel), never
  value-import the barrels**, or the production build breaks bundling `pg`
  into the browser.
- Insight payloads, report content, and chat outputs are validated with the
  zod schemas in `src/insights/types.ts` / `src/reports/generate.ts`; keep
  schemas lenient (defaults, `.catch`) so malformed LLM output degrades
  instead of throwing.
- Anything user-visible must stay non-clinical: reflection language, no
  diagnosis, early-warning copy phrased as "consider reaching out for
  support".
- The in-app chat is **short replies + buttons**, and `src/chat/` is where
  that is enforced: `system-prompt.ts` caps a turn at a few sentences and
  bans multi-section plans, and `present_choices` / `request_mood_rating` in
  `tools.ts` exist only so the model can hand the UI something to render as
  buttons (they fetch nothing, and have no MCP counterpart — see
  `apps/web/app/you/chat-client.tsx` for how each is drawn). When adding
  chat behaviour, prefer a tool the UI can render over another paragraph of
  prompt telling the model to describe something. Reply-shape rules are
  app-specific and deliberately *not* mirrored into `@repo/mcp`'s
  instructions — an external MCP client has no buttons.
- `MAX_OUTPUT_TOKENS.chat` covers reasoning tokens as well as the answer on a
  reasoning model, which is why it's loose (and why chat sets
  `reasoningEffort`/`textVerbosity` low via `getProviderOptions`). A reply
  that stops mid-sentence means `finishReason: "length"`, not a bug in the
  stream — the chat route flags it on the message metadata and the client
  offers to continue.
