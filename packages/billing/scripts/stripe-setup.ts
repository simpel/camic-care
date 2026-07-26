#!/usr/bin/env -S tsx
/**
 * CLI wrapper around `setupStripeCatalog()` (../src/stripe-catalog.ts) — see
 * that file for what it sets up and why it's idempotent. The same function
 * also backs the "Sync Stripe catalog" button on /admin/billing, so once an
 * environment is bootstrapped once from here, day-to-day re-syncs (e.g.
 * after a plan rename) don't need shell access to that environment's
 * `STRIPE_SECRET_KEY` — they can be run from the admin UI instead.
 *
 * Intended for Stripe account acct_1TvZX7B1XS1qfRE3. Run against TEST MODE
 * first (`STRIPE_SECRET_KEY=sk_test_...`) and verify the output before ever
 * pointing this at a live secret key.
 *
 * Usage:
 *   STRIPE_SECRET_KEY=sk_test_... pnpm --filter @repo/billing setup:stripe
 *
 * Safe to re-run: every step looks up the existing object by
 * metadata/name/lookup_key/event_name before creating anything, so
 * re-running after a partial failure (or just to confirm state) won't
 * create duplicates.
 */
import { setupStripeCatalog } from "../src/stripe-catalog";

async function main() {
  const result = await setupStripeCatalog();
  for (const line of result.log) console.log(line);

  console.log("\nSet these in your environment (.env / Vercel project settings):\n");
  console.log(`STRIPE_PRICE_BASE=${result.basePriceId}`);
  console.log(`STRIPE_PRICE_METERED=${result.meteredPriceId}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
