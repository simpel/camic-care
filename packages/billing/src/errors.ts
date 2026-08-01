/**
 * Thrown when a user is out of AI credits — `BillingAccount.creditsBalance`
 * has hit zero, either from the zero-balance hard block in
 * `assertLlmAllowed` or from `debitCredits`'s conditional decrement finding
 * an insufficient balance. There's no free/paid access split anymore: every
 * user can use every feature, and credits are the only thing this error
 * represents running out of.
 *
 * This class was called `TokenLimitError` while the allowance was
 * denominated in tokens, before that in provider-cost usage against a
 * period, and is now purely a credits check.
 */
export class UsageLimitError extends Error {
  /** End of the current billing period, when known — informational only;
   * credits don't reset on a period boundary the way usage once did. */
  periodEnd: Date | null;

  constructor(
    message = "You're out of AI credits.",
    periodEnd: Date | null = null,
  ) {
    super(message);
    this.name = "UsageLimitError";
    this.periodEnd = periodEnd;
  }
}
