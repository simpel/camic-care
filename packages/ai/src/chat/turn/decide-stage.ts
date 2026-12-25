import "server-only";
import {
  attachOfferQueryEmbedding,
  decisionExistsForTurn,
  getActivePolicy,
  recentlyDeclinedTechniqueIds,
  recordDecision,
} from "@repo/db/queries";
import { getDecisionConfigCached } from "../../decision-config-cache";
import { decideIntervention, type DecisionOutcome } from "../../jitai";
import type { Defer } from "../../run-llm";
import type { TranscriptMessage } from "../../summaries";

/**
 * The decision stage of a chat turn: decide, record, and hand back the card.
 *
 * Its own module because it is the one part of a turn whose behaviour anybody
 * will want to test on its own.
 */

/** What the server puts on screen: one technique, because the policy draws a
 * single arm. */
export type OfferCardPayload = {
  offerId: string | null;
  technique: {
    slug: string;
    name: string;
    tagline: string | null;
    description: string;
    bestForSummary: string | null;
    durationMinutesMin: number;
    durationMinutesMax: number;
    imageUrl: string | null;
  };
};

export type DecisionStageResult = {
  outcome: DecisionOutcome;
  decisionPointId: string | null;
  /** Present only when something was actually delivered. */
  card: OfferCardPayload | null;
};

export type DecisionStageInput = {
  userId: string;
  profileId: string;
  threadId: string;
  turnId: string;
  turnText: string;
  windowMessages: TranscriptMessage[];
  isUserTurn: boolean;
  crisisSignal: boolean;
  canUseLlm: boolean;
  intakeOpen: boolean;
  turnsInTopic: number;
  topicBoundaryAt: Date | null;
  defer?: Defer;
};

/**
 * Runs the stage. Never throws: a decision that cannot be made or recorded
 * costs an offer, never the reply. That is the same posture the analytics
 * writes it replaces took, for a stronger reason — the person is waiting on a
 * conversation, not on our bookkeeping.
 */
export async function runDecisionStage(
  input: DecisionStageInput,
): Promise<DecisionStageResult> {
  const empty: DecisionStageResult = {
    outcome: {
      available: false,
      unavailableReason: "policy_unavailable",
      featureSpecVersion: 0,
      state: null,
      topScore: null,
      candidates: [],
      candidateFeatures: new Map(),
      action: "none",
      techniqueId: null,
      offered: null,
      propensity: null,
      propensities: null,
      explored: false,
      policyVersionId: null,
      vetoed: false,
      vetoReason: null,
      queryEmbedding: null,
    },
    decisionPointId: null,
    card: null,
  };

  try {
    // Config, active policy and the duplicate check together — none depends on
    // another, and all three are needed before the first embedding. The config
    // read is a cached in-process lookup on all but the first turn a minute.
    const [config, activePolicy, alreadyDecided] = await Promise.all([
      getDecisionConfigCached().catch((err: unknown) => {
        console.error("[chat] decision config unavailable — this turn decides nothing", err);
        return null;
      }),
      getActivePolicy().catch((err: unknown) => {
        console.error("[chat] active policy unavailable", err);
        return null;
      }),
      decisionExistsForTurn(input.turnId).catch(() => false),
    ]);

    // The cooldown window comes from the config, so this read follows it
    // rather than racing it. Fails open: a cooldown that cannot be read should
    // not cost someone an offer, and the tier floor and the appropriateness
    // check still bound what can happen.
    const declined = config
      ? await recentlyDeclinedTechniqueIds(
          input.userId,
          config.policy.reofferCooldownDays,
        ).catch((err: unknown) => {
          console.error("[chat] re-offer cooldown unavailable", err);
          return [] as string[];
        })
      : [];

    const outcome = await decideIntervention({
      userId: input.userId,
      profileId: input.profileId,
      threadId: input.threadId,
      turnId: input.turnId,
      turnText: input.turnText,
      windowMessages: input.windowMessages,
      isUserTurn: input.isUserTurn,
      alreadyDecided,
      crisisSignal: input.crisisSignal,
      canUseLlm: input.canUseLlm,
      // No opt-out surface exists yet. Wired as a parameter rather than
      // omitted, so adding the preference is a one-line change at this call
      // site instead of a new concept in the decision layer.
      optedOut: false,
      intakeOpen: input.intakeOpen,
      turnsInTopic: input.turnsInTopic,
      topicBoundaryAt: input.topicBoundaryAt,
      policyConfig: config?.policy ?? null,
      retrievalConfig: config?.retrieval ?? null,
      activePolicy,
      excludeTechniqueIds: declined,
      defer: input.defer,
    });

    // Recorded whatever happened, including the unavailable turns. Those rows
    // are the comparison group — their absence is what made the telemetry this
    // replaces unable to say whether an offer helped.
    const recorded = await recordDecision({
      profileId: input.profileId,
      threadId: input.threadId,
      turnId: input.turnId,
      available: outcome.available,
      unavailableReason: outcome.unavailableReason,
      featureSpecVersion: outcome.featureSpecVersion,
      state: outcome.state ?? null,
      topScore: outcome.topScore,
      action: outcome.action,
      techniqueId: outcome.techniqueId,
      propensity: outcome.propensity,
      propensities: outcome.propensities ?? null,
      explored: outcome.explored,
      policyVersionId: outcome.policyVersionId,
      vetoed: outcome.vetoed,
      vetoReason: outcome.vetoReason,
      candidates: outcome.candidates.map((candidate) => ({
        techniqueId: candidate.id,
        score: candidate.score ?? 0,
        matchedCueId: candidate.matchedCueId,
        features: outcome.candidateFeatures.get(candidate.id) ?? [],
      })),
      offer: outcome.action === "none" ? null : {},
    });

    // Deferred: the card must not wait on a write nobody is looking at.
    if (recorded.offerId && outcome.queryEmbedding) {
      const offerId = recorded.offerId;
      const embedding = outcome.queryEmbedding;
      const attach = () =>
        attachOfferQueryEmbedding(offerId, embedding).catch((err: unknown) => {
          console.error("[chat] failed to attach offer query embedding", err);
        });
      if (input.defer) input.defer(attach);
      else void attach();
    }

    const card: OfferCardPayload | null =
      outcome.action === "none" || !outcome.offered
        ? null
        : {
            offerId: recorded.offerId,
            technique: {
              slug: outcome.offered.slug,
              name: outcome.offered.name,
              tagline: outcome.offered.tagline,
              description: outcome.offered.description,
              bestForSummary: outcome.offered.bestForSummary,
              durationMinutesMin: outcome.offered.durationMinutesMin,
              durationMinutesMax: outcome.offered.durationMinutesMax,
              imageUrl: outcome.offered.imageUrl,
            },
          };

    return { outcome, decisionPointId: recorded.id, card };
  } catch (err) {
    console.error("[chat] decision stage failed", err);
    return empty;
  }
}
