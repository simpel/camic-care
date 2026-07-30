/** Thrown when an LLM-gated action is attempted by a user without an active/trialing/past_due subscription. */
export class NotSubscribedError extends Error {
  constructor(message = "This feature requires an active subscription.") {
    super(message);
    this.name = "NotSubscribedError";
  }
}

/**
 * Thrown when a subscribed user has spent their included AI usage for the
 * current billing period. There's no billed overage to opt into — the plan is
 * flat-rate — so the only way forward is waiting for the period to reset.
 *
 * "Usage" is a cost budget, not a token count (see `plans.ts`). This class was
 * called `TokenLimitError` while the allowance was denominated in tokens.
 */
export class UsageLimitError extends Error {
  /** End of the current billing period, when known — usage resets then. */
  periodEnd: Date | null;

  constructor(
    message = "You've used this period's included AI usage.",
    periodEnd: Date | null = null,
  ) {
    super(message);
    this.name = "UsageLimitError";
    this.periodEnd = periodEnd;
  }
}
