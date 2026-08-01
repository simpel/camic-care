/**
 * Whether a subscriber is due the low-credits usage warning, kept pure so it
 * can be tested without a database, a mailbox, or a clock.
 *
 * The credits-billing model (docs/plans/credits-billing-migration.md) has no
 * more "included usage" soft cap — credits either exist or they don't, and
 * hitting zero is a hard block via `UsageLimitError`, not a soft warning.
 * This threshold instead fires as an early warning while there's still time
 * to act: once `creditsBalance` drops to or below `LOW_CREDITS_SHARE` of the
 * subscriber's active tier's monthly credit grant.
 */
export type AlertKind = "low_credits";

/** Share of the tier's monthly credit grant at (or below) which the
 * low-credits warning fires — mirrors the old `USAGE_ALERT_THRESHOLD`'s
 * "80% spent" framing, expressed the other way round as "20% left". */
export const LOW_CREDITS_SHARE = 0.2;

/**
 * "At or below" the threshold, so a single heavy day can trip it. Never
 * returns `"low_credits"` if it's already in `alreadySent`.
 */
export function pendingAlertKinds(input: {
  creditsBalance: number;
  tierCredits: number;
  alreadySent: readonly AlertKind[];
}): AlertKind[] {
  const { creditsBalance, tierCredits, alreadySent } = input;

  // A zero/negative tier grant can't have "20% left" — guard rather than
  // divide into a threshold of 0, which every account would trivially cross.
  if (
    tierCredits > 0 &&
    creditsBalance > 0 &&
    creditsBalance <= tierCredits * LOW_CREDITS_SHARE &&
    !alreadySent.includes("low_credits")
  ) {
    return ["low_credits"];
  }

  return [];
}
