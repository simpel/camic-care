import { prisma } from "../index";
import type { OfferOutcome, ProactiveTier, SuggestionPolicy } from "../index";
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

export type RecordOfferInput = {
  userId: string;
  threadId: string;
  turnId?: string;
  topicBoundaryAt?: Date | null;
  proactive: boolean;
  filters?: Record<string, unknown>;
  queryEmbedding?: number[];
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
 * The query **embedding** is stored, never the query text. That's enough to
 * cluster near-misses into "these four keep coming up together at 0.31 and
 * always get dismissed", which is what turns a miss into a cue worth writing,
 * without keeping a record of what anyone typed. It's nulled on a retention
 * clock by `/api/cron/offer-retention` — see
 * docs/decisions/technique-offer-privacy.md.
 */
export async function recordTechniqueOffer(input: RecordOfferInput): Promise<string | null> {
  try {
    const profileId = await resolveProfileId(input.userId);
    const ranked = [...input.candidates].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    const offer = await prisma.techniqueOffer.create({
      data: {
        profileId,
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

    if (input.queryEmbedding) {
      // Separate statement because the column is `Unsupported("vector(1536)")`
      // and has no Prisma-native write path.
      await prisma.$executeRawUnsafe(
        `UPDATE "technique_offer" SET "queryEmbedding" = $1::vector WHERE "id" = $2`,
        `[${input.queryEmbedding.join(",")}]`,
        offer.id,
      );
    }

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
 * Resolves an offer once the person acts on it, and flags which candidate they
 * picked.
 *
 * `wasChosen` on the candidate is what makes `matchedCueId` pay off: a cue with
 * many matches and no chosen candidates is a cue that attracts the wrong
 * traffic, and can be deleted on evidence.
 */
export async function resolveTechniqueOffer(input: {
  offerId: string;
  outcome: OfferOutcome;
  techniqueId?: string;
  startedThreadId?: string;
}): Promise<void> {
  try {
    await prisma.$transaction([
      prisma.techniqueOffer.update({
        where: { id: input.offerId },
        data: {
          outcome: input.outcome,
          startedThreadId: input.startedThreadId,
          respondedAt: new Date(),
        },
      }),
      ...(input.techniqueId
        ? [
            prisma.techniqueOfferCandidate.updateMany({
              where: { offerId: input.offerId, techniqueId: input.techniqueId },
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
 * Window hysteresis (`suggestionAlreadyOfferedInWindow`) only suppresses a
 * second offer inside one topic window. On its own that's not enough once the
 * gate runs low: the same technique would be offered five times in a week, each
 * time in a technically fresh window. Derived from `TechniqueOffer` rather than
 * tracked as new state, the same stance the in-window check takes.
 *
 * Only *declined* offers count. Something they started and found useful is a
 * reasonable thing to suggest again; something they ignored or dismissed twice
 * is not.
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

/** How many offers have already been made in this topic window — the policy's
 * `maxOffersPerWindow` ceiling. A null boundary means the thread is still on its
 * first topic, in which case the window is the whole thread. */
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
