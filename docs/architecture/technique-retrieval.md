# Technique weighting, and how a technique reaches the main thread

How the catalogue is scored, and what has to happen before a technique card appears in a
main-thread conversation. Every box and every constant below names the real file, so it can be
opened rather than guessed at.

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
| **Cue weight** | Author's precision dial, `0 < w <= 2`, multiplied into that cue's similarity before the max | `TechniqueCue.weight` |
| **Proactive tier** | Whether a technique is safe to surface unprompted at all | `Technique.proactiveTier` |
| **Facets** | `intensityMin/Max`, `durationMinutesMin/Max`, `effort`, `modality`, `requires` | `Technique` |
| **Policy** | The admin-editable thresholds — one row, id `"default"` | `SuggestionPolicy` |
| **Gate** | The three-layer cascade deciding whether the model is told to search | `suggestion-signal.ts` |
| **Offer** | One rendered card that actually reached a person, plus what they did | `TechniqueOffer` |

---

## 3. Weighting — how a score is produced

### 3.1 What is in the index

`Technique` rows are **not** embedded. `TechniqueCue` rows are, one vector each, and a cue
embeds **its own text verbatim** — no technique name, no kind label, no surrounding prose
(`cueEmbeddingText`, [`technique-embedding.ts`](../../packages/ai/src/technique-embedding.ts)).
Prefixing anything shared would pull all of one technique's cues toward each other, which is
exactly the averaging this design removed.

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
  is the escape hatch when review falls behind.

Cue ids are deterministic (`cueSeedId` = slug + kind + sha1 of the text), so reseeding keeps
rows — and therefore their embeddings — instead of dropping every vector.

### 3.2 Embedding

- Model: `openai/text-embedding-3-small`, 1536 dims, via the AI Gateway.
- **Not routed through `run-llm.ts`** — a sanctioned exception alongside `generateHeroImage`.
  It is catalogue curation, not a user-facing paid feature, so there is no `Profile` to charge.
  An `LlmUsage` row is written for cost visibility, with **no `profileId`**, so it never debits
  anyone's credits.
- Recompute is gated by `embeddingSourceHash` = sha256 of `modelId + text`. Folding the model
  id in means swapping the embedding model invalidates every stored hash on its own.
- `embedStaleCues()` is the single entry point behind all three automated paths: the preview
  build step, the nightly cron, and the admin "re-embed" action. **A seeded catalogue is not a
  searchable one until this has run** — before it existed, every preview deployment came up with
  `embedding = NULL` and semantic search silently returned nothing there. `/admin/cues` surfaces
  `countStaleCues()` so that state is visible.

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
(`started` / `started_generic`, and flags `wasChosen` on the candidate); `sweepStaleOffers` moves
anything untouched for 7 days from `pending` to `ignored`, because otherwise `pending` becomes
the largest bucket and every conversion rate reads flatteringly wrong.

---

## 6. Every knob, and where it lives

**Admin-editable, no deploy** — `SuggestionPolicy`, one row id `"default"`, edited at
`/admin/suggestions`, cached in-process for 60s with a force-refresh on save:

| Field | Default | What it does |
| --- | --- | --- |
| `minProximity` | `0.28` | bar for *considering* an offer. Deliberately a shade **under** `minMatchSimilarity` — considering must not be a higher bar than showing |
| `minQualifyingTurns` | `1` | how many window turns must reach that bar |
| `minMatchSimilarity` | `0.3` | bar for a candidate to be *shown*. Keeps "nothing matches" a real outcome — a vector KNN always returns neighbours |
| `maxResults` | `10` | `LIMIT` on the search |
| `maxOffersPerWindow` | `1` | ceiling per topic window |
| `reofferCooldownDays` | `7` | days before re-offering the same technique — **see §7** |
| `proactiveTierFloor` | `freely` | most permissive tier a proactive search may return |
| `useUnreviewedCues` | `false` | admits unreviewed `llm_drafted` cues into live search |

**Per-cue, admin-editable** — `TechniqueCue.weight` at `/admin/cues` or the technique edit form,
bounded `0 < w <= 2`. Applied at query time, so changing it needs **no re-embed**.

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

---

## 7. Known gaps, as of this writing

Worth knowing before you reason about live behaviour from the schema alone:

1. **The re-offer cooldown is not enforced.** `SuggestionPolicy.reofferCooldownDays` is
   admin-editable and validated, and `recentlyDeclinedTechniqueIds()` implements it, but the
   function is only *imported* by `execute.ts` — it is never called, and its result is never
   passed to `searchTechniques` (which has no exclusion parameter). So cross-window repetition is
   currently prevented only by `maxOffersPerWindow` and the in-window hysteresis. The schema
   comment on `TechniqueOffer` and the privacy ADR both describe cross-window cooldown as live.
2. **`OfferOutcome.dismissed` is never written.** Only `started`, `started_generic`, and the
   sweep to `ignored` are. There is no dismiss action on the card. That also narrows what
   `recentlyDeclinedTechniqueIds` would see if it were wired up, since it filters on
   `dismissed | ignored`.
3. **`SuggestionGateEvent.suppressedReason`'s schema comment is stale** — it documents
   `"cooldown"` and `"tier_floor"`, neither of which any code path writes.

---

## 8. File map

| Concern | File |
| --- | --- |
| Scoring query, tier logic, intensity penalty, gate probe | `packages/db/src/queries/technique-search.ts` |
| Offers, policy read/write, window proximities, retention | `packages/db/src/queries/technique-offers.ts` |
| Admin aggregations (gate metrics, cue performance, near-misses) | `packages/db/src/queries/admin-retrieval-metrics.ts` |
| Schema: `Technique`, `TechniqueCue`, `TechniqueRelation`, `TechniqueOffer`, `SuggestionPolicy`, `SuggestionGateEvent` | `packages/db/prisma/schema.prisma` |
| Cue seeding + prose projection | `packages/db/prisma/seed/technique-cues.ts` |
| Embedding, staleness, bulk re-embed | `packages/ai/src/technique-embedding.ts` |
| The three-layer gate | `packages/ai/src/chat/suggestion-signal.ts` |
| Turn orchestration, where the gate is wired | `packages/ai/src/chat/execute.ts` |
| `techniques_search` tool + offer write | `packages/ai/src/chat/tools.ts` |
| The directive text | `packages/ai/src/chat/system-prompt.ts` |
| Policy cache | `packages/ai/src/suggestion-policy-cache.ts` |
| Cue drafting aid (manual, metered, prints only) | `packages/ai/scripts/draft-cues.ts` |
| The card | `packages/ui/src/chat-cards/technique-card.tsx` |
| Admin surfaces | `apps/web/app/admin/cues/`, `apps/web/app/admin/suggestions/` |
| Retrieval eval + calibration | `evals/src/retrieval/` |
| Other `searchTechniques` callers | `packages/mcp/src/techniques-search.ts`, `apps/web/src/features/articles/article-cta.tsx`, `apps/web/src/features/api/cron/session-invites/resolve-technique.ts` |
