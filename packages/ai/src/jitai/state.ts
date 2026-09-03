import { z } from "zod";
import type { DecisionAction, OfferOutcome } from "@repo/db";

/**
 * The tailoring variables: everything the decision rule is allowed to know
 * about this moment.
 *
 * ## The three states
 *
 * The framework this implements distinguishes three things, and the gate it
 * replaces measured only the first:
 *
 * - **Vulnerability** — something is wrong now. Cue proximity on the distress
 *   side of the index, plus how persistent it has been across the topic.
 * - **Opportunity** — a settled moment worth building on. A teachable moment,
 *   and the state the old gate was structurally blind to: every cue in the
 *   index described distress, so the techniques that belong to calm moments
 *   could never be reached unprompted.
 * - **Receptivity** — whether this person can engage *right now*, regardless of
 *   whether they need something. The published reviews of this field name it as
 *   the component almost every deployed system omits, and omitting it is how a
 *   well-aimed intervention lands at the worst possible moment.
 *
 * An intervention fires on vulnerability *or* opportunity, but only when
 * receptivity is sufficient. None of those are thresholds here — they are
 * features, and the policy learns what to do with them. That is the whole
 * change: the predecessor turned the first of the three into a hard cut and
 * therefore never observed what lay below it.
 *
 * ## Scalars only
 *
 * Every field is a number or a small bounded integer. No text, no embeddings,
 * no cue ids. That is a privacy constraint before it is a modelling one — see
 * `DecisionPoint.state` in schema.prisma and
 * docs/decisions/decision-point-privacy.md — and it has a useful side effect:
 * a state vector that cannot contain content also cannot accidentally become a
 * transcript.
 *
 * ## Versioning
 *
 * `FEATURE_SPEC_VERSION` is stamped on every decision. A model is only ever
 * fitted over rows sharing one version, because a coefficient means nothing if
 * the vector it multiplies changed shape. Adding a field is a version bump, and
 * the previous version's rows stay valid for the policy trained on them.
 */

export const FEATURE_SPEC_VERSION = 1;

/**
 * Lenient by construction: every field has a default, so a stored state from a
 * row written by a slightly different build parses rather than throwing. A
 * training run that dies on one malformed row is worse than one that reads a
 * zero for a field that did not exist — and `featureSpecVersion` is what
 * actually protects against mixing shapes.
 */
export const DecisionStateSchema = z.object({
  // ── Vulnerability ──────────────────────────────────────────────────────
  /** How near this turn came to the distress side of the cue index, 0-1.
   * `-1` encodes "no measurement" — an unembedded catalogue, or a failed
   * probe. Deliberately not 0, which on this scale means "maximally
   * irrelevant" and is a claim rather than an absence. */
  vulnerability: z.number().default(-1),
  /** Best vulnerability proximity anywhere in the current topic window,
   * including this turn. */
  vulnerabilityPeak: z.number().default(-1),
  /** Turns in the window whose proximity reached the window's own median or
   * better — a shape-of-the-topic signal rather than a bar to clear. */
  vulnerabilityPersistence: z.number().default(0),

  // ── Opportunity ────────────────────────────────────────────────────────
  /** How near this turn came to the opportunity side of the index. `-1` until
   * such cues exist, which is the honest reading of an index that has none. */
  opportunity: z.number().default(-1),

  // ── Receptivity ────────────────────────────────────────────────────────
  /** Local hour of day as a fraction of the day, 0-1. Two features rather than
   * one because hour-of-day is circular: 23:00 and 01:00 are adjacent, and a
   * linear coefficient on "hour" would treat them as maximally far apart.
   * Sine and cosine of the angle give a linear model somewhere to put "late at
   * night" without a discontinuity at midnight. */
  hourSin: z.number().default(0),
  hourCos: z.number().default(0),
  /** Length of this turn in characters, log-scaled and capped. A long turn is
   * someone mid-narration, and interrupting that reads as not listening. */
  turnLength: z.number().default(0),
  /** Main-thread turns so far in this topic. Early in a topic there is often
   * not enough to act on; very late, the moment has usually passed. */
  turnsInTopic: z.number().default(0),
  /** Turns since the last offer, capped. Distinct from dosage: this is
   * recency, that is accumulated load. */
  turnsSinceOffer: z.number().default(0),
  /** Exponentially-weighted recent offer load, 0-1, normalised against the
   * daily ceiling. What the burden term in the reward is charged against. */
  dosage: z.number().default(0),
  /** Fraction of this person's resolved offers they have accepted, 0-1.
   * `-1` when they have never been offered anything — a new account is not a
   * person with a 0% accept rate, and the difference matters on their first
   * few turns. */
  acceptRate: z.number().default(-1),
  /** Whether the intake interview is still open. Someone still being
   * introduced to the app is in a different relationship to an unprompted
   * offer than someone three weeks in. */
  intakeOpen: z.number().default(0),

  // ── The catalogue's answer ─────────────────────────────────────────────
  /** Best retrieval score among eligible candidates, 0-1, or `-1` for none.
   * Distinct from `vulnerability`: that is measured over the whole eligible
   * index, this only over techniques that survived the display bar and the
   * facet filters. */
  topScore: z.number().default(-1),
  /** How many candidates cleared the bar, capped. */
  candidateCount: z.number().default(0),
});

export type DecisionState = z.infer<typeof DecisionStateSchema>;

/** No measurement. See the field docs — this is not zero, and every consumer
 * has to treat the distinction as real. */
export const UNMEASURED = -1;

/** Caps, so a single outlier turn cannot dominate a linear model. Each is set
 * where the signal stops carrying information rather than at a round number:
 * past a few thousand characters a turn is simply "long", and past a dozen
 * turns "a while ago" stops getting more distant in any way that matters. */
const MAX_TURN_LENGTH_CHARS = 2000;
const MAX_TURNS_IN_TOPIC = 30;
const MAX_TURNS_SINCE_OFFER = 20;
const MAX_CANDIDATES = 10;

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/** Normalised log scale, so the difference between 20 and 200 characters counts
 * for more than the difference between 1,800 and 2,000 — which is how turn
 * length actually behaves as a signal. */
function logScale(value: number, max: number): number {
  if (value <= 0) return 0;
  return clamp01(Math.log1p(value) / Math.log1p(max));
}

/** A decision as the assembler needs to read it back. Structurally the subset
 * of `RecentDecision` this module uses, declared here so the pure arithmetic
 * below stays testable without constructing database rows. */
export type PriorDecision = {
  createdAt: Date;
  threadId: string;
  action: DecisionAction;
  /** Whether the appropriateness check blocked a drawn offer. Load-bearing for
   * the budget, and only for the budget — see `consumedSlot`. */
  vetoed: boolean;
  state: unknown;
  offerOutcome: OfferOutcome | null;
};

export type AssembleStateInput = {
  /** Per-family proximity from this turn's retrieval. Null means no
   * measurement. */
  proximity: { vulnerability: number | null; opportunity: number | null };
  topScore: number | null;
  candidateCount: number;
  /** The turn's text length. The text itself never reaches this module. */
  turnLength: number;
  /** Main-thread turns since the current topic boundary, this one included. */
  turnsInTopic: number;
  intakeOpen: boolean;
  /** The person's recent decisions, newest first. */
  priorDecisions: readonly PriorDecision[];
  /** The current thread, so the topic window can be sliced out of the
   * profile-wide history. */
  threadId: string;
  /** Start of the current topic window, or null when the thread is still on its
   * first topic. */
  topicBoundaryAt: Date | null;
  /** `PolicyConfig.dosageHalfLifeTurns` and `maxOffersPerDay` — the dosage
   * normalisation, kept out of this module because they are operational
   * config and this file is arithmetic. */
  dosageHalfLifeTurns: number;
  maxOffersPerDay: number;
  now: Date;
};

function isOffer(action: DecisionAction): boolean {
  return action === "offer_technique" || action === "offer_generic";
}

/**
 * Whether a decision spent one of the day's slots.
 *
 * A slot is spent by anything that reached the appropriateness check: an offer
 * that was delivered, **and** one that was drawn and then blocked. A vetoed
 * decision's stored `action` is `none`, because nothing reached the person, so
 * counting offers alone silently exempts it — and that exemption undoes the
 * only cost argument for running the check after the draw. `MIN_CHARGE_MILLICREDITS`
 * bills a whole credit per call, and the claim that paid calls per person per
 * day are bounded by `maxOffersPerDay` rather than by traffic is *only* true if
 * a blocked draw counts. Otherwise someone whose every draw gets vetoed pays
 * for one classifier call per eligible turn, all day.
 *
 * **Deliberately not the same predicate the state features use.** `dosage` and
 * `turnsSinceOffer` describe what the *person experienced*, and a vetoed
 * decision delivered nothing, so those count delivered offers only. The budget
 * is about what the *system spent*. Two questions, two predicates, and the
 * difference is exactly a veto.
 */
function consumedSlot(decision: PriorDecision): boolean {
  return isOffer(decision.action) || decision.vetoed;
}

/** Reads a stored state's vulnerability without trusting its shape — an older
 * row, or one written by a build with a different spec, must not throw here. */
function storedVulnerability(state: unknown): number | null {
  if (typeof state !== "object" || state === null) return null;
  const value = (state as { vulnerability?: unknown }).vulnerability;
  if (typeof value !== "number" || value === UNMEASURED) return null;
  return value;
}

/**
 * Builds the state vector. Pure: every input is passed in, so the whole of the
 * derived arithmetic — window peak, persistence, dosage decay, accept rate — is
 * unit-testable without a database or a clock.
 *
 * This replaces four separate reads and two mechanisms that inferred one fact.
 * The predecessor read the window's proximities with its own query against its
 * own table and counted offers with another, and the two disagreed about how
 * long a window was: one was capped at the number of messages a turn loads, the
 * other was not.
 */
export function assembleState(input: AssembleStateInput): DecisionState {
  const windowDecisions = input.priorDecisions.filter(
    (decision) =>
      decision.threadId === input.threadId &&
      (input.topicBoundaryAt === null || decision.createdAt >= input.topicBoundaryAt),
  );

  // ── Vulnerability across the window ──
  const measured = windowDecisions
    .map((decision) => storedVulnerability(decision.state))
    .filter((value): value is number => value !== null);
  const thisTurn = input.proximity.vulnerability;
  const all = thisTurn === null ? measured : [thisTurn, ...measured];

  const peak = all.length > 0 ? Math.max(...all) : null;
  // Persistence against the window's own median rather than a fixed bar: what
  // matters is whether this topic keeps returning to the same place, and a
  // fixed threshold would make the feature a function of how the catalogue
  // happens to be scaled rather than of the conversation.
  const median = all.length > 0 ? [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]! : 0;
  const persistence =
    all.length > 0 ? all.filter((value) => value >= median).length / all.length : 0;

  // ── Receptivity ──
  // Turns since the last offer, counted over the profile's history rather than
  // the window: a person does not stop remembering yesterday's card because
  // the subject changed.
  //
  // Delivered offers only — `isOffer`, not `consumedSlot`. This and `dosage`
  // below are features describing what the person experienced, and a vetoed
  // decision delivered nothing to experience. The budget checks in
  // `availability.ts` read the other predicate, and that divergence is the
  // point rather than an oversight.
  const sinceOfferIndex = input.priorDecisions.findIndex((decision) => isOffer(decision.action));
  const turnsSinceOffer =
    sinceOfferIndex === -1 ? MAX_TURNS_SINCE_OFFER : Math.min(sinceOfferIndex, MAX_TURNS_SINCE_OFFER);

  // Exponentially-weighted offer load. Recent offers weigh more, with the
  // weight of one halving every `dosageHalfLifeTurns` turns — habituation
  // recovers, so a burst last week should not read as a burst now. Normalised
  // against the daily ceiling so the burden term downstream is on a 0-1 scale
  // whatever the ceiling is set to.
  const halfLife = Math.max(input.dosageHalfLifeTurns, 1);
  let load = 0;
  input.priorDecisions.forEach((decision, index) => {
    if (!isOffer(decision.action)) return;
    load += Math.pow(0.5, index / halfLife);
  });
  const dosage = clamp01(load / Math.max(input.maxOffersPerDay, 1));

  // Accept rate over resolved offers only. Pending is not a refusal — it is a
  // question nobody has answered yet, and counting it as one would make a
  // person look increasingly unreceptive the more recently they were offered
  // something.
  const resolved = input.priorDecisions.filter(
    (decision) => decision.offerOutcome !== null && decision.offerOutcome !== "pending",
  );
  const accepted = resolved.filter(
    (decision) =>
      decision.offerOutcome === "started" || decision.offerOutcome === "started_generic",
  );
  const acceptRate = resolved.length > 0 ? accepted.length / resolved.length : UNMEASURED;

  // Hour of day on a circle, so midnight is not a discontinuity.
  const hourFraction =
    (input.now.getHours() + input.now.getMinutes() / 60) / 24;
  const angle = hourFraction * 2 * Math.PI;

  return DecisionStateSchema.parse({
    vulnerability: thisTurn ?? UNMEASURED,
    vulnerabilityPeak: peak ?? UNMEASURED,
    vulnerabilityPersistence: persistence,
    opportunity: input.proximity.opportunity ?? UNMEASURED,
    hourSin: Math.sin(angle),
    hourCos: Math.cos(angle),
    turnLength: logScale(input.turnLength, MAX_TURN_LENGTH_CHARS),
    turnsInTopic: clamp01(Math.min(input.turnsInTopic, MAX_TURNS_IN_TOPIC) / MAX_TURNS_IN_TOPIC),
    turnsSinceOffer: turnsSinceOffer / MAX_TURNS_SINCE_OFFER,
    dosage,
    acceptRate,
    intakeOpen: input.intakeOpen ? 1 : 0,
    topScore: input.topScore ?? UNMEASURED,
    candidateCount: clamp01(Math.min(input.candidateCount, MAX_CANDIDATES) / MAX_CANDIDATES),
  });
}

/** Slots already spent today, for the daily budget. Counted from the same
 * history read as everything else rather than by its own query — the
 * predecessor had two mechanisms inferring one fact and they disagreed.
 *
 * Named for slots rather than offers because that is what it counts: see
 * `consumedSlot`. It used to be `offersToday` and to filter on the action
 * alone, which meant a vetoed draw was free. */
export function slotsSpentToday(
  priorDecisions: readonly PriorDecision[],
  now: Date,
): number {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  return priorDecisions.filter(
    (decision) => consumedSlot(decision) && decision.createdAt >= startOfDay,
  ).length;
}

/** Turns since the last slot was spent, as the cooldown reads it. Shares
 * `priorDecisions` with the state assembler, so the spacing the guardrail
 * enforces is computed off the same history the policy sees — though not off
 * the same predicate, deliberately: this paces the budget, and a blocked draw
 * spent budget. */
export function turnsSinceLastSlot(priorDecisions: readonly PriorDecision[]): number {
  const index = priorDecisions.findIndex(consumedSlot);
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}
