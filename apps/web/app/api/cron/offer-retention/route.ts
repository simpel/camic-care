import { NextResponse } from "next/server";
import { purgeDecisionState, purgeOfferEmbeddings, sweepStaleOffers } from "@repo/db/queries";

/**
 * Three daily jobs over the decision layer's tables, all about keeping them
 * honest — two retention clocks and one denominator.
 *
 * 1. **Purge query embeddings past their retention window.** The offer row
 *    stores the embedding of the search query, never its text, so a content gap
 *    can be found by clustering near-misses without keeping a record of what
 *    anyone typed. That is a real reduction in what's retained, but it is not
 *    anonymisation — there is published work on approximate text recovery from
 *    embeddings — so the vector is treated as pseudonymous user content on a
 *    clock. Nulling it leaves the analytics rows (scores, cues, outcomes)
 *    intact, which is the part with lasting value. See
 *    docs/decisions/technique-offer-privacy.md. The delivery-sentence
 *    embedding is on the same clock and nulled by the same statement.
 *
 * 2. **Clear decision state vectors past ninety days.** A decision keeps its
 *    action, its propensity and its reward indefinitely — those are numbers
 *    about the system's own behaviour. The state vector is a dozen scalars
 *    derived from what somebody typed, which is a weaker claim to indefinite
 *    retention than the single float the previous table's exemption rested on,
 *    so it gets its own clock. Training reads a recent window, so this costs
 *    the learner nothing. See docs/decisions/decision-point-privacy.md.
 *
 * 3. **Resolve offers nobody ever answered.** An offer stays `pending` until
 *    the person acts on it, and most never get acted on. Left alone, `pending`
 *    would slowly become the largest bucket and every conversion rate computed
 *    over the table would be wrong in the flattering direction — "only 3%
 *    dismissed" reads very differently from "62% ignored". Sweeping them to
 *    `ignored` is what makes the denominator mean something.
 */
export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no auth
  // required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // One clock for all three, passed in rather than read per function: a run
  // that straddled midnight would otherwise apply two different cutoffs and
  // leave a day's worth of rows in an inconsistent state.
  const now = new Date();

  const [purgedEmbeddings, purgedState, sweptOffers] = await Promise.all([
    purgeOfferEmbeddings(now),
    purgeDecisionState(now),
    sweepStaleOffers(now),
  ]);

  console.log(
    `[cron/offer-retention] done purgedEmbeddings=${purgedEmbeddings} ` +
      `purgedState=${purgedState} sweptOffers=${sweptOffers}`,
  );

  return NextResponse.json({ purgedEmbeddings, purgedState, sweptOffers });
}
