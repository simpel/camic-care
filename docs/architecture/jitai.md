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

It is applied in two stages, and the reason is a defect the simulator caught. A
flat clip across every arm gives the null arm one share of the floor and the
offer arms `n - 1` between them, so the probability of offering *something* is
at least `(n - 1) × floor` — 0.55 on a turn with a full candidate list, which
means a policy that had learned to stay quiet could not act on it. The premise
of the whole reward design is that silence is an action with a reward; a sampler
that cannot choose it makes that premise unreachable. So offer-versus-quiet gets
the bounds, and the offer block's mass is then divided among the offer arms
under the same bounds conditionally.

**And exploration is scaled, because an offer is not free.**
`PolicyConfig.explorationTemper` multiplies the posterior spread the draw is
taken from. Textbook Thompson sampling uses all of it, which is right when an
action costs nothing; here `maxOffersPerDay` is 2, so a slot spent on an arm the
policy did not prefer is a slot the best moment later that day cannot use, and
the cost of exploring is the value of the *forgone* offer rather than of the
mediocre one taken. The simulator measured it: fitted parameters worth about
three standard errors of welfare over staying quiet, giving back all of it when
served at full spread. Tempering is not a step toward argmax — the clip is
downstream and is what keeps every arm observable, so even at zero the null arm
keeps its floor. What it removes is the exploration nobody budgeted for.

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

**The proximity term is a proxy, and its kill condition runs nightly.**
Correlate it against measured `relief` on the decisions carrying both, and if
the correlation is null, remove the term rather than reweighting it — a proxy
uncorrelated with its target is a different quantity, and a small coefficient
on a different quantity is still an instruction to optimise something adjacent
to what was meant. That is not a task anybody has to remember:
`correlateProxy` runs inside every training run, the verdict is stamped on the
run, and `/admin/decisions` shows the newest one. It reports `insufficient`
until 120 paired decisions exist, which will take months — relief needs a
session rated at both ends and the proximity difference needs measurable turns
on both sides of the window, and the intersection is a small fraction of
decisions.

It does not act on a failing verdict. Removing a term is a `REWARD_WEIGHTS`
version bump and a deploy, because rows already scored under the version in
service have to keep meaning what they meant to the policy trained on them.

The raw readings behind both measured terms are stored on `rewardComponents`
as `measurements`, unweighted and unclamped, precisely so this check does not
have to recover them by dividing a stored contribution by a weight and undoing
a clamp — arithmetic that changes meaning the day a weight version moves, on
exactly the rows a validation would want to compare across versions.

## 4. What gets recorded

| Table | Holds |
|---|---|
| `DecisionPoint` | One row per turn — availability, state, action, **propensity**, veto, reward |
| `DecisionCandidate` | The action set, with each arm's feature vector |
| `InterventionOffer` | Delivery and outcome; the query embedding on a 30-day clock |
| `PolicyVersion` | Parameters, provenance, OPE estimate, status |
| `PolicyTrainingRun` | One nightly attempt: rows, people, both estimates, the margin, and why it promoted or did not |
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
  the time it takes to click. Migration-only is not the same as arbitrary:
  `explorationTemper` lives here and its value came from the simulator, because
  what exploration *costs* is measurable even where what interruption costs is
  not.
- **Preferences** are neither, and are not configured at all. Which technique
  suits which moment is learned from what happened afterwards.

The row these replaced mixed two auto-tuned floats in with six knobs only a
deploy could move — and the two halves answered questions of completely
different kinds.

## 6. How a policy is learned

Nightly, `/api/cron/policy-training` at 05:15 — after the reward accrual at
04:45, because a decision without a settled reward is invisible to training.

**The fit.** Conjugate Bayesian linear regression over the feature vector of
the arm that was drawn (`bayes.ts`). Closed form, so there is no learning rate,
no epoch count, and no run that quietly produces different weights than
yesterday's on the same data. The posterior mean is what the policy prefers;
the per-feature spread is how much it explores. A ridge prior is what lets a
feature that never varied — `isGeneric` before the generic arm has ever been
drawn — resolve to "no idea" rather than leaving the matrix singular, and a
floor on the estimated noise stops a tidy-looking early fit from claiming
certainty and switching exploration off.

**The action is the arm drawn, not the offer delivered.** A vetoed decision
drew a technique and delivered nothing. Scoring the delivered action would make
its probability unidentifiable: the probability of delivering nothing includes
every arm the veto would have blocked, and the veto only ever ran on the one
that came up. The check is deterministic given state and arm and sits
downstream of the choice, so it belongs to the environment — and a vetoed row
stays informative, because drawing that arm there spent a slot and delivered
nothing, and the reward says so.

**The estimate.** Cross-fitted doubly-robust off-policy evaluation (`ope.ts`).
Doubly robust because the two honest alternatives fail in opposite directions —
inverse propensity scoring is unbiased with exploding variance, a fitted reward
model is stable and wrong by however wrong it is — and DR is consistent if
either is right. Cross-fitted because the candidate policy and the reward model
are both fitted from the rows the estimate is computed on, and an in-sample
estimate would credit them for fitting their own noise, with the bias running
toward promoting.

**Folds are split by person**, and the standard error is clustered the same
way. Two decisions from one conversation are not independent draws, and a model
that has seen someone's other turns predicts their held-out ones too well.
Clustering closes that leak and makes the error bar describe hundreds of people
rather than thousands of correlated turns.

**The margin is a paired contrast.** Both policies are scored on the same rows,
so their estimates are strongly correlated and the shared variation cancels in
the difference. Adding the two standard errors in quadrature would inflate the
error bar on the one quantity the rule reads — and a promotion rule that can
never fire is a learner that never learns.

### The refusals, in order

`decide.ts`, pure and unit-tested. Hard blocks first, the margin next, and the
switch last:

| Refusal | Why it is separate from the others |
|---|---|
| No estimate | Too few usable decisions to fit and hold any out. |
| Version mismatch | A coefficient means nothing against a vector of a different shape. |
| Below `minTrainingRows` | The operator's evidence floor. |
| Fewer than 20 people | The floor `minTrainingRows` cannot express — a thousand rows from six people clears that one comfortably, and the error bar is made of between-person variation. |
| Effective sample size under a tenth of the rows | The candidate wants to act in ways the logged policy rarely did, so the reweighting rests on a handful of rows whatever the count says. |
| No error bar | A standard error of zero means no between-person variation was observed, not that the difference is certain. |
| Inside the margin | Serving it would be acting on noise. |
| `learningEnabled` off | **Read last on purpose.** "Cleared 2.4 standard errors but learning is off" tells an operator there is a decision waiting for them; a run that short-circuits on the switch tells them nothing. |

A run is recorded either way, and the database refuses a non-promoting row with
no reason — the question this table exists to answer is why the policy has not
moved, and an absence cannot answer it. The promotion and that row are one
transaction, because both orders of two separate writes lose something
unrecoverable.

**Stopping it** takes one of two clicks, and they answer different questions.
`learningEnabled: false` freezes promotion without changing what is being
served. `/admin/operations` → "Revert policy version" puts the previous version
back, marking the current one `reverted` rather than `retired` — a human
stopping something and something being superseded are different facts, and only
one is a reason to distrust the next candidate that looks like it. The active
policy is read per turn, so a revert lands on the next turn with no cache to
wait out.

## 7. What is not built yet

Honest about the boundary:

- **`learningEnabled` is off.** The active version is a hand-specified
  uninformative prior — deliberately not a reconstruction of the thresholds this
  replaced, since reproducing them would spend the cold start confirming the
  behaviour being replaced. Training runs, evaluates and records what it would
  have done; nothing it produces reaches anyone until the switch is on.
- **The reward's `unmeasured` list is recorded and the learner does not read
  it.** `computeReward` is careful to distinguish "distress did not move" from
  "no closing reading was taken", and names the second in `unmeasured` — but
  `assembleTrainingRows` reads only the scalar total, so from the model's point
  of view a session that helped and went unrated scores identically to one that
  did not help. The simulator found the cost: deleting the relief term
  altogether scored no worse than keeping it, because relief is measured on
  little over half of completed sessions and a zero-for-missing dilutes it into
  noise. Fixing it properly means the reward stops being one scalar — a
  measurement-weighted fit, or a separate model for the relief channel — which
  is a modelling change rather than a weight change.
- **Reward weights are still a considered first guess.** The simulator's weight
  sweep runs and reports, but at one learning run per candidate the spread
  between candidates includes the run-to-run variation of the whole loop, so
  nothing it has found yet clears that. What it *has* established is that the
  benefit terms are not decorative and that the burden term's magnitude is
  entangled with `maxOffersPerDay` — `dosage` is normalised against the daily
  ceiling, so at a ceiling of 2 the term saturates after two offers.
- **Full pooling only.** One model for everybody, no per-person random effects.
  At hundreds of decisions a day that is the right call, and the clustered
  standard errors are the part of a mixed-effects treatment that actually
  matters for the promotion decision. Worth revisiting when there is enough data
  per person to estimate anything about them individually.
- **The `opportunity` family has no cues yet.** The column and the query are
  there; the authoring is not, so that proximity reads as unmeasured — which is
  the honest value for an index with none.

## 8. How any of this is checked

Every piece is unit-tested against numbers. None of that answers the question
the subsystem turns on — *does maximising this reward actually help anybody?* —
and production cannot answer it either, because a system whose learner is off
produces no evidence about its learner, and the counterfactuals involved (what a
refused candidate would have done, what different weights would have bought) are
not observable from logged data at any sample size.

So the whole loop runs against a scripted world in `evals/src/policy/`, with two
scales kept deliberately separate: **welfare**, the world's own accounting of
what happened to the person, which nothing in the product can observe, and
**reward**, `computeReward` over the proxies it can. The claim it gates is that
a learned policy beats always-offer, never-offer and uniform-random on welfare —
and pointedly *not* that it beats the threshold gate this replaced, since that
would only establish the gate was badly tuned and would make today's behaviour a
target.

It imports `@repo/ai/jitai/policy`, so the availability check, the sampler, the
accrual, the estimator and the promotion rule are the ones that ship rather than
copies. `evals/README.md` has the full description, including what it has
already found and where the world is a caricature.
