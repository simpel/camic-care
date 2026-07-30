import { USAGE_ALERT_THRESHOLD } from "@repo/billing/plans";

/**
 * Whether a subscriber is due the included-allowance usage warning, kept pure
 * so it can be tested without a database, a mailbox, or a clock.
 *
 * There is only one wall now: the plan's included allowance. Shortly after
 * crossing it, AI features pause until the period resets.
 */
export type AlertKind = "included";

/**
 * "At or past" the threshold, so a single day's heavy use can trip it. Never
 * returns "included" if it's already in `alreadySent`.
 */
export function pendingAlertKinds(input: {
  usedMicroUsd: number;
  includedMicroUsd: number;
  alreadySent: readonly AlertKind[];
}): AlertKind[] {
  const { usedMicroUsd, includedMicroUsd, alreadySent } = input;

  // A zero/negative allowance can't be "80% spent" — guard rather than divide
  // into a threshold of 0, which every account would trivially cross.
  if (
    includedMicroUsd > 0 &&
    usedMicroUsd >= includedMicroUsd * USAGE_ALERT_THRESHOLD &&
    !alreadySent.includes("included")
  ) {
    return ["included"];
  }

  return [];
}
