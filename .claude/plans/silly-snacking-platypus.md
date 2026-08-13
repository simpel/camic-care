# Topic-shift detection for the main thread

## Context

The main thread is one eternal `ChatThread` per profile (`Profile.mainThreadId`, created once, never recreated). `execute.ts` feeds the model the *entire* unbounded message history every turn, with no signal for where one topic ends and another begins. When a user gets a technique suggestion, starts a session, abandons it, and comes back to talk about something else, the model's next suggestion still leans on the original topic — nothing tells it the subject changed.

Four cases to handle:
1. User starts a chat from the homepage — should read as a fresh topic even though it's the same underlying thread.
2. User chats, ignores a suggestion, organically pivots subject, no session involved.
3. User returns after a gap (hours/a day) — may or may not be the same topic.
4. User gets a suggestion, ignores it, keeps talking about the same thing — must **not** be misread as a shift.

Investigated and rejected two options: reusing `ConversationSummary` (unique-per-thread, opportunistic, wrong cardinality for repeated in-thread boundaries) and a persisted `topicBoundaryAt` timestamp on `ChatThread` (can't say *which message* started the new topic). Landed on marking the boundary message itself.

Also rejected truncating what's fetched for the model — that fights the existing long-term-memory intent of full history and drags in the separate, out-of-scope unbounded-context problem. Scoping is a **prompt-level instruction**, not a data-fetch change — same shape the crisis directive already uses (`execute.ts`'s `CRISIS_SYSTEM_DIRECTIVE`, appended to `system`, never a slice of history).

Cost-consciousness matters here: every LLM call in this repo is metered/billed per credit (`packages/ai/CLAUDE.md`). The soft-signal classifier must not run on every turn — gate it behind cheap heuristics first, matching the insights engine's existing "skip below threshold" pattern.

**Confirmed while researching**: `apps/web/app/{page,you/page}.tsx` and `homepage-composer.tsx` currently have *uncommitted* in-progress changes that already introduce `?new=1` / `forceNewVisit` — a hard "this send always starts a new visit" signal from the homepage composer, currently used only to skip `getCurrentVisitMessages` scrollback. This plan reuses that exact signal for the hard topic-boundary case rather than inventing a parallel one — build on top of it, don't touch the visit-grouping logic itself.

**Accepted v1 gap**: case 2 (organic drift, no gap, no session) is not caught — no existing signal fires for it without either unconditional classification (rejected on cost) or a lexical/embedding drift heuristic (future work, not in scope).

## Approach

**Schema**: add `ChatMessage.topicShift Boolean @default(false)`, marking the message that opens a new topic. Query the current topic's window via `findFirst({ where: { threadId, topicShift: true }, orderBy: { createdAt: "desc" } })`, everything after that timestamp. Add a composite index `[threadId, topicShift, createdAt]` — the existing `[threadId, createdAt]` index isn't selective enough once a long-lived main thread accumulates thousands of rows with only a handful ever marked true.

**Signal → boundary mapping**:
- **Hard, no LLM**: `!thread` (profile's very first-ever message — trivially a boundary, no prior context exists), or the incoming message carries `metadata.isNewTopicEntry: true` (set client-side exactly when arriving via the homepage composer's `?new=1` flow).
- **Soft, LLM-gated**: run one `runGenerateObject` classification call, but only when a cheap heuristic fires first:
  - (a) gap since the thread's last message ≥ 8h (`TOPIC_SHIFT_GAP_MS`, arithmetic only — `thread.messages` is already loaded)
  - (b) the profile's most-recently-touched thread among {this main thread, its session children} is a session with `status: "in_progress"` — i.e. they just came back from an unfinished session
  
  When either fires, classify with the current-topic window + new message, asking a single `topicShift: boolean`. Fails closed (classifier error → assume no shift, log, never block the turn).
- **Case 4 needs no special-casing**: nothing about a suggestion being made or ignored touches `ChatMessage`/`ChatThread`, so neither gate condition can fire from it alone — verified by reading `execute.ts`/`tools.ts` end to end.

**Effect of a boundary, model side**: a new conditional block appended to the `system` array in `execute.ts` (same shape as the crisis directive), present only when this turn's message was just flagged as a shift and the thread isn't a session. Full history stays in the prompt; the model is told to treat everything before the marker as background only.

**Effect of a boundary, UI side**: the user asked for a persisted, visible indicator in the main thread history — not just a silent prompt-level change. There's already a directly-reusable pattern for this from the recent "visit dividers" work: `thread-history.tsx`'s `visitStartIdsIn()` + `VisitDivider` render a "New visit" separator between messages with a large time gap, computed client-side from `message.metadata.createdAt` and checked per-message-id in `chat-client.tsx`'s render loop. Add a second, analogous `topicShiftIdsIn()` + `TopicShiftDivider` ("New topic") pair, keyed off a real persisted fact (`metadata.topicShift`) instead of a computed gap. Where a message would get both, show only the topic divider (more specific/informative than "New visit").

Two ways a message's metadata carries `topicShift`:
- **Loaded from DB** (scrollback/reload): the three read paths that turn a `ChatMessage` row into a UIMessage-shaped object with `metadata: { createdAt, ... }` — `you/page.tsx`'s initial-messages mapping, and `useThreadHistory`'s older-page conversion in `thread-history.tsx` — need `topicShift` added alongside `createdAt`, sourced from the DB column. That means the two query functions backing them (`getCurrentVisitMessages` and `listThreadMessagesPage`, both in `packages/db/src/queries/sessions.ts`) need `topicShift: true` added to their `select`, and their return types updated.
- **Live turn** (no reload yet): the hard-signal case is already known client-side at send time — `sendMessage`'s `metadata.isNewTopicEntry: true` (see below) doubles as the client-rendered signal, no round trip needed. The soft-signal (LLM-classified) case is decided server-side, inside `executeChatTurn`, before the reply streams — the client has no way to know in advance. Relay it back: extend `ExecuteChatTurnResult`'s `success` variant with `topicShift: boolean`, have `route.ts` set a response header (`x-topic-shift`, same shape as the existing `x-thread-id` header), and have the client read it (`useChat`'s `onResponse`, or the transport's `fetch` override if that hook isn't available in the installed AI SDK version — confirm during implementation) to patch the just-sent user message's `metadata` via `setMessages` once the header arrives. `topicShiftIdsIn()` should treat either `metadata.topicShift` or `metadata.isNewTopicEntry` as true, so the optimistic hard-signal case doesn't need to wait on anything.

## Files to change

- **`packages/db/prisma/schema.prisma`** — `ChatMessage.topicShift Boolean @default(false)`, `@@index([threadId, topicShift, createdAt])`.
- **`packages/db/prisma/migrations/<timestamp>_chat_message_topic_shift/migration.sql`** — hand-written (per `packages/db/CLAUDE.md`, the sanctioned agent path — never `prisma migrate dev` here): `ALTER TABLE` + `CREATE INDEX` + one `INSERT INTO feature_model_assignment` row for the new `topic_shift` feature, pointed at the existing extraction preset (`model_preset_extraction_seed`, per `packages/db/prisma/seed/model-presets.ts`).
- **`packages/db/prisma/seed/model-presets.ts`** — add `topic_shift: EXTRACTION_PRESET_ID` to `SEED_ASSIGNMENTS`, so a fresh reseed matches what the migration inserts on a live DB.
- **`packages/ai/src/models.ts`** — add `"topic_shift"` to the `Feature` union and `ALL_FEATURES`; add `topic_shift: 32` to `MAX_OUTPUT_TOKENS`.
- **`packages/ai/src/chat/topic-shift.ts`** (new) — `classifyTopicShift()`, shaped like `session-invite.ts`/`session-title.ts`: zod schema `{ topicShift: z.boolean() }`, calls `runGenerateObject` (never the AI SDK directly — repo convention), reuses `buildTranscript` from `packages/ai/src/summaries` for PII-redacted transcript building. Exports `TOPIC_SHIFT_GAP_MS` (8h) colocated with the thing it gates.
- **`packages/ai/src/chat/system-prompt.ts`** — add `buildTopicShiftMarkerPrompt()`, following `buildIntakeSystemPrompt`'s shape.
- **`packages/ai/src/chat/index.ts`** — export the two new functions.
- **`packages/db/src/queries/sessions.ts`** — two new query helpers next to `getCurrentVisitMessages`/`findResumableSession`:
  - `getCurrentTopicBoundary(threadId)` → latest `topicShift: true` row's id/createdAt, or nulls.
  - `wasReturnFromIncompleteSession(profileId, mainThreadId)` → gate (b), `findFirst` across `{id: mainThreadId} OR {parentId: mainThreadId}` ordered by `updatedAt desc`, true if the winner is an in-progress session.
- **`packages/ai/src/chat/execute.ts`** — the core wiring:
  - Compute `thisTurnIsTopicShift` right after `previousMessages` is built (before entitlements check): hard signal check first, then gated soft-signal check (`await`ed inline, not deferred — this turn's own suggestion needs correct scoping).
  - Persist `topicShift: thisTurnIsTopicShift` on the user `ChatMessage.create` call inside the existing `onFinish` transaction.
  - Add the marker block to the `system` array when `thisTurnIsTopicShift` is true and `thread?.kind !== "session"`.
- **`apps/web/app/you/page.tsx`** — pass `isNewTopicEntry={Boolean(forceNewVisit)}` to `ChatClient` (the `forceNewVisit` variable already exists from the in-flight `?new=1` work); include `topicShift: m.topicShift` in the `metadata` of the `currentVisit.messages` → `initialMessages` mapping.
- **`apps/web/src/features/chat/chat-client.tsx`** — add `isNewTopicEntry?: boolean` prop; in the `autoSendPendingMessage` effect, include `isNewTopicEntry: true` in `sendMessage`'s `metadata` alongside the existing `hidden` handling; read the `x-topic-shift` response header (`onResponse` or transport-level, see above) and patch the sent message's metadata via `setMessages`; compute `topicShiftIds = topicShiftIdsIn([...older, ...messages])` alongside the existing `visitStartIds` and render `TopicShiftDivider` in place of `VisitDivider` when a message id is in both sets. No other `sendMessage` call site needs the new metadata (the direct-quick-action path never hits `/api/chat`; `autoSendInitialInput` is the invite-link path, orthogonal to `?new=1`).
- **`apps/web/src/features/chat/thread-history.tsx`** — add `topicShiftIdsIn()` (mirrors `visitStartIdsIn`, checks `metadata.topicShift || metadata.isNewTopicEntry` instead of a computed gap) and `TopicShiftDivider` (mirrors `VisitDivider`, label "New topic"); add `topicShift: boolean` to `HistoryPage`'s message type and thread it through `useThreadHistory`'s page-to-UIMessage conversion.
- **`apps/web/app/api/chat/route.ts`** — forward `turnResult.topicShift` as an `x-topic-shift` response header on `toUIMessageStreamResponse`, alongside the existing `x-thread-id`.
- **`packages/ai/src/chat/execute.ts`** (in addition to the wiring above) — return `topicShift: thisTurnIsTopicShift` on `ExecuteChatTurnResult`'s `success` variant.
- **`packages/db/src/queries/sessions.ts`** (in addition to the two new helpers above) — add `topicShift: true` to `getCurrentVisitMessages`'s and `listThreadMessagesPage`'s `select`, and `topicShift: boolean` to their row/return types (`CurrentVisitMessages`, `ThreadHistoryPage`).

No changes needed to `pending-message.ts` — the hard-signal flag rides the existing `message.metadata` channel straight through to `executeChatTurn`.

## Verification

Type-checking:
```
pnpm --filter @repo/db check-types
pnpm --filter @repo/ai check-types
pnpm --filter web check-types
```

Manual browser testing (per this repo's stated preference over automated UI testing), using `pnpm --filter @repo/db db:studio` to inspect `chat_message.topicShift` and `llm_usage` (feature `topic_shift`) rows after each:

1. **Homepage entry (hard signal)** — send a message from `/`. Confirm the created `ChatMessage.topicShift = true` and **no** `topic_shift` LlmUsage row (hard signal skips the classifier).
2. **Organic drift (accepted gap)** — chat about A, get a suggestion, immediately pivot to B with no gap, no session. Confirm nothing fires — this is the documented limitation, not a bug.
3. **Gap-based soft signal** — temporarily lower `TOPIC_SHIFT_GAP_MS` for a fast local test loop, wait past it, send a message on a different subject. Confirm one `topic_shift` LlmUsage row and `topicShift = true`. Repeat with a same-subject continuation after the same gap — call still fires (gate is time-based) but should return false.
4. **Session-return soft signal** — get a suggestion, start a session, leave it incomplete, navigate back to the main thread (not via `?new=1`) and send a message. Confirm `wasReturnFromIncompleteSession` fires with no gap needed.
5. **Ignored suggestion, same topic (must not misfire)** — get a suggestion, ignore it, keep talking about the same thing, no gap. Confirm no gate fires, no LlmUsage row.
6. **Marker changes behavior** — after any of 1/3/4 marks a boundary, confirm (temporary log of `system` in `execute.ts`, removed before commit) the marker text is present next turn, and that the model's next suggestion doesn't lean on the pre-boundary subject.
7. **Divider renders and persists** — after case 1 (homepage entry), confirm a "New topic" divider appears above the message immediately (no reload needed — the hard signal is client-known). After case 3 or 4 (soft signal), confirm the divider appears once the response lands (via the `x-topic-shift` header round trip). Reload the page and open `/history` — confirm the divider still renders in the same place from persisted `topicShift` data, and that it takes precedence over a `VisitDivider` on the same message where both would otherwise apply.
