# What a decision point keeps, and for how long

Extends `technique-offer-privacy.md`, which should be read first — this
decision is a direct consequence of the exit condition that record names.

## The question

The decision layer records one row per main-thread turn. Each carries a state
vector: roughly a dozen numbers derived from what somebody typed, plus counts
and clock features derived from their history with the app.

The record on offer privacy exempted the previous per-turn telemetry from any
retention clock, and was explicit about why:

> each proximity is a single float — no inversion, no clustering, no
> re-identification

and equally explicit about what would revoke that exemption: storing the
vector, storing which cue was nearest per turn, or storing **enough per-turn
scores against a known cue set to fingerprint a turn**.

A dozen scalars is not obviously any of those three. It is also not obviously a
single float. So the exemption does not clearly carry over, and the honest
answer is that this sits in between.

## What was decided

**`DecisionPoint.state` carries a 90-day clock.** The retention cron nulls the
column and keeps the row.

**Everything else on the row is kept indefinitely**: the action, the
propensity, whether it explored, the veto verdict, the reward and its
components. Those are numbers about the system's own behaviour rather than
about a person's turn — "we offered Paced Breathing with probability 0.41 and it
earned 0.62" describes us.

**Nothing content-shaped goes into the state vector at all.** No embeddings, no
cue ids, no text, no per-cue score list. That constraint is in the schema
comment, the rule file, and the zod schema, because it is what keeps this a
judgement call about scalars rather than a clear failure. If a future feature
wants a cue id or a vector in there, this decision has to be reopened rather
than extended.

## Why 90 days rather than 30

The 30-day clock on an offer's query embedding is set by what reads it: the
near-miss clustering that decides which cues to write. Matching the two would
mean nothing, because nothing about the state vector is read by that analysis.

The state vector is read by exactly one thing — policy training — and training
wants recent behaviour anyway. A model fitted on six-month-old decisions is
fitted on a product that no longer exists: the catalogue has changed, the
prompt has changed, the feature spec may have changed. So the retention window
and the useful training window point the same way, and 90 days is comfortably
more than the latter needs.

That alignment is the argument. A clock that costs the learner nothing is a
clock nobody has an incentive to quietly extend.

## Why the row survives its state

Deleting the row instead would be worse in two directions.

It would corrupt the record: the count of decisions taken, the exploration
rate, and the per-arm reward means are all facts about what the system did,
and a table that silently loses a quarter of them every quarter reports
confidently on a subset without saying so.

And it would make the exclusions invisible. A decision whose state has been
cleared cannot be re-featurised, so accrual marks it `void` rather than scoring
it — and a `void` row you can count is the difference between "training used
8,000 of 11,000 decisions, here is why" and a number nobody can check.

## What would change this answer

- Putting a vector, a cue id, or any text into `state` — that is the case the
  offer-privacy record already ruled on, and the answer there was a 30-day
  clock and a documented refusal to call an embedding anonymous.
- Training genuinely needing a longer window. Then the choice is explicit
  (extend the clock, with a reason) rather than incidental.
- The state vector growing to the point where it is a behavioural fingerprint
  in its own right. Twelve mixed scalars is not; a hundred might be, and nobody
  should discover that by accident. Adding features is a
  `FEATURE_SPEC_VERSION` bump, which is a good moment to re-read this.
