import { USAGE_ALERT_THRESHOLD } from "@repo/billing/plans";

/**
 * Which usage warning a subscriber is due, if any — the whole decision, kept
 * pure so it can be tested without a database, a mailbox, or a clock.
 *
 * Two thresholds, because the two walls mean different things:
 * - `"included"` — nearing the allowance the plan includes. With extra usage
 *   off (the default) this is the one that matters: shortly after it, AI
 *   features stop until the period resets.
 * - `"cap"` — nearing the subscriber's own extra-spend limit. Only exists once
 *   they've turned extra usage on, and is the more urgent of the two, since by
 *   then they're already being billed for usage.
 */
export type AlertKind = "included" | "cap";

/**
 * Both thresholds are "at or past", so a single day's heavy use can make both
 * due at once. The caller sends the first of the returned kinds and records
 * the rest as handled — a lower threshold that has already been overtaken is
 * not news, and letting it fire days later would arrive as a warning about a
 * wall the subscriber went through last week.
 *
 * Returns most urgent first, and never a kind in `alreadySent`.
 */
export function pendingAlertKinds(input: {
  usedMicroUsd: number;
  includedMicroUsd: number;
  /** Included allowance + what their chosen limit buys, or null when extra
   * usage is off (there is no cap to approach). */
  capMicroUsd: number | null;
  alreadySent: readonly AlertKind[];
}): AlertKind[] {
  const { usedMicroUsd, includedMicroUsd, capMicroUsd, alreadySent } = input;

  const due: AlertKind[] = [];

  if (capMicroUsd !== null && usedMicroUsd >= capMicroUsd * USAGE_ALERT_THRESHOLD) {
    due.push("cap");
  }
  // A zero/negative allowance can't be "80% spent" — guard rather than divide
  // into a threshold of 0, which every account would trivially cross.
  if (includedMicroUsd > 0 && usedMicroUsd >= includedMicroUsd * USAGE_ALERT_THRESHOLD) {
    due.push("included");
  }

  return due.filter((kind) => !alreadySent.includes(kind));
}
