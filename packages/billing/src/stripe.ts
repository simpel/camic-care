import Stripe from "stripe";

let stripeSingleton: Stripe | null = null;

/**
 * The Stripe API version this integration is written against.
 *
 * Pin it explicitly. With no `apiVersion`, stripe-node (v12+) silently uses
 * whatever version was current when *that SDK release* was cut — which makes
 * the wire format a function of the lockfile, so a routine dependency bump
 * can change API behaviour with no code change and no review.
 *
 * That matters here because this codebase reads two fields that have already
 * moved once: `SubscriptionItem.current_period_{start,end}` (moved off the
 * Subscription in 2025-03-31.basil) and
 * `Invoice.parent.subscription_details.subscription`. A silent version bump
 * that moved either would put `new Date(NaN)` into a Prisma `DateTime` at
 * runtime, inside the webhook.
 *
 * `apiVersion` is typed as the SDK's own `LatestApiVersion` literal, so this
 * constant only compiles while it matches the installed `stripe` package.
 * Bumping the dependency is therefore a **type error** until someone updates
 * this line — exactly the review checkpoint we want. When that happens, read
 * the API changelog between the two versions first. (Note the package is
 * held at v20.x for an unrelated reason — see this package's CLAUDE.md on
 * the `*_decimal` branded types in v21+.)
 */
const STRIPE_API_VERSION = "2026-02-25.clover";

/** Lazily-constructed singleton Stripe client, keyed off `STRIPE_SECRET_KEY`. */
export function getStripe(): Stripe {
  if (stripeSingleton) return stripeSingleton;

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY is not set. Add it to your environment (see apps/web/env.example) to use Stripe.",
    );
  }

  stripeSingleton = new Stripe(secretKey, {
    apiVersion: STRIPE_API_VERSION,
    // Stripe attaches idempotency keys to retried requests automatically, so
    // raising this above the default of 1 is safe, and it directly reduces
    // how many usage rows fall through to the sweep on a transient blip.
    maxNetworkRetries: 2,
    appInfo: { name: "therapy" },
  });
  return stripeSingleton;
}

/** Drop the memoised client so a test (or a key rotation) can rebuild it. */
export function resetStripeClient(): void {
  stripeSingleton = null;
}
