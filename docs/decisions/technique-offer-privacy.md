# TechniqueOffer keeps a profile link and a query embedding

## The reversal this records

`TechniqueSearchEvent`, which `TechniqueOffer` replaces, was deliberately built
to know as little as possible. Its schema comment argued the case at length: no
query text, because a technique search is often a paraphrase of exactly the
personal disclosure the "never log free-text content" rule protects, and no
`profileId` either, because the point was aggregate content-gap signal rather
than per-user analytics.

`TechniqueOffer` takes the opposite posture on both counts. It is per-profile,
and it stores an embedding of the query. That is a real widening of what's
retained about a vulnerable moment, so it needs a written reason rather than a
schema comment that reads as though nothing changed.

## Why the profile link

Two things the low suggestion threshold depends on are impossible without it.

**Cross-window cooldown.** In-window hysteresis suppresses a second offer inside
one topic window, and that was sufficient while the gate needed two qualifying
turns to fire. At one qualifying turn it isn't: the same technique would be
offered five times in a week, each time in a technically fresh window, and the
person would reasonably conclude the app wasn't listening. Knowing "we already
offered you this and you ignored it" requires knowing who "you" is.

**Offer-to-start conversion.** Whether an offer was useful is only answerable by
observing what the person did with it. Aggregate counts can say a card was drawn;
only a per-profile record can say the same person was shown radical acceptance
three times and started none of them.

Both are about *not* pestering someone. The profile link is what makes restraint
possible, which is a slightly awkward but genuine argument for holding more data
rather than less.

## Why the embedding, and why it is not "anonymous"

`TechniqueSearchEvent` recorded that a search missed. It could never record what
it missed *about*, so a rising zero-result rate was visible and unactionable in
the same breath. That is the gap `queryEmbedding` closes: near-misses can be
clustered — "these four techniques keep coming up together at 0.31 and always get
dismissed" — which turns a miss into a specific cue worth writing.

The alternative that keeps the benefit and costs more privacy is storing the
redacted query text. That was considered and rejected: it would mean maintaining
a table of what people typed while struggling, and `redactPii` removes
identifiers rather than making a sentence about someone's life not about their
life.

**The embedding is not a privacy-neutral substitute for the text.** It is not
human-readable, and it cannot be shown to anyone or searched by keyword, which is
a real reduction. But there is published work on approximate text recovery from
sentence embeddings, so treating a vector as anonymous because it looks like
numbers would be wrong. It is handled as pseudonymous user content:

- Nulled by `/api/cron/offer-retention` after
  `OFFER_EMBEDDING_RETENTION_DAYS` (30). The column is set to NULL rather than
  the row deleted, because the scores, matched cues and outcomes carry no
  user-derived content and are the part with lasting analytical value.
- Never rendered. No admin surface displays it or anything derived from it beyond
  cluster membership.
- Never sent to a model. It is the *output* of an embedding call, not an input to
  a completion.

## What is deliberately still not stored

- **The query text.** Not in any form, redacted or otherwise.
- **The reply.** Unchanged from `LlmUsage`'s stance: token counts, never bodies.
- **Anything on `SuggestionGateEvent`.** That table records the gate's numeric
  inputs — turn counts, persistence, and the two proximity scores — and no
  message content, which is why it can be kept indefinitely while offers cannot.

  This claim was re-examined when the gate became semantic. `peakProximity` and
  `turnProximity` are derived from what someone typed, which the old
  persistence/diversity counts were too, but by way of an embedding rather than a
  regex — so the question is fair to ask. The answer is that each is a **single
  float**: one cosine similarity between a turn and its nearest cue. It supports
  no inversion, no clustering, and no re-identification, because there is nothing
  in it to invert — unlike the 1536-dimensional `queryEmbedding` on
  `TechniqueOffer`, which is exactly why that one is on a retention clock and
  these are not. Two turns scoring 0.34 are indistinguishable, and 0.34 says only
  "somewhat near this catalogue".

  What would change the answer: storing the *vector* here, storing which cue was
  nearest per turn (that pair starts to describe content), or storing enough
  per-turn scores against a known cue set to fingerprint a turn. None of those
  are stored, and adding any of them should bring this table under the same
  retention rule as `queryEmbedding` rather than being waved through as "more
  numbers".

## If this needs revisiting

The load-bearing claim is that clustering embeddings is worth a bounded window of
pseudonymous data. If the cue-performance view in `/admin/cues` turns out to
answer the content-gap question well enough on its own — matched counts and start
rates per cue, all of which are derived from `TechniqueOfferCandidate` and carry
no user content — then `queryEmbedding` has lost its justification and should be
dropped rather than kept because it is already there. That is the specific thing
to check after this has real traffic behind it.
