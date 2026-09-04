/**
 * Turning stored decisions back into training rows.
 *
 * The one place a `DecisionPoint` becomes something the estimator can read, and
 * the reason it is its own module: reconstructing an action set months after
 * the fact is where a subtle mistake would be least visible and most damaging.
 * A row assembled slightly wrongly does not fail — it produces a plausible
 * number from a misread history.
 *
 * ## What is recomputed and what is read back
 *
 * The null and generic arms are **recomputed** from the stored state. They are
 * allowed to be, because their feature vectors read nothing outside that state:
 * `buildFeatures` is pure, and both arms are defined entirely by the moment.
 * Technique arms are **read back** from `DecisionCandidate.features`, because
 * theirs depend on catalogue facets — effort, duration, tier, intensity band —
 * that an admin can edit in seconds. Recomputing those from today's catalogue
 * would silently re-score history against facets that have since changed, and
 * the resulting model would be fitted on a world that never existed.
 *
 * The check that keeps the two halves honest is a width comparison: a
 * recomputed vector that is not the same length as a stored one means the
 * feature specification moved, and the row is dropped rather than mixed in.
 * (The query already filters on `featureSpecVersion`, so this should never
 * fire; it is here because "should never" is exactly the class of assumption
 * that turns into a silent misfit.)
 *
 * ## Which action a row records
 *
 * The arm that was **drawn**, not the offer delivered — a vetoed decision drew
 * a technique and delivered nothing, and its propensity is the probability of
 * that draw. `ope.ts`'s header explains why that is the correct reading rather
 * than merely the available one.
 *
 * Pure: no database, no model, no clock.
 */

import {
  buildFeatures,
  GENERIC_ARM,
  NONE_ARM,
  type Action,
} from "./features";
import type { OpeRow } from "./ope";
import { DecisionStateSchema, type DecisionState } from "./state";
import type { ArmInput } from "./thompson";

/** The shape `listTrainingDecisions` returns, restated as what this needs.
 *
 * Structural rather than imported from `@repo/db`: this module is pure, and
 * naming its input by shape keeps it that way — the simulator constructs these
 * directly, with no Prisma row in sight. */
export type StoredDecision = {
  id: string;
  profileId: string;
  action: "none" | "offer_technique" | "offer_generic";
  techniqueId: string | null;
  propensity: number | null;
  state: unknown;
  reward: number | null;
  candidates: { techniqueId: string; features: unknown }[];
};

/** Why a stored decision could not become a training row.
 *
 * Enumerated rather than summed into one count, because these fail for
 * genuinely different reasons and only some of them are bugs. `state` and
 * `features` are shape problems worth investigating; `incomplete` is an
 * ordinary consequence of a row the accrual cron has not finished with. */
export type SkipReason =
  | "state_unreadable"
  | "features_unreadable"
  | "spec_width_mismatch"
  | "chosen_arm_missing"
  | "incomplete";

export type AssembleTrainingRowsResult = {
  rows: OpeRow[];
  skipped: Record<SkipReason, number>;
};

function emptySkips(): Record<SkipReason, number> {
  return {
    state_unreadable: 0,
    features_unreadable: 0,
    spec_width_mismatch: 0,
    chosen_arm_missing: 0,
    incomplete: 0,
  };
}

/** A stored feature vector, checked rather than cast. Prisma hands back
 * `JsonValue`, and a vector containing a string would otherwise reach the
 * arithmetic and produce `NaN` coefficients from an unrelated bad write. */
function readVector(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.every((entry) => typeof entry === "number" && Number.isFinite(entry))) {
    return null;
  }
  return value as number[];
}

/** Which arm the policy drew.
 *
 * `techniqueId` names it whenever a technique was involved *at all* — offered,
 * or blocked by the appropriateness check. Note this deliberately does not read
 * `DecisionCandidate.wasChosen`, which records what was *delivered* and is
 * therefore false on every row a veto touched. */
export function drawnArmId(decision: {
  action: StoredDecision["action"];
  techniqueId: string | null;
}): string {
  if (decision.techniqueId) return decision.techniqueId;
  return decision.action === "offer_generic" ? GENERIC_ARM : NONE_ARM;
}

/** The two arms that are always present, rebuilt from the moment. */
function baseArms(state: DecisionState): ArmInput[] {
  const none: Action = { kind: "none" };
  const generic: Action = { kind: "offer_generic" };
  return [
    { id: NONE_ARM, features: buildFeatures({ state, action: none }) },
    { id: GENERIC_ARM, features: buildFeatures({ state, action: generic }) },
  ];
}

/**
 * Assembles training rows, and counts what it had to leave out.
 *
 * The counts are returned rather than logged for the same reason the accrual
 * cron records a `void` status instead of deleting a row: a training set
 * quietly missing a tenth of its decisions is worse than one that says so.
 */
export function assembleTrainingRows(
  decisions: StoredDecision[],
): AssembleTrainingRowsResult {
  const rows: OpeRow[] = [];
  const skipped = emptySkips();

  for (const decision of decisions) {
    if (decision.propensity === null || decision.reward === null) {
      skipped.incomplete += 1;
      continue;
    }

    const parsed = DecisionStateSchema.safeParse(decision.state);
    if (!parsed.success) {
      skipped.state_unreadable += 1;
      continue;
    }

    const arms = baseArms(parsed.data);
    const width = arms[0]!.features.length;

    let vectorsUnreadable = false;
    let widthMismatch = false;
    for (const candidate of decision.candidates) {
      const features = readVector(candidate.features);
      if (!features) {
        vectorsUnreadable = true;
        break;
      }
      if (features.length !== width) {
        widthMismatch = true;
        break;
      }
      arms.push({ id: candidate.techniqueId, features });
    }
    if (vectorsUnreadable) {
      skipped.features_unreadable += 1;
      continue;
    }
    if (widthMismatch) {
      skipped.spec_width_mismatch += 1;
      continue;
    }

    const chosenId = drawnArmId(decision);
    if (!arms.some((arm) => arm.id === chosenId)) {
      // The decision names a technique its own candidate list does not
      // contain. Impossible by construction — `recordDecision` writes both in
      // one transaction — which is precisely why it is counted rather than
      // assumed away.
      skipped.chosen_arm_missing += 1;
      continue;
    }

    rows.push({
      clusterId: decision.profileId,
      arms,
      chosenId,
      propensity: decision.propensity,
      reward: decision.reward,
    });
  }

  return { rows, skipped };
}

/** Total skipped, for the one number a run reports. */
export function countSkipped(skipped: Record<SkipReason, number>): number {
  return Object.values(skipped).reduce((sum, count) => sum + count, 0);
}
