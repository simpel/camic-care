import { prisma } from "../index";
import type {
  OfferOutcome,
  ProactiveTier,
  SuggestionPolicy,
  SuggestionPolicyAdjustment,
} from "../index";
import { resolveProfileId } from "./profile";

/**
 * Reads and writes for `TechniqueOffer` — the record of what was actually
 * offered, from which cue, and what the person did about it.
 *
 * This is the half of the retrieval rework that can't be retrofitted: skip it
 * and the data is simply never collected. `TechniqueSearchEvent`, which this
 * replaces, stored `hadResults` and `topScore`, had one writer and no readers,
 * so the miss rate was visible and its cause never was.
 */

/** The single `SuggestionPolicy` row. Callers in @repo/ai cache this (see
 * `suggestion-policy-cache.ts`) rather than reading it per turn.
 *
 * Falls back to creating the row if it's somehow absent — the migration and
 * `seedSuggestionPolicy` both insert it, but the suggestion gate reading
 * `null` and silently never firing would be a much worse failure than one
 * extra insert. */
export async function getSuggestionPolicy(): Promise<SuggestionPolicy> {
  const existing = await prisma.suggestionPolicy.findUnique({ where: { id: "default" } });
  if (existing) return existing;
  return prisma.suggestionPolicy.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
}

export type UpdateSuggestionPolicyInput = Partial<{
  minProximity: number;
  minQualifyingTurns: number;
  minMatchSimilarity: number;
  maxResults: number;
  maxOffersPerWindow: number;
  reofferCooldownDays: number;
  proactiveTierFloor: ProactiveTier;
  useUnreviewedCues: boolean;
}>;

/** Applies an admin edit and bumps `version`. The bump is what makes a
 * before/after comparison on `SuggestionGateEvent` a filter on a version rather
 * than a guess at which day the change landed. */
export async function updateSuggestionPolicy(
  input: UpdateSuggestionPolicyInput,
  updatedBy?: string,
): Promise<SuggestionPolicy> {
  return prisma.suggestionPolicy.update({
    where: { id: "default" },
    data: { ...input, updatedBy, version: { increment: 1 } },
  });
}

/**
 * Newest-first calibration history — what `/api/cron/retrieval-calibration`
 * wrote for every field it decided on, applied or not. `/admin/suggestions`'
 * calibration history panel reads this directly rather than re-deriving
 * anything: unlike the recommendation shown on a `RetrievalEvalRun` (computed
 * on read, since the scoring logic can change), an adjustment row is what
 * actually happened, and that has to stay exactly what was written.
 */
export async function listSuggestionPolicyAdjustments(
  limit = 25,
): Promise<SuggestionPolicyAdjustment[]> {
  return prisma.suggestionPolicyAdjustment.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

/**
 * Every applied adjustment from whichever calibration run most recently
 * changed the policy — the group `/admin/operations`' "Revert last
 * calibration" reads and reverts together.
 *
 * Grouped by `runId` rather than reverting one row at a time: both bars from
 * one run are written in a single `updateSuggestionPolicy` call (see
 * `/api/cron/retrieval-calibration`'s doc comment — that function bumps
 * `version`, and two saves in one run would trip `/admin/suggestions`' "policy
 * changed mid-period" alert), so undoing that run means writing both back in
 * one call too. Returns `[]` when nothing has ever been applied — there is
 * nothing to revert to, not an error.
 */
export async function lastAppliedSuggestionPolicyCalibration(): Promise<
  SuggestionPolicyAdjustment[]
> {
  const latest = await prisma.suggestionPolicyAdjustment.findFirst({
    where: { applied: true },
    orderBy: { createdAt: "desc" },
  });
  if (!latest) return [];
  if (!latest.runId) return [latest];
  return prisma.suggestionPolicyAdjustment.findMany({
    where: { runId: latest.runId, applied: true },
  });
}

export type RecordOfferInput = {
  /** The caller's already-resolved `Profile.id`. Passed in rather than
   * resolved from a `userId` here: this runs inside `techniques_search`'s
   * `execute`, on the critical path of the card, and `executeChatTurn` has
   * already resolved the profile at the top of the turn — the same reason
   * `run-llm`'s wrappers take one. */
  profileId: string;
  threadId: string;
  turnId?: string;
  topicBoundaryAt?: Date | null;
  proactive: boolean;
  filters?: Record<string, unknown>;
  candidates: {
    techniqueId: string;
    score: number | null;
    matchedCueId: string | null;
  }[];
};

/**
 * Writes an offer and its candidates, returning the offer id so the card can
 * carry it back when someone taps through.
 *
 * Called from the tool's `execute` rather than from the turn's `onFinish`, so
 * the row exists even if the turn later fails — it just stays `pending` until
 * the retention sweep marks it `ignored`. Losing the odd offer to a failed turn
 * would bias every conversion rate computed over this table.
 *
 * **One round-trip, and it is the only one the card waits on.** This used to be
 * three awaited in sequence — a `resolveProfileId`, this create, and the raw
 * `UPDATE` for the vector column — so the tool result, and therefore the card,
 * sat behind an analytics write. The profile now arrives already resolved
 * (`RecordOfferInput.profileId`) and the vector write moved to
 * `attachOfferQueryEmbedding` below, which the caller runs inside `defer`. This
 * create stays inline because the offer id it returns is what the card posts
 * back to resolve the offer, and there is no way to mint a matching `cuid()`
 * client-side: Prisma generates it in the client and exports no generator, and
 * inventing a differently-shaped id for one table's primary key is worse than
 * one awaited insert.
 *
 * The query **embedding** is stored, never the query text. That's enough to
 * cluster near-misses into "these four keep coming up together at 0.31 and
 * always get dismissed", which is what turns a miss into a cue worth writing,
 * without keeping a record of what anyone typed. It's nulled on a retention
 * clock by `/api/cron/offer-retention` — see
 * docs/decisions/technique-offer-privacy.md.
 */
export async function recordTechniqueOffer(input: RecordOfferInput): Promise<string | null> {
  try {
    const ranked = [...input.candidates].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    const offer = await prisma.techniqueOffer.create({
      data: {
        profileId: input.profileId,
        threadId: input.threadId,
        turnId: input.turnId,
        topicBoundaryAt: input.topicBoundaryAt ?? null,
        proactive: input.proactive,
        filters: input.filters ? (input.filters as object) : undefined,
        topScore: ranked[0]?.score ?? null,
        candidateCount: ranked.length,
        candidates: {
          create: ranked.map((candidate, index) => ({
            techniqueId: candidate.techniqueId,
            rank: index + 1,
            score: candidate.score ?? 0,
            matchedCueId: candidate.matchedCueId,
          })),
        },
      },
      select: { id: true },
    });

    return offer.id;
  } catch (err) {
    // Best-effort, like every other observability write on the chat path: a
    // logging failure must never cost the person their reply. The cost of
    // failing here is one missing row in an analytics table.
    console.error("[db] failed to record technique offer", err);
    return null;
  }
}

/**
 * Attaches the query vector to an offer already written by
 * `recordTechniqueOffer`.
 *
 * Its own statement — and its own function — because the column is
 * `Unsupported("vector(1536)")` and has no Prisma-native write path, so it
 * cannot ride along in the create. Split out so the caller can run it inside
 * `defer` (Next's `after()`): nothing in the tool result depends on it, and it
 * is pure analytics, so it has no business sitting between the search and the
 * card. Best-effort for the same reason every other write on this path is.
 */
export async function attachOfferQueryEmbedding(
  offerId: string,
  queryEmbedding: number[],
): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "technique_offer" SET "queryEmbedding" = $1::vector WHERE "id" = $2`,
      `[${queryEmbedding.join(",")}]`,
      offerId,
    );
  } catch (err) {
    console.error("[db] failed to attach the offer query embedding", err);
  }
}

/**
 * Resolves an offer once the person acts on it — a tap that starts a session
 * (`started` / `started_generic`) or a tap that turns it down (`dismissed`) —
 * and flags which candidate they picked.
 *
 * `wasChosen` on the candidate is what makes `matchedCueId` pay off: a cue with
 * many matches and no chosen candidates is a cue that attracts the wrong
 * traffic, and can be deleted on evidence.
 *
 * Ownership is enforced here rather than at each route, the same shape of IDOR
 * guard `markTopicBoundary` uses: an offer id arrives from the browser on a
 * card the user could have edited, and the routes that resolve one have no
 * other write to hang the check off. Scoped through the `Profile` relation so
 * it costs no extra round-trip, and expressed as `updateMany` so somebody
 * else's offer id resolves nothing instead of throwing — there is nothing for
 * the caller to do about it either way.
 */
export async function resolveTechniqueOffer(input: {
  offerId: string;
  outcome: OfferOutcome;
  /** The acting user, so the update can only ever touch their own offers.
   * Optional only so an internal, non-request caller (a sweep, a backfill) can
   * omit it; anything reached from a route must pass it. */
  userId?: string;
  techniqueId?: string;
  startedThreadId?: string;
}): Promise<void> {
  const owner = input.userId ? { profile: { users: { some: { id: input.userId } } } } : {};
  try {
    await prisma.$transaction([
      prisma.techniqueOffer.updateMany({
        where: { id: input.offerId, ...owner },
        data: {
          outcome: input.outcome,
          startedThreadId: input.startedThreadId,
          respondedAt: new Date(),
        },
      }),
      ...(input.techniqueId
        ? [
            prisma.techniqueOfferCandidate.updateMany({
              // Scoped through the offer as well, not just by `offerId`: the
              // two statements share a transaction but not a where-clause, and
              // a candidate flagged `wasChosen` on someone else's offer would
              // be exactly the write the guard above just refused.
              where: {
                offerId: input.offerId,
                techniqueId: input.techniqueId,
                ...(input.userId ? { offer: owner } : {}),
              },
              data: { wasChosen: true },
            }),
          ]
        : []),
    ]);
  } catch (err) {
    console.error("[db] failed to resolve technique offer", err);
  }
}

/**
 * Techniques this person has already been offered inside the cooldown window,
 * so the same one isn't offered repeatedly.
 *
 * Window hysteresis (`offersInTopicWindow`) only suppresses a second offer
 * inside one topic window. On its own that's not enough once the gate runs low:
 * the same technique would be offered five times in a week, each time in a
 * technically fresh window. Derived from `TechniqueOffer` rather than tracked
 * as new state, the same stance the in-window check takes.
 *
 * Only *declined* offers count. Something they started and found useful is a
 * reasonable thing to suggest again; something they ignored or dismissed twice
 * is not. `dismissed` arrives from the card's own "Not for me" control
 * (`POST /api/chat/offers/dismiss`); `ignored` from `sweepStaleOffers`.
 *
 * Fed to `searchTechniques`' `excludeTechniqueIds` for **proactive searches
 * only** (`execute.ts`) — someone who explicitly asks for the technique they
 * ignored last week must still be able to find it.
 */
export async function recentlyDeclinedTechniqueIds(
  userId: string,
  cooldownDays: number,
): Promise<string[]> {
  if (cooldownDays <= 0) return [];
  const profileId = await resolveProfileId(userId);
  const since = new Date(Date.now() - cooldownDays * 24 * 60 * 60 * 1000);

  const rows = await prisma.techniqueOfferCandidate.findMany({
    where: {
      wasChosen: false,
      offer: {
        profileId,
        createdAt: { gte: since },
        outcome: { in: ["dismissed", "ignored"] },
      },
      // Only what was actually put in front of them. A rank-9 candidate on a
      // card showing three is not something they declined.
      rank: { lte: 3 },
    },
    select: { techniqueId: true },
    distinct: ["techniqueId"],
  });

  return rows.map((row) => row.techniqueId);
}

/**
 * How many **proactive** offers have already been made in this topic window.
 *
 * The single source of truth for one-offer-per-topic hysteresis: the gate reads
 * it before layer 3 both as "have we already offered here" and as the policy's
 * `maxOffersPerWindow` ceiling. It used to share that job with
 * `suggestionAlreadyOfferedInWindow`, which scanned the window's stored
 * assistant parts for a resolved `tool-techniques_search` — two mechanisms
 * inferring one fact, and `TechniqueOffer.proactive` records that fact
 * outright.
 *
 * `proactive: true` is the substantive half of the change. Counting every offer
 * meant someone who typed "what could I try for this?" spent the window's
 * budget on their own request and got no unprompted offer for the rest of the
 * topic — asking for help cost them the system's ability to offer it. A
 * requested search is answered by the model on the spot and gated by nothing;
 * only the gate's own offers are rationed, so only they are counted.
 *
 * A null boundary means the thread is still on its first topic, in which case
 * the window is the whole thread.
 */
export async function offersInTopicWindow(
  userId: string,
  threadId: string,
  topicBoundaryAt: Date | null,
): Promise<number> {
  const profileId = await resolveProfileId(userId);
  return prisma.techniqueOffer.count({
    where: {
      profileId,
      threadId,
      proactive: true,
      ...(topicBoundaryAt ? { createdAt: { gte: topicBoundaryAt } } : {}),
    },
  });
}

/**
 * Proximities already measured for earlier user turns in this topic window,
 * oldest first, read back off the gate's own event log.
 *
 * The alternative was re-embedding every window turn on every turn. That is
 * affordable — a whole ten-turn window costs about a hundred-thousandth of a
 * dollar — but it is ten Gateway round-trips on the critical path of someone's
 * reply, to recompute numbers already written down. One indexed read is better.
 *
 * A gate event is written best-effort inside `defer`, so a turn whose write
 * failed simply leaves a hole here; `computeWindowSignalScore` excludes absent
 * turns from its denominator rather than counting them as failures, which is
 * what keeps that hole harmless. Rows from before the semantic gate have a null
 * `turnProximity` and are filtered out for the same reason — they were scored
 * against a word list and never had one.
 */
export async function windowTurnProximities(
  threadId: string,
  topicBoundaryAt: Date | null,
): Promise<number[]> {
  const rows = await prisma.suggestionGateEvent.findMany({
    where: {
      threadId,
      turnProximity: { not: null },
      ...(topicBoundaryAt ? { createdAt: { gte: topicBoundaryAt } } : {}),
    },
    select: { turnProximity: true },
    orderBy: { createdAt: "asc" },
  });

  return rows.flatMap((row) => (row.turnProximity === null ? [] : [row.turnProximity]));
}

/** How long an offer's query embedding is kept. Long enough for a content-gap
 * review to have real volume behind it, short enough that the window of
 * user-derived data on hand stays bounded. */
export const OFFER_EMBEDDING_RETENTION_DAYS = 30;

/** How long an unanswered offer waits before it counts as ignored. Comfortably
 * past any plausible "I'll come back to that later" — an offer nobody has
 * touched in a week was not going to be touched. */
const OFFER_PENDING_SWEEP_DAYS = 7;

/**
 * Nulls the query embedding on offers past the retention window, keeping the
 * rest of the row.
 *
 * Deliberately not a row delete: the scores, matched cues and outcomes are the
 * durable value and carry no user-derived content, while the vector is the only
 * part that does. Deleting whole rows would throw away the conversion history
 * that makes the cue-performance view possible in order to remove something a
 * targeted UPDATE removes on its own.
 */
export async function purgeOfferQueryEmbeddings(): Promise<number> {
  const cutoff = new Date(Date.now() - OFFER_EMBEDDING_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  return prisma.$executeRaw`
    UPDATE "technique_offer"
    SET "queryEmbedding" = NULL
    WHERE "queryEmbedding" IS NOT NULL AND "createdAt" < ${cutoff}
  `;
}

/**
 * Moves long-unanswered offers from `pending` to `ignored`.
 *
 * Without this, `pending` becomes the largest bucket in the table and every
 * conversion rate computed over it is wrong in the flattering direction. An
 * ignored offer is a real outcome and the commonest one — it needs to be
 * counted as such rather than sitting in a state that reads as "not yet
 * decided" forever.
 */
export async function sweepStaleOffers(): Promise<number> {
  const cutoff = new Date(Date.now() - OFFER_PENDING_SWEEP_DAYS * 24 * 60 * 60 * 1000);
  const result = await prisma.techniqueOffer.updateMany({
    where: { outcome: "pending", createdAt: { lt: cutoff } },
    data: { outcome: "ignored" },
  });
  return result.count;
}
