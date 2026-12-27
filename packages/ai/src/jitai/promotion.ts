/**
 * Whether a newly fitted policy is allowed to go into service.
 *
 * The one decision in this product that changes what people are shown on the
 * strength of a statistical estimate, so it is deliberately the most
 * conservative thing in the subsystem: a stack of refusals, each one a
 * different way the evidence can be insufficient, and a promotion only when
 * none of them fires.
 *
 * Modelled on `retrieval-calibration/decide.ts` and keeping its properties: a
 * minimum-evidence floor, a bounded claim, and a decision that comes back as
 * `{ promote, reason }` where the reason is prose written for a human and
 * **never branched on in code** — `promote` is the only thing the caller tests.
 *
 * Pure and synchronous: everything it needs is a handful of numbers, so the
 * whole rule is unit-testable with no database, no fitted model and no AI
 * Gateway key. That is the entire reason it does not live in the route.
 *
 * ## Why it lives here rather than beside the cron that calls it
 *
 * It started next to `train.ts`, which is its only production caller, and
 * moved because it acquired a second one that matters more: the simulator in
 * `evals/src/policy/` exists to answer whether these floors are set anywhere
 * near right, and it can only answer that by running *this* rule against a
 * world where the truth is known. A copy in the simulator would be a second
 * implementation of the one decision in this product that changes what people
 * are shown, and the day the two drifted the calibration would describe a rule
 * nobody serves. So the rule sits with the rest of the pure arithmetic it is
 * made of, and both callers import it.
 *
 * ## Why the refusals are ordered the way they are
 *
 * Hard blocks first — the ones that mean *there is no usable estimate here* —
 * then the margin, and `learningEnabled` **last**. That order is what makes a
 * blocked run informative rather than merely negative: a run that says "the
 * candidate cleared 2.4 standard errors but the learner is switched off" tells
 * an operator something they can act on, and a run that short-circuits on the
 * switch tells them nothing they did not already know.
 */

/**
 * People, not rows, behind the estimate.
 *
 * Standard errors here are clustered by person, so the error bar is made of
 * between-person variation and nothing else. Twenty people is already a thin
 * basis for a claim about a population; below it the interval is arithmetic
 * rather than evidence, however many turns those people took. This is the
 * floor `minTrainingRows` cannot express — a thousand rows from six people
 * would clear that one comfortably.
 */
export const MIN_TRAINING_CLUSTERS = 20;

/**
 * How much of the data the estimate has to actually rest on.
 *
 * The effective sample size collapses when a candidate wants to take actions
 * the logged policy rarely took: the reweighting then concentrates on a
 * handful of rows, and the row count stops describing the estimate. A tenth is
 * a low bar deliberately — it is meant to catch the pathological case, not to
 * enforce good overlap, because the exploration floor already works on that
 * from the other end.
 */
export const MIN_EFFECTIVE_SAMPLE_FRACTION = 0.1;

export type PromotionInput = {
  /** The operator's switch. Read last — see the header. */
  learningEnabled: boolean;

  /** Rows the estimator could use, and the people behind them. */
  rowsUsed: number;
  clusters: number;
  minTrainingRows: number;

  /** The candidate's and the active policy's versions. A model fitted under one
   * feature specification cannot be compared with one served under another:
   * the coefficients multiply vectors of different shapes. */
  candidateFeatureSpecVersion: number;
  candidateRewardVersion: number;
  configFeatureSpecVersion: number;
  configRewardVersion: number;

  /** The paired difference, candidate minus active, and its standard error.
   * Null when there was no estimate to make. */
  differenceEstimate: number | null;
  differenceStdErr: number | null;
  promotionMarginStdErrs: number;

  /** From the estimator's diagnostics. */
  effectiveSampleSize: number;
};

export type PromotionDecision = {
  promote: boolean;
  /** The difference in standard errors — stored on the run so a decision can be
   * re-read later against a threshold that has since moved. Null when there was
   * no estimate to divide. */
  marginStdErrs: number | null;
  /** Prose, for a person reading back months later. Never branched on. */
  reason: string;
};

function round(value: number, places = 3): string {
  return value.toFixed(places);
}

/**
 * Applies the promotion rule.
 *
 * Returns a reason in every case, including the promoting one — the audit row
 * says why something *was* promoted as well as why it was not, and the second
 * is useless without the first for comparison.
 */
export function decidePromotion(input: PromotionInput): PromotionDecision {
  const {
    differenceEstimate,
    differenceStdErr,
    promotionMarginStdErrs,
    rowsUsed,
    clusters,
  } = input;

  if (differenceEstimate === null || differenceStdErr === null) {
    return {
      promote: false,
      marginStdErrs: null,
      reason:
        "No off-policy estimate: there were not enough usable decisions to fit " +
        "a candidate and hold any of them out to score it against.",
    };
  }

  if (
    input.candidateFeatureSpecVersion !== input.configFeatureSpecVersion ||
    input.candidateRewardVersion !== input.configRewardVersion
  ) {
    return {
      promote: false,
      marginStdErrs: null,
      reason:
        `Version mismatch: the candidate was fitted under feature spec ` +
        `${input.candidateFeatureSpecVersion} / reward ${input.candidateRewardVersion}, ` +
        `and the configuration now asks for ${input.configFeatureSpecVersion} / ` +
        `${input.configRewardVersion}. A coefficient means nothing against a vector ` +
        `of a different shape, so this is a refusal rather than a coercion.`,
    };
  }

  if (rowsUsed < input.minTrainingRows) {
    return {
      promote: false,
      marginStdErrs: null,
      reason:
        `Too few matured decisions: ${rowsUsed} usable against a floor of ` +
        `${input.minTrainingRows}.`,
    };
  }

  if (clusters < MIN_TRAINING_CLUSTERS) {
    return {
      promote: false,
      marginStdErrs: null,
      reason:
        `Too few people: ${clusters} against a floor of ${MIN_TRAINING_CLUSTERS}. ` +
        `The error bar is made of between-person variation, so ${rowsUsed} rows from ` +
        `${clusters} people is not the evidence the row count suggests.`,
    };
  }

  if (input.effectiveSampleSize < rowsUsed * MIN_EFFECTIVE_SAMPLE_FRACTION) {
    return {
      promote: false,
      marginStdErrs: null,
      reason:
        `The estimate rests on too little of the data: an effective sample size of ` +
        `${round(input.effectiveSampleSize, 1)} behind ${rowsUsed} rows. The candidate ` +
        `wants to act in ways the serving policy rarely did, so the reweighting is ` +
        `concentrated on a few rows rather than spread across them.`,
    };
  }

  if (!(differenceStdErr > 0)) {
    return {
      promote: false,
      marginStdErrs: null,
      reason:
        "No error bar: the paired contrasts produced a standard error of zero, which " +
        "means there is no between-person variation to test against rather than that " +
        "the difference is certain.",
    };
  }

  const marginStdErrs = differenceEstimate / differenceStdErr;

  if (marginStdErrs < promotionMarginStdErrs) {
    return {
      promote: false,
      marginStdErrs,
      reason:
        `Inside the error bar: the candidate is worth ${round(differenceEstimate)} more ` +
        `per decision, ${round(marginStdErrs, 2)} standard errors, against a required ` +
        `${promotionMarginStdErrs}. Serving it would be acting on noise.`,
    };
  }

  if (!input.learningEnabled) {
    return {
      promote: false,
      marginStdErrs,
      reason:
        `Cleared the margin — ${round(marginStdErrs, 2)} standard errors against a ` +
        `required ${promotionMarginStdErrs}, worth ${round(differenceEstimate)} more per ` +
        `decision — but learning is switched off, so nothing was promoted. Turning it on ` +
        `would let the next run promote this.`,
    };
  }

  return {
    promote: true,
    marginStdErrs,
    reason:
      `Promoted: ${round(marginStdErrs, 2)} standard errors better than the policy in ` +
      `service (${round(differenceEstimate)} more per decision), fitted on ${rowsUsed} ` +
      `decisions from ${clusters} people.`,
  };
}
