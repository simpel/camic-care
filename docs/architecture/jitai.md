# How a technique reaches the main thread

The walkthrough for the decision layer: what happens on a main-thread turn,
what gets recorded, and why each piece is shaped the way it is.

> **Related, and deliberately different.** The glob-scoped rule files
> [`.agents/rules/ai/jitai.md`](../../.agents/rules/ai/jitai.md) and
> [`.agents/rules/db/decision-layer.md`](../../.agents/rules/db/decision-layer.md)
> are the terse rules an agent must not break while editing these packages.
> This file is the explanation. If the two disagree, the rule files win — they
> sit next to the code they govern.
>
> The *other* half of this system — how a technique's score is produced from
> the cue index — is [`technique-retrieval.md`](technique-retrieval.md). That
> half is unchanged and still good.

---

## 1. What this replaced, and why it had to be replaced

The previous design asked one question — is this turn's cue proximity above
`minProximity` — and answered it with a hard cut. Three layers followed:
arithmetic over the topic window, then one LLM classifier, then a prompt
directive telling the model to search.

It had four faults, and they compound:

**Nothing knew whether an offer helped.** The nightly job tuned two thresholds
against gate-clear rate and card-tap rate. Both measure engagement. Neither
measures whether the person was better off.

**The data could not answer the question even in principle.** Offers existed
only on turns the gate liked. So when an offer converted, there was no way to
tell whether the timing was good or whether the person was already reaching for
help — the comparison group was never observed.

**The threshold could not be evaluated.** Gating on a continuous signal means
never seeing what happens below the bar. The system could not discover that its
bar was wrong, because being wrong produced no evidence.

**One state where the framework describes three.** Cue proximity measured
distress. A *teachable moment* — someone settled, reflective, ready to build
something — looked identical to silence, so the techniques that belong to those
moments (values work, behavioural activation, planning) were structurally
unreachable unprompted no matter what anyone typed.

## 2. The shape now

Every main-thread user turn is a **decision point**. The layer answers, in
order:

```
availability ──▶ retrieval ──▶ state ──▶ draw ──▶ veto ──▶ deliver
   (free)        (1 query)     (pure)   (pure)  (1 call)   (server)
```

1. **Availability** (`jitai/availability.ts`) — is this moment eligible at all?
   Only categorical questions: session thread, crisis, credits, opt-out, daily
   budget, spacing. Deliberately *not* "is there something worth offering".
2. **Retrieval** (`retrieveCandidates`, `@repo/db`) — one scan returning the
   ranked candidates *and* how near the turn came to each state family.
3. **State** (`jitai/state.ts`) — the tailoring variables, as scalars.
4. **Draw** (`jitai/thompson.ts`) — sample an arm from the posterior, and
   record the probability it was drawn with.
5. **Veto** (`jitai/veto.ts`) — the one paid call, and only when something is
   about to be offered.
6. **Deliver** — the server writes the card into the stream.

The whole thing is one function, `decideIntervention`, wrapped by
`chat/turn/decide-stage.ts` which records the result.

### Availability is where the hard limits live

These are the things no amount of learning may override, so they are code:

| Reason | Why it is absolute |
|---|---|
| `session_thread` | A session *is* the intervention. Offering another mid-exercise is not a decision worth having. |
| `crisis` | The crisis path owns the turn. A policy that could learn to offer breathing instead of a hotline has the wrong action space. |
| `no_credits` | Offering a session someone cannot open is worse than silence. |
| `dosage_ceiling` | The cost bound — and the only thing between a near-uniform cold start and constant interruption. |
| `cooldown` | So a day's budget cannot go in three consecutive turns. |
| `opted_out` | They asked not to be. |
| `policy_unavailable` | Fails closed. Guessing a limit would either act on no evidence or silently disable the feature. |

Relevance is *not* on this list. That is the single most important difference
from the gate.

### The three states

The framework distinguishes:

- **Vulnerability** — something is wrong now. Cue proximity on the distress
  side of the index, plus how persistently the topic has returned there.
- **Opportunity** — a settled moment worth building on. A `stateFamily` on the
  cue, so recognising one is an authoring act: write a cue in the register
  people use for it, and both the matching and the state improve together.
- **Receptivity** — can they engage *right now*, regardless of need? Hour of
  day (on a circle, so midnight is not a discontinuity), turn length, accept
  rate, turns since the last offer, dosage. Published reviews of this field
  name receptivity as the component almost every deployed system omits.

An intervention fires on vulnerability *or* opportunity, but only when
receptivity is sufficient — and none of those are thresholds. They are features
the policy weighs.

### The draw, and the number that makes it analysable

Thompson sampling over a Bayesian linear model of the reward. The posterior is
sampled many times and the arms' win-fractions become the distribution; the
distribution is clipped into `[floor, ceiling]` and drawn from.

The **propensity** — the probability of the arm actually drawn — is the one
irreplaceable column. Every off-policy estimator divides by it, and a
micro-randomized-trial analysis needs it to be a known randomization
probability. It is cheap to write now and impossible to reconstruct later, which
is precisely the mistake the previous telemetry made.

The clip is part of the policy, not a post-hoc adjustment. Without a floor, an
arm the policy dislikes stops appearing in the data and its estimate can never
be corrected — a system becoming certain of something because it stopped
looking.

### Features, not arms

The model is linear over *action features* — retrieval score, effort, duration,
tier, intensity mismatch, familiarity — rather than one arm per technique. A
per-technique bandit would cold-start on every catalogue edit, in a catalogue an
admin can add to in seconds. Features mean a new technique is immediately
rankable and what is learned generalises: "short body-based things land well
late at night" is a statement about features.

**Action centering**: the state appears once as a baseline and again multiplied
by an offer indicator. The baseline absorbs how the moment looks, so the
contrast is left estimating what *offering* changed. Without it, one set of
coefficients explains both, and a misspecified baseline leaks straight into the
treatment effect — the one quantity this exists to estimate.

### The veto asks a different question

The classifier it replaced asked whether "a technique would help" over a window,
before anything had been chosen. It declined 22 of 23 calls in production, and
the reason is visible in the question: the thing being asked was itself an
ordinary supportive conversation, so "are they already being helped" was always
true. Rewriting the prompt to lean the other way papered over it.

This one names the technique and asks whether offering *that, now* would be
wrong — concrete, checkable, and answerable from four turns of transcript.
Someone describing their sister's panic attacks is not being offered a breathing
exercise for themselves, and that is visible.

It runs **after** the draw, for cost: `MIN_CHARGE_MILLICREDITS` bills a whole
credit per call, so a per-turn classifier would empty a free-tier account in
twenty turns. Because reaching the veto spends a slot from the day's budget —
vetoed or not — paid calls per person per day are bounded by `maxOffersPerDay`
rather than by traffic.

### Delivery is the server's

The card is written into the UI stream by `apps/web/app/api/chat/route.ts`,
before the model's stream is merged.

It used to be a tool the model was told to call, and it could simply not call
it — tracked on every turn as `complied: false`. Under a threshold gate that was
a quality annoyance. Under a randomized policy it is a measurement leak: an
action the system chose and logged a probability for, which then never reached
the person, corrupts every estimate of what that action does.

**This does not change who starts a session.** The card is an offer;
`POST /api/chat/sessions` is still the only thing that opens one.

## 3. The reward

Accrued over 48 hours or 20 main-thread turns, whichever closes first, by
`/api/cron/reward-accrual`.

```
R =  0.35 · started
  +  0.25 · completed
  +  0.30 · clamp(relief / 10)          ← PracticeRating, pre − post
  +  0.10 · clamp(−Δ vulnerability)     ← the free proxy
  −  0.15 · dismissed
  −  burden(dosage)                     ← quadratic, charged only to an offer
```

**Every term is observable when we stayed quiet.** That is the property making
this a JITAI reward rather than an engagement metric. A conversion rate is only
defined on turns where an offer was made, so it can compare one offer against
another but never offering against silence — which is the decision actually
being made on every turn. Practice counts however it happened; the proximity
term is computed whatever the action was; `dismissed` is simply false.

If a proposed new term cannot be observed on the null arm, it does not belong
in the reward.

**Missing is not zero.** An unmeasured component contributes 0 *and* is named in
`unmeasured`, so "distress didn't move" stays distinguishable from "we never got
a closing reading".

**The proximity term is a proxy, and has a kill condition**: correlate it
against measured `relief` on the decisions that have both, and if the
correlation is null, remove the term rather than reweighting it. A proxy nobody
checks is how a system ends up optimising something adjacent to what it meant.

## 4. What gets recorded

| Table | Holds |
|---|---|
| `DecisionPoint` | One row per turn — availability, state, action, **propensity**, veto, reward |
| `DecisionCandidate` | The action set, with each arm's feature vector |
| `InterventionOffer` | Delivery and outcome; the query embedding on a 30-day clock |
| `PolicyVersion` | Parameters, provenance, OPE estimate, status |
| `PolicyConfig` / `RetrievalConfig` | Safety and cost; retrieval quality |

Four invariants are `CHECK` constraints rather than conventions — see the db
rule file. Each is a mistake that would otherwise be silent.

## 5. Three kinds of setting, owned three ways

This is the shape the old single policy row got wrong, and it is worth stating
plainly:

- **Retrieval quality** has a ground truth — 53 labelled cases — so
  `minMatchSimilarity` is swept nightly within guardrails. Sweeping a bar
  against labelled data is ordinary supervised tuning.
- **Safety and cost** have no numeric optimum. How many times a day it is
  acceptable to interrupt someone is a decision. Migration-only, except
  `learningEnabled`, which is a switch because a bad policy must be stoppable in
  the time it takes to click.
- **Preferences** are neither, and are not configured at all. Which technique
  suits which moment is learned from what happened afterwards.

The row these replaced mixed two auto-tuned floats in with six knobs only a
deploy could move — and the two halves answered questions of completely
different kinds.

## 6. What is not built yet

Honest about the boundary:

- **Nothing trains a policy.** The active version is a hand-specified
  uninformative prior — deliberately not a reconstruction of the thresholds this
  replaced, since reproducing them would spend the cold start confirming the
  behaviour being replaced. `learningEnabled` is off.
- **No off-policy evaluation.** The propensities that make it possible are being
  recorded from day one, which is the part that cannot be added retroactively.
- **No simulator.** Reward weights are a considered first guess. They are the
  thing a simulator exists to correct, and until one exists they should be read
  as a hypothesis rather than a calibration.
- **The `opportunity` family has no cues yet.** The column and the query are
  there; the authoring is not, so that proximity reads as unmeasured — which is
  the honest value for an index with none.
