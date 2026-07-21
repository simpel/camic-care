/**
 * Plan constants shared between the Stripe setup script, the webhook
 * handler, and entitlement checks. Keep these in sync with
 * `scripts/stripe-setup.ts`, which is the source of truth for what gets
 * created in Stripe.
 */

/** Tokens included per billing period on the base plan before overage. */
export const INCLUDED_TOKENS_PER_PERIOD = 2_000_000;

/** Stripe Billing Meter `event_name` used for reporting LLM token usage. */
export const METER_EVENT_NAME = "llm_tokens";

function requireEnv(name: string, hint: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. ${hint} See packages/billing/scripts/stripe-setup.ts.`,
    );
  }
  return value;
}

/** Stripe Price ID for the flat monthly base subscription price. */
export function getBasePriceId(): string {
  return requireEnv(
    "STRIPE_PRICE_BASE",
    "Set it to the Stripe Price ID for the $9/month base subscription.",
  );
}

/** Stripe Price ID for the metered (graduated-tier) LLM token usage price. */
export function getMeteredPriceId(): string {
  return requireEnv(
    "STRIPE_PRICE_METERED",
    "Set it to the Stripe Price ID for the metered LLM-token usage price.",
  );
}
