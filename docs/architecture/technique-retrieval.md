# Technique weighting

How the catalogue is scored: what turns a turn of conversation into a ranked list of
techniques. Every box and every constant below names the real file, so it can be opened rather
than guessed at.

**The other half of this system moved.** What has to happen before a card actually appears —
whether to offer anything at all, to whom, and what came of it — is
[`jitai.md`](jitai.md). It was a threshold on the score this document explains; it is now a
policy that treats that score as one feature among several. Splitting the two is not
housekeeping: they are answers to genuinely different questions, and keeping them in one
document is what let a reader assume the bar and the ranking were the same kind of decision.

> **Related, and deliberately different.** The glob-scoped rule files
> [`.agents/rules/ai/technique-retrieval.md`](../../.agents/rules/ai/technique-retrieval.md) and
> [`.agents/rules/db/technique-retrieval.md`](../../.agents/rules/db/technique-retrieval.md) are
> the terse, load-bearing rules an agent must not break while editing those packages. This file
> is the walkthrough: the same system explained end to end, with diagrams, for someone trying to
> understand *why* it behaves the way it does. If the two ever disagree, the rule files win —
> they sit next to the code they govern.

---

## 1. Executive summary

Two separate questions are answered by two separate mechanisms, and they are easy to confuse:

1. **Weighting** — *given some text, which techniques come back and in what order?* Answered by
   [`retrieveCandidates`](../../packages/db/src/queries/technique-search.ts). Pure data access,
   no model, no conversation. **This document.**
2. **Deciding** — *should the assistant offer anything on this turn at all, and what came of
   it?* Answered by the decision layer in
   [`packages/ai/src/jitai/`](../../packages/ai/src/jitai/). See [`jitai.md`](jitai.md).

The thing that connects them: **both read the same index.** A technique is findable because
somebody wrote **cues** for it — short lines in the register a person actually types in ("I
can't switch my brain off"). Each cue is embedded on its own, and a technique's score is the
best score any one of its cues achieves, times that cue's author-set `weight`.

The same scan also reports how near the turn came to *anything* offerable, per state family, and
that number is one of the features the policy weighs. So writing one good cue improves the
ranking *and* what the policy is able to notice — which is why a report of "it never offers me
anything" is usually a cue to write.

What changed, and is worth being precise about: that proximity used to be compared against a
threshold, and clearing it was what let an offer happen at all. It is a feature now. Nothing in
this document decides whether a card appears.

### The weighting, as pseudocode

```mermaid
flowchart TD
    A["a turn of text"] --> B["embed it (~$0.000001, charged to nobody)"]
    B --> C["ONE SCAN over every eligible cue vector<br/>score = (1 - cosine distance) x cue.weight"]
    C --> D["per technique: MAX over its cues<br/>+ which cue won"]
    C --> E["per state family: MAX over its cues<br/>(vulnerability / opportunity)"]
    D --> F{"score >= minMatchSimilarity?<br/>tier, duration, cooldown filters"}
    F -- no --> G["not a candidate"]
    F -- yes --> H["ranked candidates, best first"]
    H --> I["the decision layer takes it from here — jitai.md"]
    E --> I
```

Both outputs come from one statement. They used to be two queries kept consistent by hand —
same cue gate, same tier ceiling — with a comment explaining that letting them drift would mean
acting on a cue the following search then filtered out. Merging them removed a round trip from
every main-thread turn, and removed that inconsistency as a *possibility* rather than as a rule
somebody maintains.

---

## 2. Vocabulary

| Term | What it is | Where |
| --- | --- | --- |
| **Cue** | One thing a person might say or one state they might be in, that should surface a technique. **The unit that gets embedded.** | `TechniqueCue` |
| **Cue weight** | Author's precision dial, `0 < w <= 1`, multiplied into that cue's similarity before the max — clamped to this scale (was `0 < w <= 2`) so a cue's weighted score can never exceed 1 and drift off the 0-1 scale `minMatchSimilarity` and every fitted coefficient treat it as living on (R3 in §9) | `TechniqueCue.weight` |
| **State family** | Whether a cue describes something being wrong or a settled moment worth building on. Every seeded cue is the former, which is why techniques belonging to calm moments were unreachable unprompted | `TechniqueCue.stateFamily` |
| **Proactive tier** | Whether a technique is safe to surface unprompted at all | `Technique.proactiveTier` |
| **Facets** | `intensityMin/Max`, `durationMinutesMin/Max`, `effort`, `modality`, `requires` | `Technique` |
| **Retrieval config** | The display bar and result cap — one row, id `"default"`, no admin form. `minMatchSimilarity` is auto-tuned nightly against 53 labelled cases (§6) | `RetrievalConfig` |
| **Policy config** | Safety and cost limits — tier floor, daily budget, spacing, propensity clip. No eval answers these numerically, so migration only | `PolicyConfig` |
| **Decision** | One main-thread turn's worth of deciding, with the probability of the action taken. See [`jitai.md`](jitai.md) | `DecisionPoint` |
| **Offer** | One rendered card that actually reached a person, plus what they did | `InterventionOffer` |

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
  draft can never make matching worse than it already is. `RetrievalConfig.useUnreviewedCues`
  is the escape hatch when review falls behind. Written by the weekly
  `/api/cron/cue-drafting`, which drafts for the techniques §5's miss clusters say people
  keep almost reaching — and writes them **unembedded**, so the `embedding IS NOT NULL`
  requirement holds them out too until `approveCues` embeds one on approval.

Cue ids are deterministic (`cueSeedId` = slug + kind + sha1 of the text), so reseeding keeps
rows — and therefore their embeddings — instead of dropping every vector. Cleanup of
no-longer-seeded rows is scoped to `SEED_OWNED_CUE_ORIGINS`, so a cue an admin added in response
to a real miss survives a reseed.

### 3.2 Embedding

- Model: `RetrievalConfig.embeddingModelId`, defaulting to
  `openai/text-embedding-3-small`, 1536 dims, via the AI Gateway. Selectable at
  `/admin/operations` from the allowlist in `@repo/ai/embedding-models` — and
  that list *is* the dimension lock, since `TechniqueCue.embedding` is a
  `vector(1536)` column and every entry produces exactly that width.
  `text-embedding-3-large` appears in it asking for 1536 rather than its native
  3072, which is a documented Matryoshka truncation rather than a lossy slice; a
  1024-dimension model has no principled way into the column and is therefore
  absent. Membership is enforced server-side on save, and `embedText` asserts the
  width it actually got — a provider silently ignoring a `dimensions` option
  would otherwise appear as a raw-SQL error from inside a bulk embed, or, on the
  query side, on a live search.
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

## 4. Surfacing — moved

The three-layer gate that used to be documented here is gone. Whether to offer anything is now a
policy decision over a state vector, recorded with the probability it was taken with, and
learned from what happened afterwards — see [`jitai.md`](jitai.md).

Two things a reader of *this* document needs to know about it:

- **The score below is a feature, not a threshold.** `minMatchSimilarity` still decides which
  techniques are worth *showing*; nothing decides whether a turn is worth *acting on* by
  comparing a number to a bar.
- **The proximity and the ranking come from one query.** `retrieveCandidates` returns the ranked
  candidates and the per-state-family proximity from a single scan. They used to be two
  statements kept in lockstep by hand, with a comment explaining that drift between them would
  mean acting on a cue the following search then hid. That class of inconsistency is no longer
  maintained by anyone — it cannot be expressed.

## 5. What gets recorded

The recording moved with the deciding — `DecisionPoint`, `DecisionCandidate` and
`InterventionOffer` are described in [`jitai.md`](jitai.md) §4.

The half that belongs to *this* document is the loop that improves the catalogue, and it is
unchanged: `DecisionCandidate.matchedCueId` records which cue won each ranking, `getCuePerformance`
turns that into per-cue match and start counts, and `getMissClusters` groups near-misses by the
technique they came closest to — which is what makes "write these cues" an answer rather than a
guess. `/api/cron/cue-drafting` reads those clusters weekly and fills the review queue.

One thing did get better here. `topScore` is now recorded on every decision, including the ones
where nothing was offered, so a turn that came close and matched nothing is visible for the first
time. Near-miss clustering still reads only the turns that produced an offer, because that is the
only place the query embedding is stored — a deliberate limit on how much of what people type is
kept at all (see `docs/decisions/technique-offer-privacy.md`).

## 6. Every knob, and where it lives

**Two rows, both id `"default"`, neither with an admin form.** Through Phase 4 this was eight
fields an admin edited save-on-blur. That form is gone, and stayed gone for a reason worth
restating: these are advanced settings on a weighted-cosine scale nobody has intuition for, and a
form sitting next to a job that can overwrite it on its own schedule is worse than no form —
either the edit is gone by morning, or it fights the tuner indefinitely.

What the split into two rows makes visible is that the eight fields were never one kind of thing.

**`RetrievalConfig` — retrieval quality.** Has a ground truth: 53 labelled cases with
known-acceptable answers. Sweeping a bar against labelled data is ordinary supervised tuning, so
the nightly job does it.

| Field | Default | What it does | How it changes |
| --- | --- | --- | --- |
| `minMatchSimilarity` | `0.3` | bar for a candidate to be *shown*. Keeps "nothing matches" a real outcome — a vector KNN always returns neighbours | **auto-tuned nightly**, within guardrails |
| `maxResults` | `10` | `LIMIT` on the scan | migration only |
| `useUnreviewedCues` | `false` | admits unreviewed `llm_drafted` cues into live search — **safety, not tuning** | migration only |

**`PolicyConfig` — safety and cost.** No eval answers any of these numerically, because they are
not optima. How many times a day it is acceptable to interrupt someone is a decision.

| Field | Default | What it does |
| --- | --- | --- |
| `proactiveTierFloor` | `freely` | most permissive tier an unprompted offer may reach. What makes acting on thin signal safe rather than reckless |
| `maxOffersPerDay` | `2` | the cost bound. Also caps paid appropriateness checks, since reaching one spends a slot whether it blocks or not |
| `minTurnsBetweenOffers` | `3` | so a day's budget cannot go in three consecutive turns |
| `dosageHalfLifeTurns` | `12` | how fast recent offers stop weighing on the burden term |
| `reofferCooldownDays` | `7` | days before re-offering a technique somebody passed over |
| `propensityFloor` / `Ceiling` | `0.05` / `0.95` | every arm stays observable. Without a floor, an arm the policy dislikes leaves the data and its estimate can never be corrected |
| `learningEnabled` | `false` | the one field a human changes without a migration — a bad policy has to be stoppable in the time it takes to click |

**A third kind, which is not configured at all.** Which technique suits which moment is learned
into a `PolicyVersion` from what happened afterwards. There is nothing to set.

Two fields that used to be here are gone rather than moved. `minProximity` was the bar for
*considering* an offer, and `minQualifyingTurns` counted how many window turns had to reach it —
both belonged to a gate that no longer exists. `maxOffersPerWindow` became `maxOffersPerDay`: a
topic window is an arbitrary unit for a budget, and a day is the one a person actually
experiences.

`RetrievalConfig.updatedBy` records who last wrote the row: a `User.id` for a manual revert from
`/admin/operations`, or the sentinel `"cron:retrieval-calibration"` for an auto-applied change —
see `RetrievalConfigAdjustment` just below for the evidence behind either one.

**Per-cue, admin-editable** — `TechniqueCue.weight` at `/admin/cues` or the technique edit form,
bounded `0 < w <= 1` (tightened from `(0, 2]` — R3 in §9). Applied at query time, so changing it
needs **no re-embed**. This is still the one knob a person edits by hand: it's catalogue
judgement ("this phrasing is a better or worse signal than that one"), not a threshold with an
eval to tune it against.

**Code constants** (change = deploy):

| Constant | Value | File |
| --- | --- | --- |
| `INTENSITY_PENALTY_SPAN` / `MAX_INTENSITY_PENALTY` | `4` / `0.08` | `technique-search.ts` — the soft re-rank, and now only for a search somebody asked for. The decision layer takes intensity as a fitted feature instead: the cap was `0.08` precisely because nobody could justify a larger number, which is the signature of a coefficient that should have been learned |
| `PROJECTED_CUE_WEIGHT` | `0.8` | `seed/technique-cues.ts` |
| `MAX_PROJECTED_CUES_PER_FIELD` | `3` | `seed/technique-cues.ts` |
| projected chunk size | 40–260 chars | `seed/technique-cues.ts` |
| `EMBEDDING_DIMENSIONS` / `EMBEDDING_MODELS` | `1536` / a three-model allowlist | `embedding-models.ts` — the width is the schema's, not a preference; the model itself moved to `RetrievalConfig.embeddingModelId` |
| `OFFER_EMBEDDING_RETENTION_DAYS` / pending sweep | `30` / `7` days | `interventions.ts` |
| `DECISION_STATE_RETENTION_DAYS` | `90` days | `decision-points.ts` — see `docs/decisions/decision-point-privacy.md` |
| `MAX_STEP_PER_RUN` / `MIN_GRADED_CASES` | `0.03` / `40` | `retrieval-calibration/decide.ts` |
| `FIELD_BOUNDS` (auto-apply band) | `minMatchSimilarity` `[0.25, 0.55]` | `retrieval-calibration/decide.ts` |

### Calibrating rather than guessing

`pnpm --filter evals eval:retrieval -- --calibrate` runs the retrieval suite (no credits, no
user, no model beyond one embedding per case — cheap enough for every push, but it needs a
database whose cues are embedded) and sweeps both bars:

- `THRESHOLD_CANDIDATES` `0.2 … 0.7` for `minMatchSimilarity`
- 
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
`minMatchSimilarity` automatically, inside guardrails that are pure and
unit-tested in `apps/web/src/features/api/cron/retrieval-calibration/decide.ts`: a per-field band
(`FIELD_BOUNDS`, above), a step limit per run (`MAX_STEP_PER_RUN`), a minimum-graded-cases floor
(`MIN_GRADED_CASES`), and an outright decline on any tier violation or a rise in
`forbiddenHits`. The write goes through **one** `updateRetrievalConfig` call — that function
bumps `version`, and two saves in one run would trip `/admin/decisions`' "more than one policy
served this period" alert for what is really one logical change.

Every decision writes a `RetrievalConfigAdjustment` row **whether or not it applied** — this is
the audit table `ModelRateAdjustment` should have been: an existing table in this repo that
nothing in `apps/web` ever reads, kept unfixed as the cautionary example rather than the pattern.
`recommendedValue` (what the sweep actually said, before any guardrail touched it) against
`toValue` (what got written, or would have been) is how a human sees the guardrails working —
`/admin/decisions`' calibration history panel reads this table directly, newest first, and
"Revert last calibration" on `/admin/operations` undoes the most recent **applied** row(s) for
one run, writing every field back to its `fromValue` in the same one-call, cache-refreshing
shape. See [`.agents/rules/web/crons-retrieval.md`](../../.agents/rules/web/crons-retrieval.md)
for the full contract.

---

## 7. File map

| Concern | File |
| --- | --- |
| Scoring query, tier logic, per-family proximity — `retrieveCandidates` | `packages/db/src/queries/technique-search.ts` |
| Retrieval config read/write and calibration history | `packages/db/src/queries/retrieval-config.ts` |
| Offers, their outcomes, embedding retention | `packages/db/src/queries/interventions.ts` |
| Admin aggregations (decision metrics, cue performance, near-misses) | `packages/db/src/queries/admin-retrieval-metrics.ts` |
| Schema: `Technique`, `TechniqueCue`, `TechniqueRelation`, `RetrievalConfig`, `RetrievalConfigAdjustment` (the decision layer's tables are in [`jitai.md`](jitai.md)) | `packages/db/prisma/schema.prisma` |
| Cue seeding + prose projection | `packages/db/prisma/seed/technique-cues.ts` |
| Embedding, staleness, bulk re-embed | `packages/ai/src/technique-embedding.ts` |
| Seed + embed in one command (non-zero exit on an incomplete catalogue) | `packages/ai/scripts/seed-content-and-embed.ts` |
| The decision layer | `packages/ai/src/jitai/` — see [`jitai.md`](jitai.md) |
| Turn orchestration, where the decision is wired | `packages/ai/src/chat/execute.ts` |
| `techniques_search` — a search somebody asked for, writing no offer | `packages/ai/src/chat/tools.ts` |
| The offer-framing directive | `packages/ai/src/chat/system-prompt.ts` |
| Config cache | `packages/ai/src/decision-config-cache.ts` |
| Cue drafting — one function, two callers (CLI prints, cron queues) | `packages/ai/src/cue-drafting.ts`, `packages/ai/scripts/draft-cues.ts` |
| Weekly cue-drafting cron + its caps and dedup | `apps/web/app/api/cron/cue-drafting/`, `apps/web/src/features/api/cron/cue-drafting/plan.ts` |
| Nightly threshold-calibration cron + its guardrails | `apps/web/app/api/cron/retrieval-calibration/`, `apps/web/src/features/api/cron/retrieval-calibration/decide.ts` |
| Calibration revert (`/admin/operations`' "Revert last calibration") | `apps/web/app/api/admin/decisions/revert-calibration/route.ts` |
| The card, and its dismiss control | `packages/ui/src/chat-cards/technique-card.tsx`, resolved by `apps/web/app/api/chat/offers/dismiss/route.ts` |
| Admin surfaces | `apps/web/app/admin/cues/`, `apps/web/app/admin/decisions/` (status, calibration history and training history, no editing), `apps/web/app/admin/operations/` (every action) |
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

**File paths below are as of Phase 5**, and several of the files they name no longer exist — the
decision layer replaced `suggestion-signal.ts`, `technique-offers.ts` and `SuggestionGateEvent`
outright (see [`jitai.md`](jitai.md)). They are left as written: a finding rewritten to point at
today's files stops being a record of what was found.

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

> **Partly resolved (decision layer).** The scoring half that moved is now covered: the feature
> map, the sampler, the state assembler and the availability rules have 73 unit tests between
> them, and `intensityMismatch` — the exported successor to `intensityPenalty` — is among them.
> `allowedTiers` and the SQL in `technique-search.ts` are still only exercised by the retrieval
> eval. The tier floor matters *more* now, not less: it is what makes acting on thin signal safe,
> and it is still the one safety property with no cheap CI test.

**R3 — Cue weight silently breaks the "0–1 cosine scale" the thresholds are documented on.**
The score is `(1 - cos_dist) * weight` with `weight ∈ (0, 2]`. Both `minProximity` and
`minMatchSimilarity` are documented in `schema.prisma` as being "on the same 0-1 cosine scale",
and the eval's sweep candidates are chosen as if they were similarities. They are not — they are
weighted scores. Three consequences: a weight-2 cue can score up to 2.0; every projected cue at
0.8 faces an effective bar 25% higher than the nominal one; and the invariant that the gate bar
sits *under* the match bar (0.28 < 0.3) only holds at weight 1. Nothing is broken today, but the
thresholds mean something different from what they say, which is how a future recalibration gets
it wrong.

> **Resolved (clamp, then simplified).** `weight` is clamped to `(0, 1]`, so a weighted score can
> never leave the 0-1 scale. The invariant this finding worried about — the gate bar sitting under
> the match bar — no longer exists to be violated: there is only one bar. What remains true, and
> now matters more, is that every *fitted coefficient* also treats the score as living on that
> scale.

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

> **Resolved, before Phase 5.** The gate probe recorded its own scan time on every turn, and
> `technique-search.ts`'s doc comment names the number to watch it against: revisit an `hnsw`/`ivfflat` index at ~2,000 eligible cue vectors, not before — below
> that a sequential exact scan beats an approximate index outright. The threshold this finding
> asked for exists in the one file that would need to change.
>
> **Partly regressed (decision layer).** `probeMs` went with the gate's table and has no successor
> column, so the scan is no longer timed on every turn. The threshold is still documented and the
> scan is now *one* statement rather than two, which halves the cost this finding was about — but
> the metric that would warn us is gone, and that is a real loss rather than a tidy-up.

**R8 — `recordTechniqueOffer` blocks the tool result with three sequential round-trips.**
Inside `techniques_search`'s `execute`: `resolveProfileId` → `create` (with nested candidates) →
a second raw `UPDATE` for the vector column, all awaited before the tool returns. The card waits
on analytics. This sits oddly against the codebase's own stated posture — "analytics must never
cost someone their reply" — which every *other* write on this path honours via `defer`. The
constraint is real (`offerId` must be in the tool output), but it is solved by generating the
cuid up front and deferring the writes.

> **Resolved (decision layer), and not the way this finding proposed.** The constraint it worked
> around is gone: an unprompted offer no longer comes from a tool call at all, so there is no tool
> result for a write to block. The server decides, records, and writes the card into the stream
> itself. The decision write *is* awaited — deliberately, because a missing propensity cannot be
> reconstructed and the turn becomes invisible to every estimator — but it is not on the path of
> anything the model is waiting for. The embedding attach is still deferred.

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
>
> **Superseded (decision layer).** The table is gone. Its successor's equivalent column is an
> `enum` — `UnavailableReason` — so a stale comment is no longer a way to learn a value that
> cannot occur: the database will not accept one.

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
| 8 | R8 | Generate the offer cuid in `execute`, return it immediately, and move the three writes into `defer` — matching how every other analytics write on this path already behaves | `technique-offers.ts`, `tools.ts:343` | 2.33 | 2.67 | **2.50** | 6 | Moot — the offer write moved into the decision transaction, and the table it names is gone |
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
