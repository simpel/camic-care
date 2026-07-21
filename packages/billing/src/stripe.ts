import Stripe from "stripe";

let stripeSingleton: Stripe | null = null;

/** Lazily-constructed singleton Stripe client, keyed off `STRIPE_SECRET_KEY`. */
export function getStripe(): Stripe {
  if (stripeSingleton) return stripeSingleton;

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY is not set. Add it to your environment (see .env.example) to use Stripe.",
    );
  }

  stripeSingleton = new Stripe(secretKey);
  return stripeSingleton;
}
