/** Thrown when an LLM-gated action is attempted by a user without an active/trialing/past_due subscription. */
export class NotSubscribedError extends Error {
  constructor(message = "This feature requires an active subscription.") {
    super(message);
    this.name = "NotSubscribedError";
  }
}

/**
 * Thrown when a subscribed user has exhausted their included tokens for the
 * current billing period and has not opted in to metered overage billing.
 */
export class TokenLimitError extends Error {
  /** End of the current billing period, when known — usage resets then. */
  periodEnd: Date | null;

  constructor(
    message = "You've used your included tokens for this billing period.",
    periodEnd: Date | null = null,
  ) {
    super(message);
    this.name = "TokenLimitError";
    this.periodEnd = periodEnd;
  }
}
