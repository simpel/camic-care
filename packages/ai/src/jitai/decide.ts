import "server-only";
import type { PolicyConfig, ProactiveTier, UnavailableReason } from "@repo/db";
import {
  allowedTiers,
  recentDecisions,
  retrieveCandidates,
  type RecentDecision,
  type TechniqueSearchPolicy,
  type TechniqueSearchResult,
} from "@repo/db/queries";
import type { Defer } from "../run-llm";
import { embedQuery } from "../technique-embedding";
import { redactPii } from "../redact";
import type { TranscriptMessage } from "../summaries";
import { checkAvailability } from "./availability";
import { buildFeatures, FEATURE_COUNT, type Action, type ActionTechnique } from "./features";
import { assembleState, FEATURE_SPEC_VERSION, type DecisionState } from "./state";
import { sampleAction, uninformativePrior, type ArmInput, type Rng } from "./thompson";
import { checkAppropriateness } from "./veto";

/**
 * One decision, start to finish.
 *
 * The order is the design. Availability first, because those are the questions
 * no amount of learning may override and the cheapest to answer. Then one
 * catalogue read that returns both the action set and how near the turn came to
 * anything offerable. Then the state, then the draw — and only then, on a turn
 * where something is actually about to be offered, the one paid call.
 *
 * Nothing here decides *whether the moment is right*: that is what the policy
 * is for, and turning it back into a predicate is precisely the mistake this
 * replaces. The predecessor's `minProximity` was a hard cut on a continuous
 * signal, so the system never saw what happened below its own bar and could
 * never learn whether the bar was set correctly.
 */

/** Action ids, used as arm identifiers in the sampled distribution and stored
 * on the decision. Technique arms use the technique's own id. */
export const NONE_ARM = "none";
export const GENERIC_ARM = "generic";

export type DecisionOutcome = {
  available: boolean;
  unavailableReason: UnavailableReason | null;
  featureSpecVersion: number;
  state: DecisionState | null;
  topScore: number | null;
  /** The ranked action set, best first — recorded whatever was chosen, because
   * the arms not taken are what a different policy would be evaluated
   * against. */
  candidates: TechniqueSearchResult[];
  /** The features scored for each technique arm, keyed by technique id. Stored
   * so off-policy replay stays exact after the catalogue moves. */
  candidateFeatures: Map<string, number[]>;

  action: "none" | "offer_technique" | "offer_generic";
  /** The technique offered, or the one the check blocked. */
  techniqueId: string | null;
  /** The offered technique in full, for the card the server renders. */
  offered: TechniqueSearchResult | null;
  propensity: number | null;
  propensities: { action: string; techniqueId: string | null; p: number }[] | null;
  explored: boolean;
  policyVersionId: string | null;
  vetoed: boolean;
  vetoReason: string | null;
  /** The turn embedding, so the caller can attach it to the offer without
   * embedding twice. */
  queryEmbedding: number[] | null;
};

export type DecideInterventionInput = {
  userId: string;
  profileId: string;
  threadId: string;
  turnId: string;

  /** The turn's text. Used to embed and to measure length; never stored, and
   * redacted before it reaches the Gateway. */
  turnText: string;
  /** Recent turns for the appropriateness check. Already redacted by
   * `buildTranscript` at the leaf when it runs. */
  windowMessages: TranscriptMessage[];

  isSessionThread: boolean;
  isUserTurn: boolean;
  alreadyDecided: boolean;
  crisisSignal: boolean;
  canUseLlm: boolean;
  optedOut: boolean;
  intakeOpen: boolean;
  turnsInTopic: number;
  topicBoundaryAt: Date | null;

  /** Null when the config could not be read — the turn then fails closed. */
  policyConfig: PolicyConfig | null;
  retrievalConfig: {
    minMatchSimilarity: number;
    maxResults: number;
    useUnreviewedCues: boolean;
  } | null;
  /** The policy in service. Null is treated the same as an unreadable config:
   * there is nothing to decide with, and inventing a default would either offer
   * on no evidence or silently disable the feature. */
  activePolicy: {
    id: string;
    params: unknown;
  } | null;

  /** Techniques on re-offer cooldown, excluded from the action set. */
  excludeTechniqueIds?: string[];
  /** How many times this person has practised each technique, keyed by id — a
   * familiarity feature. Absent ids count as zero. */
  practiceCounts?: Map<string, number>;
  /** Techniques they have been offered and passed over, for the
   * previously-declined feature. */
  declinedTechniqueIds?: ReadonlySet<string>;

  defer?: Defer;
  /** Injected so tests are deterministic. */
  rng?: Rng;
  now?: Date;
};

function unavailable(reason: UnavailableReason): DecisionOutcome {
  return {
    available: false,
    unavailableReason: reason,
    featureSpecVersion: FEATURE_SPEC_VERSION,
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
  };
}

/** A policy's stored parameters, read defensively: a row written by a
 * different build must degrade to the prior rather than throw on a hot path. */
function readParams(params: unknown): { mean: number[]; stddev: number[] } {
  const prior = uninformativePrior(FEATURE_COUNT);
  if (typeof params !== "object" || params === null) return prior;
  const { mean, stddev } = params as { mean?: unknown; stddev?: unknown };
  if (!Array.isArray(mean) || !Array.isArray(stddev)) return prior;
  if (mean.length !== FEATURE_COUNT || stddev.length !== FEATURE_COUNT) return prior;
  if (!mean.every((v) => typeof v === "number") || !stddev.every((v) => typeof v === "number")) {
    return prior;
  }
  return { mean: mean as number[], stddev: stddev as number[] };
}

/** The facets an arm is scored on, narrowed from a search result. */
function toActionTechnique(
  candidate: TechniqueSearchResult,
  input: DecideInterventionInput,
): ActionTechnique {
  return {
    score: candidate.score ?? 0,
    effort: candidate.effort as ActionTechnique["effort"],
    durationMinutesMin: candidate.durationMinutesMin,
    intensityMin: candidate.intensityMin,
    intensityMax: candidate.intensityMax,
    proactiveTier: candidate.proactiveTier as ActionTechnique["proactiveTier"],
    timesPracticed: input.practiceCounts?.get(candidate.id) ?? 0,
    previouslyDeclined: input.declinedTechniqueIds?.has(candidate.id) ?? false,
  };
}

/** A `freely` arm fails open on an unavailable check, anything above it fails
 * closed — the tier is exactly the statement of how much judgement surfacing
 * this needs. */
function failsOpen(tier: ProactiveTier): boolean {
  return tier === "freely";
}

export async function decideIntervention(
  input: DecideInterventionInput,
): Promise<DecisionOutcome> {
  const now = input.now ?? new Date();
  const rng = input.rng ?? Math.random;

  // ── Availability ────────────────────────────────────────────────────────
  // Before any read, any embedding, any model call. A session thread or a
  // crisis turn costs one comparison.
  const cheapCheck = checkAvailability({
    isSessionThread: input.isSessionThread,
    isUserTurn: input.isUserTurn,
    alreadyDecided: input.alreadyDecided,
    crisisSignal: input.crisisSignal,
    canUseLlm: input.canUseLlm,
    optedOut: input.optedOut,
    config: input.policyConfig,
    // The budget checks need history; run them below once it is loaded. Passing
    // an empty list here would let a spent budget through, so the same function
    // is called twice — cheap, and it keeps every availability rule in one
    // place rather than splitting them across two call sites.
    priorDecisions: [],
    now,
  });
  if (!cheapCheck.available) return unavailable(cheapCheck.reason);

  const policyConfig = input.policyConfig;
  const retrievalConfig = input.retrievalConfig;
  if (!policyConfig || !retrievalConfig || !input.activePolicy) {
    return unavailable("policy_unavailable");
  }

  // ── History, then the rest of availability ──────────────────────────────
  let priorDecisions: RecentDecision[] = [];
  try {
    priorDecisions = await recentDecisions(input.profileId);
  } catch (err) {
    // Fails open on the history read, deliberately. Without it the budget and
    // spacing checks cannot be enforced, so this could equally fail closed —
    // but a database blip should not silently stop the feature, and the tier
    // floor plus the appropriateness check still bound what can happen.
    console.error("[jitai] failed to read recent decisions", err);
  }

  const budgetCheck = checkAvailability({
    isSessionThread: false,
    isUserTurn: true,
    alreadyDecided: false,
    crisisSignal: false,
    canUseLlm: true,
    optedOut: false,
    config: policyConfig,
    priorDecisions,
    now,
  });
  if (!budgetCheck.available) return unavailable(budgetCheck.reason);

  // ── One catalogue read ──────────────────────────────────────────────────
  const searchPolicy: TechniqueSearchPolicy = {
    minMatchSimilarity: retrievalConfig.minMatchSimilarity,
    maxResults: retrievalConfig.maxResults,
    useUnreviewedCues: retrievalConfig.useUnreviewedCues,
    proactiveTierFloor: policyConfig.proactiveTierFloor,
  };
  // Held to the tier floor, because this retrieval is unprompted by
  // construction — every decision this module makes is. That is what lets the
  // policy act on thin signal without trauma-processing work ever surfacing.
  const tiers = allowedTiers({ proactive: true, policy: searchPolicy });

  const text = input.turnText.trim();
  let candidates: TechniqueSearchResult[] = [];
  let proximity: { vulnerability: number | null; opportunity: number | null } = {
    vulnerability: null,
    opportunity: null,
  };
  let queryEmbedding: number[] | null = null;

  if (text) {
    try {
      // Redacted before it leaves the process. The same boundary the
      // transcript builder observes — this is a Gateway call over raw turn
      // text, so it gets the same scrub.
      queryEmbedding = await embedQuery(redactPii(text));
      const retrieved = await retrieveCandidates({
        queryEmbedding,
        policy: searchPolicy,
        tiers,
        excludeTechniqueIds: input.excludeTechniqueIds,
      });
      candidates = retrieved.candidates;
      proximity = retrieved.proximity;
    } catch (err) {
      // Null proximity, not zero: an absent measurement must never read as
      // "maximally irrelevant". The decision still happens — the generic offer
      // and the null arm remain, and the state records that the catalogue said
      // nothing rather than that it said no.
      console.error("[jitai] retrieval failed", err);
    }
  }

  const topScore = candidates[0]?.score ?? null;

  // ── State ───────────────────────────────────────────────────────────────
  const state = assembleState({
    proximity,
    topScore,
    candidateCount: candidates.length,
    turnLength: text.length,
    turnsInTopic: input.turnsInTopic,
    intakeOpen: input.intakeOpen,
    priorDecisions,
    threadId: input.threadId,
    topicBoundaryAt: input.topicBoundaryAt,
    dosageHalfLifeTurns: policyConfig.dosageHalfLifeTurns,
    maxOffersPerDay: policyConfig.maxOffersPerDay,
    now,
  });

  // ── The action set ──────────────────────────────────────────────────────
  // Always at least two arms. The generic offer is always available — it is
  // what the card has always shown alongside its matches — and staying quiet is
  // always an option, which is the whole point of modelling it as an arm.
  const arms: ArmInput[] = [];
  const actions = new Map<string, Action>();

  const noneAction: Action = { kind: "none" };
  actions.set(NONE_ARM, noneAction);
  arms.push({ id: NONE_ARM, features: buildFeatures({ state, action: noneAction }) });

  const genericAction: Action = { kind: "offer_generic" };
  actions.set(GENERIC_ARM, genericAction);
  arms.push({ id: GENERIC_ARM, features: buildFeatures({ state, action: genericAction }) });

  const candidateFeatures = new Map<string, number[]>();
  for (const candidate of candidates) {
    const action: Action = {
      kind: "offer_technique",
      technique: toActionTechnique(candidate, input),
    };
    const features = buildFeatures({ state, action });
    actions.set(candidate.id, action);
    candidateFeatures.set(candidate.id, features);
    arms.push({ id: candidate.id, features });
  }

  // ── The draw ────────────────────────────────────────────────────────────
  const params = readParams(input.activePolicy.params);
  const sampled = sampleAction(
    arms,
    {
      mean: params.mean,
      stddev: params.stddev,
      propensityFloor: policyConfig.propensityFloor,
      propensityCeiling: policyConfig.propensityCeiling,
    },
    rng,
  );

  const propensities = sampled.distribution.map((entry) => ({
    action:
      entry.id === NONE_ARM
        ? "none"
        : entry.id === GENERIC_ARM
          ? "offer_generic"
          : "offer_technique",
    techniqueId: entry.id === NONE_ARM || entry.id === GENERIC_ARM ? null : entry.id,
    p: entry.p,
  }));

  const base = {
    available: true as const,
    unavailableReason: null,
    featureSpecVersion: FEATURE_SPEC_VERSION,
    state,
    topScore,
    candidates,
    candidateFeatures,
    propensity: sampled.propensity,
    propensities,
    explored: sampled.explored,
    policyVersionId: input.activePolicy.id,
    queryEmbedding,
  };

  if (sampled.chosenId === NONE_ARM) {
    return {
      ...base,
      action: "none",
      techniqueId: null,
      offered: null,
      vetoed: false,
      vetoReason: null,
    };
  }

  // ── The one paid call, only now that an offer is actually in play ───────
  const chosen =
    sampled.chosenId === GENERIC_ARM
      ? null
      : (candidates.find((candidate) => candidate.id === sampled.chosenId) ?? null);

  // A generic session has no tier of its own; it is the least specific thing
  // this system can offer, so it fails open like `freely`.
  const veto = await checkAppropriateness({
    userId: input.userId,
    profileId: input.profileId,
    turnId: input.turnId,
    techniqueName: chosen?.name ?? null,
    failOpen: chosen ? failsOpen(chosen.proactiveTier as ProactiveTier) : true,
    windowMessages: input.windowMessages,
    defer: input.defer,
  });

  if (veto.block) {
    // The delivered action is `none` — nothing reached the person — while the
    // blocked arm is still named, so a veto stays distinguishable from the
    // policy choosing silence and the check's own precision is measurable.
    return {
      ...base,
      action: "none",
      techniqueId: chosen?.id ?? null,
      offered: null,
      vetoed: true,
      vetoReason: veto.reason,
    };
  }

  return {
    ...base,
    action: chosen ? "offer_technique" : "offer_generic",
    techniqueId: chosen?.id ?? null,
    offered: chosen,
    vetoed: false,
    vetoReason: null,
  };
}
