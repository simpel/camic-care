import { NextResponse } from "next/server";
import { purgeOfferQueryEmbeddings, sweepStaleOffers } from "@repo/db/queries";

/**
 * Two daily jobs over `TechniqueOffer`, both about keeping the table honest.
 *
 * 1. **Purge query embeddings past their retention window.** The offer row
 *    stores the embedding of the search query, never its text, so a content gap
 *    can be found by clustering near-misses without keeping a record of what
 *    anyone typed. That is a real reduction in what's retained, but it is not
 *    anonymisation — there is published work on approximate text recovery from
 *    embeddings — so the vector is treated as pseudonymous user content on a
 *    clock. Nulling it leaves the analytics rows (scores, cues, outcomes)
 *    intact, which is the part with lasting value. See
 *    docs/decisions/technique-offer-privacy.md.
 *
 * 2. **Resolve offers nobody ever answered.** An offer stays `pending` until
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

  const [purgedEmbeddings, sweptOffers] = await Promise.all([
    purgeOfferQueryEmbeddings(),
    sweepStaleOffers(),
  ]);

  console.log(
    `[cron/offer-retention] done purgedEmbeddings=${purgedEmbeddings} sweptOffers=${sweptOffers}`,
  );

  return NextResponse.json({ purgedEmbeddings, sweptOffers });
}
