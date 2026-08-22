# Technique weighting, and how a technique reaches the main thread

How the catalogue is scored, and what has to happen before a technique card appears in a
main-thread conversation. Every box and every constant below names the real file, so it can be
opened rather than guessed at.

> **Related, and deliberately different.** The glob-scoped rule files
> [`.agents/rules/ai/suggestion-gate.md`](../../.agents/rules/ai/suggestion-gate.md),
> [`.agents/rules/ai/technique-retrieval.md`](../../.agents/rules/ai/technique-retrieval.md) and
> [`.agents/rules/db/technique-retrieval.md`](../../.agents/rules/db/technique-retrieval.md) are
> the terse, load-bearing rules an agent must not break while editing those packages. This file
> is the walkthrough: the same system explained end to end, with diagrams, for someone trying to
> understand *why* it behaves the way it does. If the two ever disagree, the rule files win —
> they sit next to the code they govern.

---

## 1. Executive summary

Two separate questions are being answered by two separate mechanisms, and they are easy to
confuse:

1. **Weighting** — *given some text, which techniques come back and in what order?*
   Answered by [`searchTechniques`](../../packages/db/src/queries/technique-search.ts). Pure
   data access, no model, no conversation.
2. **Surfacing** — *should the assistant reach for a technique on this turn at all?*
   Answered by the **suggestion gate**, a three-layer cascade in
   [`suggestion-signal.ts`](../../packages/ai/src/chat/suggestion-signal.ts) wired into
   [`execute.ts`](../../packages/ai/src/chat/execute.ts).

The thing that connects them: **both ask the same index the same question.** A technique is
findable because someone wrote **cues** for it — short lines in the register a person actually
types in ("I can't switch my brain off"). Each cue is embedded on its own. A technique's score
is the best score any one of its cues achieves, times that cue's author-set `weight`. The gate's
layer 1 asks that same cue index "how near is this turn to *anything* we can offer?" — so
writing one good cue improves both the ranking and the odds that an offer is ever considered.

Nothing about weighting decides whether a card appears, and nothing about the gate decides
ranking. The gate only ever produces a *directive in the system prompt*; the model then calls
`techniques_search`, and it is that tool call that draws the card.

### The whole thing as pseudocode

```mermaid
flowchart TD
    A["user sends a message on the main thread"] --> B{"already offered<br/>in this topic window?"}
    B -- yes --> Z["stop — log why, no offer"]
    B -- no --> C["LAYER 1 — embed this turn<br/>score = best cue in the catalogue<br/>(~$0.000001, no credits)"]
    C --> D{"LAYER 2 — arithmetic<br/>peak proximity >= minProximity<br/>AND enough qualifying turns?"}
    D -- no --> Z
    D -- yes --> E{"under maxOffersPerWindow?"}
    E -- no --> Z
    E -- yes --> F{"LAYER 3 — one LLM call<br/>would a technique actually<br/>help right now?"}
    F -- no --> Z
    F -- yes --> G["inject SUGGESTION SIGNAL directive<br/>into this turn's system prompt"]
    G --> H["model calls techniques_search(query, context, ...)"]
    H --> I["WEIGHTING — for each technique:<br/>score = MAX over its cues of<br/>(cosine similarity x cue.weight)<br/>then filter, then re-rank"]
    I --> J["card renders: ranked techniques<br/>+ always a general-session option"]
    J --> K["record TechniqueOffer + candidates<br/>(which cue won, what happened next)"]
```

Every arrow into `stop` writes a `SuggestionGateEvent` row anyway — knowing *which* stop was
taken is the whole point of the table.

---

## 2. Vocabulary

| Term | What it is | Where |
| --- | --- | --- |
| **Cue** | One thing a person might say or one state they might be in, that should surface a technique. **The unit that gets embedded.** | `TechniqueCue` |
| **Cue weight** | Author's precision dial, `0 < w <= 1`, multiplied into that cue's similarity before the max — clamped to this scale (was `0 < w <= 2`) so a cue's weighted score can never exceed 1 and drift off the same 0-1 scale `minProximity`/`minMatchSimilarity` are compared against (R3 in §9) | `TechniqueCue.weight` |
| **Proactive tier** | Whether a technique is safe to surface unprompted at all | `Technique.proactiveTier` |
| **Facets** | `intensityMin/Max`, `durationMinutesMin/Max`, `effort`, `modality`, `requires` | `Technique` |
| **Policy** | The suggestion thresholds — one row, id `"default"`. No admin form since Phase 5; two fields are auto-tuned nightly, the rest are code-owned (§6) | `SuggestionPolicy` |
| **Gate** | The three-layer cascade deciding whether the model is told to search | `suggestion-signal.ts` |
| **Offer** | One rendered card that actually reached a person, plus what they did | `TechniqueOffer` |

---

## 3. Weighting — how a score is produced

### 3.1 What is in the index

`Technique` rows are **not** embedded. `TechniqueCue` rows are, one vector each (~330 of them),
and a cue embeds **its own text verbatim** — no technique name, no kind label, no surrounding
prose (`cueEmbeddingText`,
[`technique-embedding.ts`](../../packages/ai/src/technique-embedding.ts)). Prefixing anything
shared would pull all of one technique's cues toward each other, which is exactly the averaging
this design removed.

This replaced a single per-technique vector over `name + description + triggerExamples`. That
was a centroid, and a centroid of heterogeneous text sits near none of its parts: averaging
"Rapidly lower extreme emotional arousal using body-based crisis survival skills" with
"I feel like I'm going to explode" lands between two registers and near neither.

A practical consequence worth internalising: **under max-over-cues, more cues are monotonically
better.** Under the old centroid, every added example diluted the others, so authoring was
self-limiting. Now an extra cue can only add a way to be found.

**Cue kinds** (`CueKind`) — the first four are hand-authored, the last three are projected
mechanically from prose already on the technique row:

| Kind | Example / source |
| --- | --- |
| `utterance` | "I know I'll regret this but I really want to say it." |
| `somatic` | "jaw clenched, hands balled up, heat rising in my face" |
| `behavior` | "been in bed since Thursday" |
| `situation` | "my sister said that thing again" |
| `indication` | projected from `Technique.indications` |
| `summary` | projected from `tagline` + `bestForSummary` |
| `differentiator` | projected from `Technique.differentiator` |

**Projection** happens in [`technique-cues.ts`](../../packages/db/prisma/seed/technique-cues.ts)
during seeding: the prose is split into sentence-aligned chunks of 40–260 characters, capped at
`MAX_PROJECTED_CUES_PER_FIELD = 3` per field, and each chunk becomes a cue at
`PROJECTED_CUE_WEIGHT = 0.8`. The sub-1 weight is the point: clinical and marketing copy is
written in a register nobody types in, so it should be *reachable* without outranking a cue that
actually sounds like a person.

The `differentiator` projection (the most recent change here) carries a **known, deliberate
hazard**: a differentiator names its competitors ("Choose this over STOPP, Diaphragmatic
Breathing or Grounding when…"), so those names now sit in this technique's vectors and can pull
it toward queries meant for them. `forbiddenHits` in the retrieval eval is the metric that would
rise if that outweighs the gain — compare a run before and after rather than tuning around it.

**Cue origin** (`CueOrigin`) decides ownership and eligibility:

- `seed_authored` / `projected` — owned by the seed files, rewritten on every seed run.
- `admin_authored` — written at `/admin/cues`, never touched by the seed.
- `llm_drafted` — **excluded from live search until `reviewedAt` is set**, so an unreviewed
  draft can never make matching worse than it already is. `SuggestionPolicy.useUnreviewedCues`
  is the escape hatch when review falls behind. Written by the weekly
  `/api/cron/cue-drafting`, which drafts for the techniques §5's miss clusters say people
  keep almost reaching — and writes them **unembedded**, so the `embedding IS NOT NULL`
  requirement holds them out too until `approveCues` embeds one on approval.

Cue ids are deterministic (`cueSeedId` = slug + kind + sha1 of the text), so reseeding keeps
rows — and therefore their embeddings — instead of dropping every vector. Cleanup of
no-longer-seeded rows is scoped to `SEED_OWNED_CUE_ORIGINS`, so a cue an admin added in response
to a real miss survives a reseed.

### 3.2 Embedding

- Model: `openai/text-embedding-3-small`, 1536 dims, via the AI Gateway.
- **Not routed through `run-llm.ts`** — a sanctioned exception alongside `generateHeroImage`.
  It is catalogue curation, not a user-facing paid feature, so there is no `Profile` to charge.
  An `LlmUsage` row is written for cost visibility, with **no `profileId`**, so it never debits
  anyone's credits. `src/cue-drafting.ts` is *not* an exception — it is open-ended generation,
  so it goes through `runGenerateObject` under the `technique_cue_draft` feature, metered
  against `EVAL_USER_ID`.
- Recompute is gated by `embeddingSourceHash` = sha256 of `modelId + text`. Folding the model
  id in means swapping the embedding model invalidates every stored hash on its own.
- `embedStaleCues()` is the single entry point behind all three automated paths: the preview
  build step, the nightly `/api/cron/cue-embeddings`, and the admin "re-embed" action.
  **A seeded catalogue is not a searchable one until this has run** — before it existed, every
  preview deployment came up with `embedding = NULL` and semantic search silently returned
  nothing there. For a complete catalogue in one command, `scripts/seed-content-and-embed.ts`
  runs `seedContent()` then `embedStaleCues` and **exits non-zero if any cue ends up without a
  vector or unreviewed**. `/admin/cues` surfaces `countStaleCues()` so the stale state is visible
  rather than silent.

### 3.3 The scoring query

`searchTechniques` runs one raw-SQL statement (Prisma has no native vector scalar; `<=>` is
pgvector's cosine-distance operator, and there is no ANN index — a few hundred vectors is a size
where an exact sequential scan is both exact and fast):

```text
per technique:  score = MAX over its eligible cues of  (1 - cosine_distance(cue, query)) * cue.weight
                cue_id = the argmax cue, carried out alongside the score
```

Then, in order:

| Stage | Kind | Rule |
| --- | --- | --- |
| Cue eligibility | hard | `embedding IS NOT NULL`, and unreviewed `llm_drafted` cues excluded unless `useUnreviewedCues` |
| Proactive tier | hard | a proactive search sees only up to `policy.proactiveTierFloor`; `includeAllTiers` overrides |
| `area` / `school` | hard | `ILIKE`, only when passed |
| `maxMinutes` | hard | compared against `durationMinutesMin` — the shortest honest run must fit |
| `minMatchSimilarity` | hard | below this, a row is noise, not a match |
| `maxResults` | hard | `LIMIT`, default 10 |
| `intensity` | **soft** | a post-query penalty, in TypeScript, never in SQL |

The intensity penalty is deliberately tiny:

```text
distance = how far the estimate falls outside [intensityMin, intensityMax]
penalty  = min(distance / 4, 1) * 0.08        // INTENSITY_PENALTY_SPAN, MAX_INTENSITY_PENALTY
```

It is applied **after** the `minMatchSimilarity` filter, on purpose. Folding it into the ranking
expression would let it push a technique across the threshold — turning a soft signal (the
model's read of a conversation, which can be wrong) into a filter. At most it reorders near-ties.

`area`/`school` are a clinician's taxonomy — `school` is provenance, not a match signal — which
is why the facets above carry the load instead. They matter *more* the lower the gate goes,
because they are what a weak, thin-signal query can still be filtered on.

Each result also carries `alternatives` from `TechniqueRelation` (only `alternative_to`,
`de_escalates_to`, `escalates_to` — `follows`/`prerequisite_of` describe sequencing and would
mislead on a card offering a choice now), plus `differentiator` and `bestForSummary`. The tool
description tells the model to read those and say which one fits, rather than trusting rank 1.

### 3.4 Proactive tiers

`ProactiveTier` is ordered least-to-most restricted: `freely` → `with_context` →
`on_request_only`. `allowedTiers()` returns a **prefix** of that list.

This is the single mechanism that makes a low gate threshold safe. Firing on thin signal means a
vague query, and a vague query is exactly when trauma-processing work (written exposure, the CPT
worksheet, ERP) must not surface. Those live above the floor, so they are reachable by browsing
the library or by naming them, and never arrive as an unprompted card three turns into a first
conversation.

`proactive` is **derived from the turn, not accepted as a tool argument** (`execute.ts` passes
`proactive: thisTurnShouldSuggest` into `buildChatTools`). That is what makes it unforgeable by
the model. `includeAllTiers` *is* a tool argument — the model may set it when someone explicitly
names that kind of work — and it is recorded on the offer's `filters` so over-use is auditable
rather than invisible.

---

## 4. Surfacing — the suggestion gate

### 4.1 Why it exists in this shape

A single-turn prompt bullet is what failed in production: the model can simply not reach for
`techniques_search` on a given turn, with nothing else checking whether it should have. So the
decision is made as **consensus across the current topic window**, outside the model, and then
handed to the model as a directive.

Layer 1 used to be `AFFECT_SIGNAL_PATTERNS` — five affect categories of hand-written regexes.
A real thread spent ten user turns on frustration at a colleague and on being unable to stop
replaying it, and matched **zero** patterns: there was no anger category, nothing for rumination,
and "tired" was not a word (only "exhausted"). The gate never cleared, the classifier never ran,
and across 41 evaluated turns not one proactive offer was made. No threshold could have fixed
that — 0.3 of zero is zero. The eval suite missed it because its positive cases were written in
the word list's own vocabulary, validating the dictionary against itself.

Layer 1 now asks the cue index instead. Three properties follow: no vocabulary to maintain, one
feedback loop instead of two (a cue written at `/admin/cues` improves the gate *and* the
ranking), and testability without credits — a continuous score can be swept in the retrieval
eval, where a boolean regex could only be exercised through the metered chat suite.

### 4.2 The cascade, in order

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant EX as executeChatTurn<br/>chat/execute.ts
    participant SS as suggestion-signal.ts
    participant DB as Postgres<br/>pgvector
    participant GW as AI Gateway
    participant M as chat model

    U->>EX: main-thread user turn
    EX->>DB: getCurrentTopicBoundary → the window
    EX->>EX: getSuggestionPolicyCached (60s TTL, blocking cold read)
    EX->>EX: suggestionAlreadyOfferedInWindow(window)?
    Note over EX: a resolved tool-techniques_search part<br/>in the window ⇒ hysteresis, stop here
    EX->>SS: probeTurnProximity(text) — started early, awaited late
    SS->>GW: embedQuery (~50 tokens, no credits)
    SS->>DB: bestCueProximity — MAX(sim x weight) over eligible cues
    EX->>DB: windowTurnProximities(thread, boundary) — prior turns' scores
    EX->>SS: computeWindowSignalScore → peak, qualifyingTurns, persistence
    EX->>EX: clearsSuggestionGate(score, policy)?
    EX->>DB: offersInTopicWindow < maxOffersPerWindow?
    EX->>SS: classifySuggestionRelevance(last 8 window messages)
    SS->>GW: one generateObject call ({shouldSuggest}), 4s ceiling
    EX->>M: system prompt + SUGGESTION SIGNAL directive
    M->>EX: techniques_search(query, context, sessionTitle, ...)
    EX->>DB: searchTechniques + recordTechniqueOffer
    EX-->>U: reply text + technique card
    Note over EX,DB: after the response — SuggestionGateEvent row<br/>with the gate's own inputs and the outcome
```

**Layer 0 — suppression before anything is spent.**
`suggestionAlreadyOfferedInWindow` scans the window's stored assistant parts for a
`tool-techniques_search` part in state `output-available`. One offer per topic window, not one
per turn. An empty-handed search counts, deliberately: the card always carries a general-session
option, so *any* completed search put a real, tappable offer on screen, and asking again a turn
later would be pushing a second offer at someone who has not answered the first. This is derived
from data already loaded, not tracked as new state.

**Layer 1 — `probeTurnProximity`.** One embedding of this turn's text, then `bestCueProximity`,
which is the *same* `MAX(similarity * weight)` expression the search uses, over the *same*
eligibility gate and the *same* tier floor. The sharing is load-bearing: a proactive gate that
cleared on an `on_request_only` cue would spend a classifier call and then run a search that
filters that very technique out. Cost is about a millionth of a dollar per turn, charged to
nobody's credits. 3-second ceiling.

**Null is "no measurement", not "scored zero".** An empty text, an unembedded catalogue, a
timeout, or a Gateway error all return `null`, and callers must not substitute a zero — that
would read as every turn being maximally irrelevant, which is the same silent-nothing failure
the rewrite exists to end. No proximity ⇒ no evidence ⇒ the gate closes for that turn.

**Layer 2 — `computeWindowSignalScore` + `clearsSuggestionGate`.** Pure, synchronous arithmetic
(unit-testable with no database and no Gateway key) over this turn's proximity plus the prior
turns' proximities, which are **read back off `SuggestionGateEvent` rather than re-embedded** —
re-embedding a ten-turn window is affordable but is ten round-trips on the critical path to
recompute numbers already written down. Turns with no stored measurement are simply absent, and
are excluded from the denominator rather than counted as failures, so one failed probe or one
failed log write cannot depress the ratio.

The bar is two fields:

```text
peakProximity   >= policy.minProximity        (default 0.28)
qualifyingTurns >= policy.minQualifyingTurns  (default 1)
```

`persistence` is computed and recorded for analysis but the gate does not read it. At
`minQualifyingTurns = 1` the second condition is implied by the first, so the gate reads simply
as "something in this topic window came close"; raising it is what demands the signal recur.

**Ceiling check — `offersInTopicWindow`** against `maxOffersPerWindow`, checked *before* the paid
classifier: if no offer can be made, spending a model call to decide whether one would have been
warranted is pure waste. Fails open — a countable ceiling failing to be counted shouldn't cost
someone a genuinely useful offer.

**Layer 3 — `classifySuggestionRelevance`.** The one paid call, a `generateObject` returning
`{shouldSuggest: boolean}` over the **last 8 messages** of the window (the deterministic layers
above read the whole window; this one only judges whether an offer fits what is being said now,
so its cost stops scaling with topic length). 4-second ceiling, fails open at the call site.

Its prompt is **deliberately not conservative**, and used to be. The previous version opened with
"Be conservative" and told the model to answer false when the person was "already being met by
ordinary conversation" — a clause that is always true here, since the thing making the judgment
*is* an ordinary conversation. Of 23 classifier calls in production, 22 declined. The current
prompt states the cost asymmetry outright: the card appears under a reply the person was getting
anyway and interrupts nothing, so a wrong card costs a glance while silence through the moment a
technique would have landed is the failure the product exists to prevent. It is still a real
filter — logistics, factual and product questions, billing admin, small talk, and "I'd rather
just talk" are enumerated as false, with negative cases in the eval suite. The bar moved from
"not conclusively distressed enough" to "nothing to work on".

### 4.3 Where the gate's verdict actually goes

It does **not** call the search. It appends `buildSuggestionSignalDirective()` to the system
prompt for this turn only, and only on a main thread (`thread?.kind !== "session"` — a session
thread is already scoped to one technique and has no `techniques_search` tool at all). The
directive tells the model to search, to pass `context`, to say in a sentence what fits and why,
to never write as though a session is open (it cannot start one — only a tap can), and to end
the turn having either searched or asked one concrete question.

The card itself is drawn by the tool result: ranked techniques plus **always** a general-session
tile. When nothing matched, that tile becomes the primary action and reads "Nothing in the
catalogue matches this". An empty search is an answer, not a dead end.

### 4.4 Scheduling — why this doesn't slow the reply down

- The probe is *started* in the free pre-flight block and *awaited* far below, so the embedding
  overlaps the entitlement check and the user-turn write instead of adding a round-trip.
- Both classifiers sit **after** the entitlement check and after the user's message is persisted:
  a user who can't be served this turn no longer pays for them, and a duplicate submit has
  already returned.
- Only the suggestion classifier blocks the stream (its verdict has to be in the system prompt).
  The topic-shift classifier runs alongside the stream and is read at the finish event.

### 4.5 Fail-open vs fail-closed

| Failure | Direction | Why |
| --- | --- | --- |
| Policy row unresolvable | **closed** — no gate this turn | guessing a threshold either offers on no evidence or silently disables the feature |
| Proximity probe error/timeout | **closed** for that turn | no proximity ⇒ no evidence; paying the classifier through a Gateway outage is worse than a missed offer |
| `windowTurnProximities` read fails | partial — this turn's own proximity still counts | the current turn is the load-bearing half; only the accumulation branch is lost |
| `offersInTopicWindow` count fails | **open** | an uncounted ceiling shouldn't cost a useful offer |
| Classifier error/timeout | **open** at the call site (turn is simply not flagged) | a classifier must never block a reply |
| `recordTechniqueOffer` fails | best-effort, `offerId: null` | a logging failure must never cost the person their reply |
| `SuggestionGateEvent` write fails | best-effort, inside `defer` | leaves a hole the window arithmetic already tolerates |

---

## 5. What gets recorded, and the feedback loop it buys

Two tables answering two deliberately separate questions — conflating them is how the old setup
went blind (`TechniqueSearchEvent` stored `hadResults` + `topScore`, had one writer and zero
readers, so the miss *rate* was visible and its cause never was):

**Is the threshold right? → `SuggestionGateEvent`**, written for **every** main-thread user turn
that got as far as having a policy, not just the ones that fired — the turns that didn't fire are
exactly the comparison. Carries `peakProximity`, `turnProximity`, `qualifyingTurns`,
`windowTurns`, `persistence`, `policyVersion`, `classifierRan`, `classifierVerdict`,
`suppressedReason`, `complied`, `searchedButNoMatch`. `SuggestionPolicy.version` is bumped on
every admin save, so a before/after comparison is a filter on a version rather than a guess at
which day the change landed. Surfaced at `/admin/suggestions`.

`suppressedReason` values actually written today: `already_offered_in_window` (both the window
hysteresis and the `maxOffersPerWindow` ceiling), `below_proximity_bar`, `classifier_declined`.

**Is the catalogue right? → `TechniqueOffer` + `TechniqueOfferCandidate`**, written from the
tool's own `execute` rather than from `onFinish`, so the row exists even if the turn later fails
(it stays `pending` until the retention sweep marks it `ignored`; losing the odd offer would bias
every conversion rate computed over the table). Each candidate carries its `rank`, `score`, and
**`matchedCueId` — which cue won the max**. That field is what makes the catalogue improvable on
evidence: a cue with many matches and no starts attracts the wrong traffic and can be deleted on
the numbers rather than on taste. Surfaced at `/admin/cues` via `getCuePerformance`, which joins
the window *inside* the join so untested cues still appear with zeroes.

The offer stores the **query embedding, never the query text** — enough to cluster near-misses
("these four keep coming up together at 0.31 and always get dismissed") without a record of what
anyone typed. It is nulled after `OFFER_EMBEDDING_RETENTION_DAYS = 30` by
`/api/cron/offer-retention`; the analytics rows outlive the vector. The reasoning for taking a
*wider* privacy posture than the table this replaced is written up in
[`docs/decisions/technique-offer-privacy.md`](../decisions/technique-offer-privacy.md).

Outcomes: `POST /api/chat/sessions` calls `resolveTechniqueOffer` when someone taps
(`started` / `started_generic`, and flags `wasChosen` on the candidate); `POST
/api/chat/offers/dismiss` calls it with `dismissed` when someone taps the card's "Not for me"
control (`TechniqueCard`'s `onDismissOffer`, wired in `chat-client.tsx` — R6 in §9, fixed in
Phase 5); `sweepStaleOffers` moves anything untouched for 7 days from `pending` to `ignored`,
because otherwise `pending` becomes the largest bucket and every conversion rate reads
flatteringly wrong. `dismissed` and `ignored` together are also what
`recentlyDeclinedTechniqueIds` filters on for the re-offer cooldown (§6) — before the dismiss
control existed, that filter only ever saw half its intended signal.

---

## 6. Every knob, and where it lives

**`SuggestionPolicy`, one row id `"default"` — no admin form.** Through Phase 4 this was eight
fields an admin edited at `/admin/suggestions`, save-on-blur. Phase 5 removed that form entirely:
these are advanced settings on a weighted-cosine scale nobody has intuition for, and once a
nightly job could measure the tradeoff and move the bar itself, a form sitting next to a tuner
that can silently overwrite it was worse than no form at all — either the admin's edit is gone by
morning, or it fights the tuner indefinitely. `/admin/suggestions` now shows every field as
read-only status (current value, who set it last, when) plus the calibration history below;
`/admin/operations` has the one action left that writes the row (see "Revert last calibration"
further down this section). Recovery from a bad value is now a deploy, or, for the two tuned
fields, that revert — a tradeoff made on purpose, not an oversight. The policy cache is unchanged:
60s TTL, force-refreshed by whichever writer just changed the row.

| Field | Default | What it does | How it changes now |
| --- | --- | --- | --- |
| `minProximity` | `0.28` | bar for *considering* an offer. Deliberately a shade **under** `minMatchSimilarity` — considering must not be a higher bar than showing | **auto-tuned nightly**, within guardrails |
| `minMatchSimilarity` | `0.3` | bar for a candidate to be *shown*. Keeps "nothing matches" a real outcome — a vector KNN always returns neighbours | **auto-tuned nightly**, within guardrails |
| `minQualifyingTurns` | `1` | how many window turns must reach the proximity bar | migration only |
| `maxResults` | `10` | `LIMIT` on the search | migration only |
| `maxOffersPerWindow` | `1` | ceiling per topic window | migration only |
| `reofferCooldownDays` | `7` | days before re-offering the same technique — wired since Phase 2 (R1 in §9, now fixed); no longer inert | migration only |
| `proactiveTierFloor` | `freely` | most permissive tier a proactive search may return — **safety, not tuning**; the calibration job never touches it | code-owned, migration only |
| `useUnreviewedCues` | `false` | admits unreviewed `llm_drafted` cues into live search — **safety, not tuning**; the calibration job never touches it | code-owned, migration only |

`SuggestionPolicy.updatedBy` records who last wrote the row: a `User.id` for a manual revert from
`/admin/operations`, or the sentinel `"cron:retrieval-calibration"` for an auto-applied change —
see `SuggestionPolicyAdjustment` just below for the evidence behind either one.

**Per-cue, admin-editable** — `TechniqueCue.weight` at `/admin/cues` or the technique edit form,
bounded `0 < w <= 1` (tightened from `(0, 2]` — R3 in §9). Applied at query time, so changing it
needs **no re-embed**. This is still the one knob a person edits by hand: it's catalogue
judgement ("this phrasing is a better or worse signal than that one"), not a threshold with an
eval to tune it against.

**Code constants** (change = deploy):

| Constant | Value | File |
| --- | --- | --- |
| `INTENSITY_PENALTY_SPAN` / `MAX_INTENSITY_PENALTY` | `4` / `0.08` | `technique-search.ts` |
| `PROXIMITY_TIMEOUT_MS` | `3000` | `suggestion-signal.ts` |
| `SUGGESTION_TIMEOUT_MS` | `4000` | `suggestion-signal.ts` |
| `SUGGESTION_CONTEXT_MESSAGES` | `8` | `suggestion-signal.ts` |
| `PROJECTED_CUE_WEIGHT` | `0.8` | `seed/technique-cues.ts` |
| `MAX_PROJECTED_CUES_PER_FIELD` | `3` | `seed/technique-cues.ts` |
| projected chunk size | 40–260 chars | `seed/technique-cues.ts` |
| `TECHNIQUE_EMBEDDING_MODEL_ID` | `openai/text-embedding-3-small` | `technique-embedding.ts` |
| `OFFER_EMBEDDING_RETENTION_DAYS` / pending sweep | `30` / `7` days | `technique-offers.ts` |
| `MAX_STEP_PER_RUN` / `MIN_GRADED_CASES` | `0.03` / `40` | `retrieval-calibration/decide.ts` |
| `FIELD_BOUNDS` (auto-apply band) | `minProximity` `[0.20, 0.45]`, `minMatchSimilarity` `[0.25, 0.55]` | `retrieval-calibration/decide.ts` |

### Calibrating rather than guessing

`pnpm --filter evals eval:retrieval -- --calibrate` runs the retrieval suite (no credits, no
user, no model beyond one embedding per case — cheap enough for every push, but it needs a
database whose cues are embedded) and sweeps both bars:

- `THRESHOLD_CANDIDATES` `0.2 … 0.7` for `minMatchSimilarity`
- `GATE_BAR_CANDIDATES` `0.15 … 0.5` for `minProximity`

Metrics: recall@1, recall@5 (`RECALL_K = 5` — the card shows a handful, so rank 8 was never in
front of anyone), MRR, `tierViolations`, `durationViolations`, `forbiddenHits`, `gateViolations`,
`emptyResults`. Cases come in three families: `registers.ts` (does retrieval work on the shapes
real messages arrive in), `boundaries.ts` (does it pick the right member of a colliding cluster —
`forbidden` expresses a distinction recall@k structurally cannot), and `gate.ts` (does the gate
stay shut where an offer would be wrong — without it, every case argued the threshold downward
and nothing priced going too far).

`recommendThreshold` scores each candidate as `kept + correctlyEmpty - 2 * wronglyEmpty` and
breaks ties toward the stricter setting. **Recalibrate against this, not by eye** — max-over-cues
shifted the score distribution upward relative to the single-centroid similarity the shipped
`0.3` was originally chosen for.

**Nightly, and unattended, since Phase 3.** `/api/cron/retrieval-calibration` (04:30 UTC daily,
after `cue-embeddings` at 03:15 so it measures a fully embedded catalogue) runs this same eval via
`runAndPersistRetrievalEval` — the exact function `/admin/evals`' manual run button calls, so the
button and the unattended job can never measure different things — and applies
`minProximity`/`minMatchSimilarity` automatically, inside guardrails that are pure and
unit-tested in `apps/web/src/features/api/cron/retrieval-calibration/decide.ts`: a per-field band
(`FIELD_BOUNDS`, above), a step limit per run (`MAX_STEP_PER_RUN`), a minimum-graded-cases floor
(`MIN_GRADED_CASES`), an outright decline on any tier violation or a rise in `forbiddenHits`, and
the `minProximity < minMatchSimilarity` invariant checked *after* stepping. Both bars are always
written in **one** `updateSuggestionPolicy` call — that function bumps `version`, and two saves in
one run would trip `/admin/suggestions`' "policy changed mid-period" alert for what is really one
logical change.

Every decision writes a `SuggestionPolicyAdjustment` row **whether or not it applied** — this is
the audit table `ModelRateAdjustment` should have been: an existing table in this repo that
nothing in `apps/web` ever reads, kept unfixed as the cautionary example rather than the pattern.
`recommendedValue` (what the sweep actually said, before any guardrail touched it) against
`toValue` (what got written, or would have been) is how a human sees the guardrails working —
`/admin/suggestions`' calibration history panel reads this table directly, newest first, and
"Revert last calibration" on `/admin/operations` undoes the most recent **applied** row(s) for
one run, writing every field back to its `fromValue` in the same one-call, cache-refreshing
shape. See [`.agents/rules/web/crons-retrieval.md`](../../.agents/rules/web/crons-retrieval.md)
for the full contract.

---

## 7. File map

| Concern | File |
| --- | --- |
| Scoring query, tier logic, intensity penalty, gate probe | `packages/db/src/queries/technique-search.ts` |
| Offers, policy read/write, calibration history, window proximities, retention | `packages/db/src/queries/technique-offers.ts` |
| Admin aggregations (gate metrics, cue performance, near-misses) | `packages/db/src/queries/admin-retrieval-metrics.ts` |
| Schema: `Technique`, `TechniqueCue`, `TechniqueRelation`, `TechniqueOffer`, `SuggestionPolicy`, `SuggestionPolicyAdjustment`, `SuggestionGateEvent` | `packages/db/prisma/schema.prisma` |
| Cue seeding + prose projection | `packages/db/prisma/seed/technique-cues.ts` |
| Embedding, staleness, bulk re-embed | `packages/ai/src/technique-embedding.ts` |
| Seed + embed in one command (non-zero exit on an incomplete catalogue) | `packages/ai/scripts/seed-content-and-embed.ts` |
| The three-layer gate | `packages/ai/src/chat/suggestion-signal.ts` |
| Turn orchestration, where the gate is wired | `packages/ai/src/chat/execute.ts` |
| `techniques_search` tool + offer write | `packages/ai/src/chat/tools.ts` |
| The directive text | `packages/ai/src/chat/system-prompt.ts` |
| Policy cache | `packages/ai/src/suggestion-policy-cache.ts` |
| Cue drafting — one function, two callers (CLI prints, cron queues) | `packages/ai/src/cue-drafting.ts`, `packages/ai/scripts/draft-cues.ts` |
| Weekly cue-drafting cron + its caps and dedup | `apps/web/app/api/cron/cue-drafting/`, `apps/web/src/features/api/cron/cue-drafting/plan.ts` |
| Nightly threshold-calibration cron + its guardrails | `apps/web/app/api/cron/retrieval-calibration/`, `apps/web/src/features/api/cron/retrieval-calibration/decide.ts` |
| Policy revert (`/admin/operations`' "Revert last calibration") | `apps/web/app/api/admin/suggestions/revert-calibration/route.ts` |
| The card, and its dismiss control | `packages/ui/src/chat-cards/technique-card.tsx`, resolved by `apps/web/app/api/chat/offers/dismiss/route.ts` |
| Admin surfaces | `apps/web/app/admin/cues/`, `apps/web/app/admin/suggestions/` (status + calibration history, no editing), `apps/web/app/admin/operations/` (the revert action) |
| Retrieval eval + calibration | `evals/src/retrieval/` |
| Other `searchTechniques` callers | `packages/mcp/src/techniques-search.ts`, `apps/web/src/features/articles/article-cta.tsx`, `apps/web/src/features/api/cron/session-invites/resolve-technique.ts` |

---

## 8. What this subsystem gets right

Stated first, because the review below is deliberately adversarial and the design is mostly
sound. Four decisions are worth keeping and copying elsewhere:

- **The turn's facts are derived, not asserted by the model.** `proactive` is computed in
  `execute.ts` and passed into the tool factory, so the safety property that restricts
  trauma-processing work cannot be argued away by a confused model.
- **The gate and the search share `cueGate` and `allowedTiers`.** One index, one eligibility
  rule, so the gate cannot clear on evidence the search would then discard.
- **Every suppression path still writes a row.** The turns that *didn't* fire are the comparison
  a threshold change needs, and most systems throw them away.
- **The deterministic layer is pure and synchronous.** All the I/O lives one level up, which is
  why layer 2 has twenty unit tests and needs no database.

---

## 9. Critical review

Ten findings, from reading the subsystem end to end against its own stated intentions. Each was
verified in source; file references are exact — though a line number cited below is where the
finding was true *at the time*, and several of these files have since changed.

**Kept in full rather than trimmed to the open items.** Nine of the ten have since been
resolved, marked inline where each is discussed; the code they describe has moved on, so a line
number cited below may no longer point at what it once did. **R8 is the one still open**, and
deliberately recorded that way: `recordTechniqueOffer` now does one round-trip instead of three,
but by a different mechanism than that row proposed — there is no clean way to mint a client-side
id matching `@default(cuid())`, so the create stays inline and only the query-vector write moved
into `defer`. Real progress, honestly short of the standard the row set for itself.

The findings are kept in full rather than trimmed because this section is the record of *why* the
Phase 1–5 changes happened, which is worth more than a tidy list showing only today's gaps.

### The findings

**R1 — The re-offer cooldown is dead code.** `recentlyDeclinedTechniqueIds()`
(`technique-offers.ts:186`) is fully implemented and correct. It is imported at `execute.ts:58`
and **never called**, and `searchTechniques` has no parameter that could accept its result. So
`reofferCooldownDays` is an admin knob that does nothing, and both the schema comment on
`TechniqueOffer` and `docs/decisions/technique-offer-privacy.md` describe cross-window cooldown
as a live mechanism — the ADR even uses it as a *justification for retaining the profile link*.
Cross-window repetition is currently prevented by nothing at all. This is the exact failure the
low gate threshold was predicted to cause: "radical acceptance five times in a week, each time in
a technically fresh window."

> **Resolved, Phase 2.** `execute.ts` now awaits `recentlyDeclinedTechniqueIds` alongside the
> classifier and passes it to `buildChatTools` as `excludeTechniqueIds`, which `searchTechniques`
> filters on for proactive searches only (§6, §9's R6 note below). Fails open, unlike the gate's
> other reads: a cooldown lookup that throws searches without the exclusion rather than costing
> someone the offer entirely.

**R2 — The scoring and filtering layer has no unit tests.** Layer 2 is exemplary (20 cases in
`suggestion-signal.test.ts`). But `intensityPenalty` is unexported and untested, `allowedTiers`
is exported and untested, and the SQL in `technique-search.ts` is only exercised by the retrieval
eval — which needs a live database with embedded cues *and* a Gateway key. The tier-floor
restriction is the single safety property keeping a low gate acceptable, and there is no cheap,
CI-runnable test that it holds. `allowedTiers` is a pure function over an enum; it is three
assertions away from being covered.

**R3 — Cue weight silently breaks the "0–1 cosine scale" the thresholds are documented on.**
The score is `(1 - cos_dist) * weight` with `weight ∈ (0, 2]`. Both `minProximity` and
`minMatchSimilarity` are documented in `schema.prisma` as being "on the same 0-1 cosine scale",
and the eval's sweep candidates are chosen as if they were similarities. They are not — they are
weighted scores. Three consequences: a weight-2 cue can score up to 2.0; every projected cue at
0.8 faces an effective bar 25% higher than the nominal one; and the invariant that the gate bar
sits *under* the match bar (0.28 < 0.3) only holds at weight 1. Nothing is broken today, but the
thresholds mean something different from what they say, which is how a future recalibration gets
it wrong.

**R4 — Layer 1 sends unredacted user text to the Gateway; layer 3 redacts.** `execute.ts:591`
passes `textFromUiMessage(message)` — raw, no `redactPii` — into `probeTurnProximity`, which
embeds it via the AI Gateway. The classifier one layer down builds its prompt with
`buildTranscript`, which applies `redactPii` to every turn (`summaries/index.ts:73`). Same
cascade, same input, two different postures. `AGENTS.md` states the boundary without
qualification: *"Never send PII (names, emails, user ids) to an LLM — only redacted free text …
via `packages/ai/src/redact.ts`."* The probe's output is not stored, which bounds the exposure,
but the inconsistency is the finding: one call in a three-layer cascade opted out of a boundary
the other two observe. Redaction here is also close to free and probably *improves* the vector —
an email address is noise for cue matching.

**R5 — An explicitly requested search consumes the proactive budget.**
`offersInTopicWindow()` counts every `TechniqueOffer` on the thread in the window with no
`proactive` filter, and `suggestionAlreadyOfferedInWindow()` matches any resolved
`techniques_search` card regardless of who asked for it. So a user who types "what could I try
for this?" burns the window's single offer slot, and the gate stays shut for the remainder of the
topic — including if the conversation later moves somewhere a proactive offer would genuinely
fit. Asking for help should not cost you the system's ability to offer it.

> **Resolved, before Phase 5.** `offersInTopicWindow()` now filters on `proactive: true`, and the
> free scan of the window's stored assistant parts it used to run alongside was folded into that
> one indexed count (§4.2's Layer 0 walkthrough). A requested search still draws a card; it no
> longer spends the window's one proactive slot to do it.

**R6 — `OfferOutcome.dismissed` is never written, and there is no dismiss affordance.** Only
`started`, `started_generic` and the 7-day sweep to `ignored` are ever set — grep confirms no
writer for `dismissed`. Two costs: conversion analysis cannot separate "actively declined" from
"never looked at the screen", and `recentlyDeclinedTechniqueIds` filters on
`outcome IN (dismissed, ignored)`, so even once R1 is wired up it will be running on half its
intended signal.

> **Resolved, Phase 5.** `TechniqueCard` draws a "Not for me" control whenever an offer id is
> present; it posts to `POST /api/chat/offers/dismiss`, which resolves the offer via
> `resolveTechniqueOffer({ outcome: "dismissed" })` — same auth/ownership shape as
> `POST /api/chat/sessions`, best-effort like every other write on this path. `recentlyDeclinedTechniqueIds`
> now sees both halves of the signal it was designed for.

**R7 — Two full scans of the cue table per main-thread turn, growing with the encouraged
activity.** `bestCueProximity` scans every eligible cue vector on every user turn; if the model
then searches, `searchTechniques` scans them again. No ANN index — correctly judged fine at ~330
vectors. The structural point is that the documentation actively encourages cue authoring ("more
cues are monotonically better") and the retrieval eval's recommended fix for a miss is "write
more cues", so this cost grows precisely as the system succeeds. There is no threshold anywhere
that says when an `ivfflat`/`hnsw` index becomes worth it, and no metric tracking scan time.

> **Resolved, before Phase 5.** `SuggestionGateEvent.probeMs` records the gate probe's own scan
> time on every turn, and `technique-search.ts`'s doc comment now names the number to watch it
> against: revisit an `hnsw`/`ivfflat` index at ~2,000 eligible cue vectors, not before — below
> that a sequential exact scan beats an approximate index outright. The threshold this finding
> asked for now exists in the one file that would need to change.

**R8 — `recordTechniqueOffer` blocks the tool result with three sequential round-trips.**
Inside `techniques_search`'s `execute`: `resolveProfileId` → `create` (with nested candidates) →
a second raw `UPDATE` for the vector column, all awaited before the tool returns. The card waits
on analytics. This sits oddly against the codebase's own stated posture — "analytics must never
cost someone their reply" — which every *other* write on this path honours via `defer`. The
constraint is real (`offerId` must be in the tool output), but it is solved by generating the
cuid up front and deferring the writes.

**R9 — `embedStaleCues` embeds strictly sequentially.** A `for` loop with an awaited
`embedAndSaveCue` per cue — ~330 serial Gateway round-trips. Irrelevant for the nightly cron,
but this also runs in the preview build step, where it sits on the critical path of a deployment
becoming usable. A bounded-concurrency pass (say 8) would cut it by roughly an order of
magnitude with no change to the failure semantics, which are already per-cue.

> **Resolved (Phase 5).** `EMBED_CONCURRENCY = 8`, workers pulling from a shared cursor rather
> than pre-partitioned slices so nobody idles behind a slow chunk. Staleness is settled up front,
> which keeps `skipped` exact independently of scheduling; each task keeps its own try/catch, so
> failure semantics are genuinely unchanged.

**R10 — `SuggestionGateEvent.suppressedReason`'s schema comment is stale.** It documents
`"cooldown"` and `"tier_floor"`; neither string is emitted anywhere. Anyone writing a query
against that column from the schema will filter on values that never occur and conclude the gate
never suppresses for those reasons — which, for `cooldown`, is true but for the wrong reason
(see R1).

> **Resolved, before Phase 5.** The schema comment on `suppressedReason` now lists exactly the
> three values `execute.ts` emits (`already_offered_in_window`, `below_proximity_bar`,
> `classifier_declined`) and nothing else.

### Severity by effect (1–10, higher = worse today)

| # | Finding | Correct. | Privacy | Speed | Cost | UX | Maint. | Mean |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| R1 | Cooldown is dead code | 7 | 1 | 1 | 2 | 8 | 8 | **4.50** |
| R2 | No tests on scoring/tier layer | 6 | 5 | 1 | 1 | 2 | 9 | **4.00** |
| R3 | Weight breaks the documented scale | 7 | 1 | 1 | 2 | 4 | 6 | **3.50** |
| R4 | Unredacted text to the Gateway | 4 | 8 | 1 | 1 | 1 | 6 | **3.50** |
| R5 | Requested search burns the budget | 5 | 1 | 1 | 1 | 6 | 3 | **2.83** |
| R6 | `dismissed` never written | 5 | 1 | 1 | 1 | 5 | 3 | **2.67** |
| R7 | Two full scans per turn | 1 | 1 | 5 | 3 | 3 | 3 | **2.67** |
| R8 | Offer write blocks the card | 1 | 1 | 5 | 1 | 4 | 2 | **2.33** |
| R9 | Sequential re-embed | 1 | 1 | 4 | 1 | 2 | 2 | **1.83** |
| R10 | Stale `suppressedReason` comment | 2 | 1 | 1 | 1 | 1 | 5 | **1.83** |

### Gain by effect (1–10, higher = more won by fixing)

| # | Finding | Correct. | Privacy | Speed | Cost | UX | Maint. | Mean |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| R1 | Cooldown is dead code | 7 | 1 | 1 | 2 | 8 | 8 | **4.50** |
| R2 | No tests on scoring/tier layer | 7 | 6 | 1 | 1 | 2 | 9 | **4.33** |
| R3 | Weight breaks the documented scale | 8 | 1 | 1 | 2 | 5 | 7 | **4.00** |
| R4 | Unredacted text to the Gateway | 4 | 9 | 1 | 1 | 1 | 7 | **3.83** |
| R5 | Requested search burns the budget | 6 | 1 | 1 | 1 | 7 | 3 | **3.17** |
| R6 | `dismissed` never written | 6 | 1 | 1 | 1 | 6 | 4 | **3.17** |
| R7 | Two full scans per turn | 1 | 1 | 6 | 4 | 3 | 3 | **3.00** |
| R8 | Offer write blocks the card | 1 | 1 | 6 | 1 | 5 | 2 | **2.67** |
| R9 | Sequential re-embed | 1 | 1 | 5 | 1 | 2 | 2 | **2.00** |
| R10 | Stale `suppressedReason` comment | 2 | 1 | 1 | 1 | 1 | 6 | **2.00** |

Six effects rather than the obvious four: **Correctness** and **Cost** earn their place because
several findings are purely "the system does something other than what it says" (R3, R10) or
purely about spend (R7), and folding those into Maintainability would hide them.

### Action table

Sorted by the average of the two means. **Read the Peak column alongside it** — averaging across
six effects structurally penalises a finding that is severe on exactly one axis, which is why
R4 sorts fourth despite being the only item that touches a stated privacy boundary. If you act
on one thing this week, act on R1; if you act on one thing today, act on R4.

| Rank | # | Action | Where | Sev | Gain | **Avg** | Peak | Status |
| ---: | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | R1 | Wire the cooldown: add an `excludeTechniqueIds` param to `searchTechniques`, call `recentlyDeclinedTechniqueIds` in `execute.ts`, pass it through `buildChatTools`. Or, if it is not wanted, delete the function and correct the ADR — the one unacceptable state is the current one | `technique-search.ts`, `execute.ts:58`, `tools.ts` | 4.50 | 4.50 | **4.50** | 8 | Done, Phase 2 |
| 2 | R2 | Unit-test the safety property: export `intensityPenalty`, add `technique-search.test.ts` covering `allowedTiers` across all tier/proactive/`includeAllTiers` combinations and the penalty's clamp | `packages/db/src/queries/` | 4.00 | 4.33 | **4.17** | 9 | Done, Phase 1 |
| 3 | R3 | Decide what the threshold scale *is*. Either clamp `weight <= 1` so scores stay in 0–1, or rename the fields to `minWeightedScore`/`minProximityScore` and fix the schema comments and the eval's sweep labels | `schema.prisma`, `admin/cues/actions.ts`, `evals/src/retrieval/metrics.ts` | 3.50 | 4.00 | **3.75** | 8 | Done, Phase 1 — clamped |
| 4 | R4 | Apply `redactPii` inside `probeTurnProximity` before `embedQuery`, matching what `buildTranscript` already does for layer 3. One import, one call | `suggestion-signal.ts` | 3.50 | 3.83 | **3.67** | **9** | Done, Phase 1 |
| 5 | R5 | Count only proactive offers against the window budget: add `proactive: true` to `offersInTopicWindow`'s where-clause, and record on the message part whether a search was gate-driven so `suggestionAlreadyOfferedInWindow` can do the same | `technique-offers.ts:206`, `suggestion-signal.ts` | 2.83 | 3.17 | **3.00** | 7 | Done, before Phase 5 |
| 6 | R6 | Add a dismiss control to the technique card that resolves the offer as `dismissed`; it is a prerequisite for R1 working on the signal it was designed for | `technique-card.tsx`, `api/chat/sessions/route.ts` | 2.67 | 3.17 | **2.92** | 6 | Done, Phase 5 |
| 7 | R7 | Record cue-scan duration on `SuggestionGateEvent` (or as a log field) and write down the cue count at which an `hnsw` index gets built. Do not build the index yet — at ~330 vectors it would be slower | `technique-search.ts`, `schema.prisma` | 2.67 | 3.00 | **2.83** | 6 | Done, before Phase 5 |
| 8 | R8 | Generate the offer cuid in `execute`, return it immediately, and move the three writes into `defer` — matching how every other analytics write on this path already behaves | `technique-offers.ts`, `tools.ts:343` | 2.33 | 2.67 | **2.50** | 6 | Open |
| 9 | R9 | Give `embedStaleCues` bounded concurrency (8 at a time); per-cue failure counting already works unchanged | `technique-embedding.ts` | 1.83 | 2.00 | **1.92** | 5 | Done, Phase 5 |
| 10 | R10 | Correct the `suppressedReason` doc comment to the three values actually emitted | `schema.prisma:943` | 1.83 | 2.00 | **1.92** | 6 | Done, before Phase 5 |

"Status" tracks whether *this row's specific action* was taken, not whether the underlying area
improved by some other route — which is why R8 reads Open despite a real fix existing for it (see
its paragraph above).

**Suggested sequencing.** R4 and R10 are single-line changes and should go in the next commit
touching this area. R1 + R6 are one coherent piece of work (the cooldown is not worth wiring
until there is a dismiss signal to feed it) and are the largest product win here — followed as
written, R1 landed in Phase 2 and R6 in Phase 5, three phases apart, which is the one place this
plan diverged from its own advice; the cooldown shipped and ran for two phases on half its
intended signal before R6 closed the gap. R3 should be settled before the next threshold
recalibration, not after — still open, so read `docs/architecture/technique-retrieval.md`'s §6
current-scale note (`0 < w <= 1`) alongside this row rather than in place of it. R2 is the one
that makes all of the above safe to change — arguably it should go first, and still hasn't.
