import type { CheckinTag } from "@repo/db";
import { computeEarlyWarning, computeTagCorrelations } from "@repo/ai/insights";

export type DetectedPattern =
  | { kind: "early_warning" }
  | { kind: "tag_correlation"; tag: CheckinTag; avgRating: number; checkinCount: number };

/** A tag needs at least this many check-ins carrying it before its average
 * is trustworthy enough to found an invite on — the same "don't generalize
 * from one bad day" floor `computeTagCorrelations`'s own consumers (the
 * patterns insight card) apply before treating a correlation as
 * meaningful. */
const MIN_CHECKINS_FOR_TAG = 3;

/** How far below the overall window average (1-10 scale) a tag's own
 * average must sit before it's "worse enough" to name in an invite — the
 * same magnitude as `EARLY_WARNING_DROP_THRESHOLD` in
 * packages/ai/src/insights/patterns.ts, so both detectors agree on what a
 * one-point difference means on this scale. */
const TAG_BELOW_AVERAGE_THRESHOLD = 1;

function average(ratings: number[]): number | null {
  if (ratings.length === 0) return null;
  return ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
}

/**
 * Cron-local detection *policy* for the session-invites cron — deciding
 * *whether a pattern is strong enough to invite someone into a session*,
 * as distinct from the shared insight computation in @repo/ai/insights
 * (`computeEarlyWarning` / `computeTagCorrelations`), which this wraps
 * rather than reimplements. Per docs/decisions/checkin-vs-session.md, a
 * pattern the check-ins themselves produced is the only thing allowed to
 * *ask* for a session — this function is where that rule gets enforced in
 * code.
 *
 * Precedence mirrors what `getOpeningInsightsLines` already uses
 * (packages/ai/src/chat/opening.ts): an *active* early warning outranks
 * everything else and is returned alone — it's the strongest, most
 * actionable signal the check-ins can produce, and pairing it with a
 * second reason would dilute it.
 *
 * Failing that, falls back to the worst (lowest-average) check-in tag, but
 * only when it clears two bars: at least `MIN_CHECKINS_FOR_TAG` check-ins
 * carry it, and its average sits at least `TAG_BELOW_AVERAGE_THRESHOLD`
 * below the overall window average — a tag that's merely typical for this
 * user isn't singled out just for being the lowest of several similar
 * ones.
 *
 * Returns `null` when neither detector clears its bar — "not enough
 * signal yet" is a first-class outcome the cron treats as "not eligible",
 * never a reason to guess.
 */
export function detectPattern(
  checkins: { rating: number; tags: CheckinTag[]; createdAt: Date }[],
): DetectedPattern | null {
  const earlyWarning = computeEarlyWarning(checkins);
  if (earlyWarning?.active) {
    return { kind: "early_warning" };
  }

  const overallAvg = average(checkins.map((c) => c.rating));
  if (overallAvg === null) return null;

  const tagCorrelations = computeTagCorrelations(checkins);
  const eligible = tagCorrelations.filter(
    (t) =>
      t.checkinCount >= MIN_CHECKINS_FOR_TAG &&
      overallAvg - t.avgRating >= TAG_BELOW_AVERAGE_THRESHOLD,
  );
  if (eligible.length === 0) return null;

  const worst = eligible.reduce((worstSoFar, candidate) =>
    candidate.avgRating < worstSoFar.avgRating ? candidate : worstSoFar,
  );

  return {
    kind: "tag_correlation",
    tag: worst.tag,
    avgRating: worst.avgRating,
    checkinCount: worst.checkinCount,
  };
}
