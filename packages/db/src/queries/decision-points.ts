import { Prisma, prisma } from "../index";
import type { DecisionAction, OfferOutcome, UnavailableReason } from "../index";
import { resolveProfileId } from "./profile";

/**
 * Reads and writes for the decision layer's spine.
 *
 * One row per main-thread turn that reached the layer, including every turn
 * where nothing was offered. Those rows are the comparison group — their
 * absence is precisely what made the telemetry this replaces unable to say
 * whether an offer helped — so this module never has a "only record the
 * interesting ones" path.
 */

/** What a decision needs recorded about the moment it was made. */
export type RecordDecisionInput = {
  profileId: string;
  threadId: string;
  turnId: string;

  available: boolean;
  unavailableReason?: UnavailableReason | null;

  featureSpecVersion: number;
  /** Scalars only. See `DecisionPoint.state` in schema.prisma for why, and for
   * the retention clock that follows from it. */
  state?: Prisma.InputJsonValue | null;

  topScore?: number | null;

  action: DecisionAction;
  /** The technique offered, or the one a veto blocked. */
  techniqueId?: string | null;
  /** Probability of the arm that was drawn. Required on an available decision
   * and forbidden on an unavailable one — the database enforces the pair, so
   * getting this wrong is a write error rather than a silent hole in the
   * evidence. */
  propensity?: number | null;
  propensities?: Prisma.InputJsonValue | null;
  explored?: boolean;
  policyVersionId?: string | null;

  vetoed?: boolean;
  vetoReason?: string | null;

  /** The action set this decision was made over, best first. Recorded even
   * when the chosen action was to stay quiet: the arms not taken are what a
   * different policy would be evaluated against. */
  candidates?: {
    techniqueId: string;
    score: number;
    matchedCueId?: string | null;
    /** This arm's feature vector as scored at decision time. */
    features: Prisma.InputJsonValue;
  }[];

  /** Present when an offer was actually delivered. */
  offer?: {
    /** The embedding of the turn the offer answered — never its text. */
    queryEmbedding?: number[] | null;
  } | null;
};

export type RecordedDecision = {
  id: string;
  offerId: string | null;
};

/**
 * Writes a decision, its action set, and — when one was delivered — its offer.
 *
 * One transaction, because a decision without its action set is unusable for
 * evaluation and an offer without its decision has nothing explaining why it
 * was made. `queryEmbedding` is attached separately by
 * `attachOfferQueryEmbedding` (Prisma has no vector scalar), and that write is
 * the caller's to defer.
 *
 * Deliberately **not** best-effort, unlike the analytics writes this replaces.
 * A missing offer row cost a conversion-rate data point; a missing decision row
 * costs the propensity, which is the one thing that cannot be reconstructed
 * and without which the turn is invisible to every estimator. The caller still
 * decides what to do about a failure — see `execute.ts`, which logs and
 * continues, because a person's reply must not depend on our bookkeeping.
 */
export async function recordDecision(
  input: RecordDecisionInput,
): Promise<RecordedDecision> {
  const candidates = input.candidates ?? [];

  const decision = await prisma.decisionPoint.create({
    data: {
      profileId: input.profileId,
      threadId: input.threadId,
      turnId: input.turnId,
      available: input.available,
      unavailableReason: input.unavailableReason ?? null,
      featureSpecVersion: input.featureSpecVersion,
      state: input.state ?? undefined,
      topScore: input.topScore ?? null,
      candidateCount: candidates.length,
      action: input.action,
      techniqueId: input.techniqueId ?? null,
      propensity: input.propensity ?? null,
      propensities: input.propensities ?? undefined,
      explored: input.explored ?? false,
      policyVersionId: input.policyVersionId ?? null,
      vetoed: input.vetoed ?? false,
      vetoReason: input.vetoReason ?? null,
      candidates: {
        create: candidates.map((candidate, index) => ({
          techniqueId: candidate.techniqueId,
          rank: index + 1,
          score: candidate.score,
          matchedCueId: candidate.matchedCueId ?? null,
          features: candidate.features,
          // The arm that was taken, so "which of the options did we pick" stays
          // answerable without re-deriving it from the action.
          wasChosen:
            input.action === "offer_technique" &&
            candidate.techniqueId === input.techniqueId,
        })),
      },
      ...(input.offer
        ? { offer: { create: { profileId: input.profileId } } }
        : {}),
    },
    select: { id: true, offer: { select: { id: true } } },
  });

  return { id: decision.id, offerId: decision.offer?.id ?? null };
}

/** A decision as the state assembler reads it back. */
export type RecentDecision = {
  id: string;
  threadId: string;
  createdAt: Date;
  available: boolean;
  action: DecisionAction;
  vetoed: boolean;
  state: Prisma.JsonValue | null;
  /** What became of the offer, when there was one. */
  offerOutcome: OfferOutcome | null;
};

/** How far back the state assembler looks. Bounded rather than time-windowed
 * because every consumer of it slices differently — the topic window by
 * boundary, the daily budget by midnight, the dosage by an exponential decay —
 * and one bounded read serves all of them. Forty turns comfortably covers a
 * day's conversation at any plausible pace. */
export const RECENT_DECISIONS_LIMIT = 40;

/**
 * The profile's most recent decisions, newest first — the single history read
 * behind every derived tailoring variable.
 *
 * One query rather than four. The window's peak proximity, how many turns since
 * the last offer, the day's spent budget, the exponentially-weighted dosage and
 * the historical accept rate are all slices of the same rows, and deriving them
 * in pure code keeps that arithmetic unit-testable without a database. The
 * predecessor read the window's proximities with its own query against its own
 * table, and separately counted offers with another — two mechanisms inferring
 * one fact, which is how they came to disagree about how long a window was.
 */
export async function recentDecisions(
  profileId: string,
  limit: number = RECENT_DECISIONS_LIMIT,
): Promise<RecentDecision[]> {
  const rows = await prisma.decisionPoint.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, RECENT_DECISIONS_LIMIT),
    select: {
      id: true,
      threadId: true,
      createdAt: true,
      available: true,
      action: true,
      vetoed: true,
      state: true,
      offer: { select: { outcome: true } },
    },
  });
  return rows.map(({ offer, ...row }) => ({ ...row, offerOutcome: offer?.outcome ?? null }));
}

/** Whether this turn has already been decided. Guards the unique constraint on
 * `turnId` so a retried turn reports a duplicate rather than throwing a
 * constraint error from inside the write. */
export async function decisionExistsForTurn(turnId: string): Promise<boolean> {
  const existing = await prisma.decisionPoint.findUnique({
    where: { turnId },
    select: { id: true },
  });
  return existing !== null;
}

/**
 * How long a decision's outcome window stays open.
 *
 * Two bounds, whichever closes first. Forty-eight hours matches the window the
 * effectiveness insight already uses, so a technique's effect is measured over
 * the same span in both places. The turn cap exists because a busy day can
 * carry the conversation well past the point where a later reward is plausibly
 * attributable to this decision — twenty main-thread turns is already a long
 * way from the moment in question.
 */
export const REWARD_WINDOW_MS = 48 * 60 * 60 * 1000;
export const REWARD_WINDOW_TURNS = 20;

/** A decision whose window has closed, with everything the reward needs. */
export type MaturableDecision = {
  id: string;
  profileId: string;
  threadId: string;
  createdAt: Date;
  action: DecisionAction;
  techniqueId: string | null;
  state: Prisma.JsonValue | null;
  featureSpecVersion: number;
  offerOutcome: OfferOutcome | null;
  /** The session an accepted offer opened, so its ratings and completion can
   * be read. */
  startedThreadId: string | null;
};

/**
 * Decisions still pending whose window has closed, oldest first.
 *
 * Oldest first so a backlog drains in the order it accumulated, and bounded so
 * one run cannot be unbounded work. A row whose window is still open is left
 * alone rather than scored early: a reward read at ten minutes mostly measures
 * how fast someone taps.
 */
export async function listMaturableDecisions(
  now: Date,
  limit: number,
): Promise<MaturableDecision[]> {
  const rows = await prisma.decisionPoint.findMany({
    where: {
      rewardStatus: "pending",
      createdAt: { lte: new Date(now.getTime() - REWARD_WINDOW_MS) },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: {
      id: true,
      profileId: true,
      threadId: true,
      createdAt: true,
      action: true,
      techniqueId: true,
      state: true,
      featureSpecVersion: true,
      offer: { select: { outcome: true, startedThreadId: true } },
    },
  });
  return rows.map(({ offer, ...row }) => ({
    ...row,
    offerOutcome: offer?.outcome ?? null,
    startedThreadId: offer?.startedThreadId ?? null,
  }));
}

/** Records a matured reward. `void` is for a decision whose outcome cannot be
 * trusted — kept rather than deleted so the exclusion itself is countable. */
export async function settleDecisionReward(input: {
  decisionPointId: string;
  status: "mature" | "void";
  reward?: number | null;
  rewardVersion?: number | null;
  components?: Prisma.InputJsonValue | null;
  at: Date;
}): Promise<void> {
  await prisma.decisionPoint.update({
    where: { id: input.decisionPointId },
    data: {
      rewardStatus: input.status,
      reward: input.reward ?? null,
      rewardVersion: input.rewardVersion ?? null,
      rewardComponents: input.components ?? undefined,
      maturedAt: input.at,
    },
  });
}

/**
 * How long a decision keeps its state vector.
 *
 * Ninety days, then nulled — see docs/decisions/decision-point-privacy.md. The
 * action, the propensity and the reward are kept indefinitely: those are
 * numbers about the system's own behaviour. The state vector is a dozen
 * scalars derived from what someone typed, which is a weaker claim to
 * indefinite retention than the single float the previous table's exemption
 * rested on.
 *
 * Training reads a recent window, so this costs the learner nothing.
 */
export const DECISION_STATE_RETENTION_DAYS = 90;

/** Nulls the state vector on decisions past the retention window, keeping the
 * row. Returns how many were cleared. */
export async function purgeDecisionState(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - DECISION_STATE_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  // `Prisma.DbNull`, not `null`: for a nullable Json column Prisma reserves
  // plain `null` for the JSON value `null` and needs the sentinel to mean SQL
  // NULL. Storing JSON `null` here would leave a row that still has a state —
  // one that reads as an empty measurement rather than as a cleared one.
  const { count } = await prisma.decisionPoint.updateMany({
    where: { createdAt: { lt: cutoff }, state: { not: Prisma.DbNull } },
    data: { state: Prisma.DbNull },
  });
  return count;
}

/** Techniques a person has declined or ignored recently, for the re-offer
 * cooldown.
 *
 * Reads the *candidate* rows rather than the chosen arm, and only the top few:
 * something that was shown near the top of a card and passed over is what the
 * cooldown is about. A technique buried at rank 9 was never really offered.
 *
 * A hard exclusion rather than a penalty, and only ever applied to a proactive
 * retrieval — if someone explicitly asks for the very technique they ignored
 * last week, they must still find it.
 */
export async function recentlyDeclinedTechniqueIds(
  userId: string,
  cooldownDays: number,
): Promise<string[]> {
  if (cooldownDays <= 0) return [];
  const profileId = await resolveProfileId(userId);
  const since = new Date(Date.now() - cooldownDays * 24 * 60 * 60 * 1000);

  const rows = await prisma.decisionCandidate.findMany({
    where: {
      wasChosen: false,
      rank: { lte: 3 },
      decisionPoint: {
        profileId,
        createdAt: { gte: since },
        offer: { outcome: { in: ["dismissed", "ignored"] } },
      },
    },
    distinct: ["techniqueId"],
    select: { techniqueId: true },
  });
  return rows.map((row) => row.techniqueId);
}
