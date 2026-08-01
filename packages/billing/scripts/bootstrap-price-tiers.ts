// One-time bootstrap: seeds `PriceTier` rows for the six credit-tier Prices
// (the $0 free tier plus the five paid tiers) directly via the Stripe API,
// upserting each one exactly the way the
// `price.*`/`product.*` webhook path (`src/catalog-sync.ts`) would.
//
// Webhooks aren't retroactive — a Product/Price created in the Stripe
// Dashboard before this endpoint was registered never fires an event, so the
// initial catalog population has to be a direct API read. After this runs
// once, the STRIPE_PRICE_* env vars below are never read again; Stripe stays
// the source of truth going forward via the webhook sync alone.
//
// Usage:
//   pnpm --filter @repo/billing bootstrap-price-tiers
//
// Requires STRIPE_SECRET_KEY and DATABASE_URL. Each price is looked up by its
// STRIPE_PRICE_* env var; unlike fetch-price.mjs (which silently keeps the
// committed fallback when unset, since it runs on every build), a missing var
// here just skips that one tier with a warning — this script is a deliberate
// one-off run, not a build step, so there's no fallback file to fall back to.
import { prisma } from "@repo/db";
import { syncPriceTierFromPrice } from "../src/catalog-sync";
import { getStripe } from "../src/stripe";

const PRICE_ENV_VARS = [
	"STRIPE_PRICE_FREE",
	"STRIPE_PRICE_100",
	"STRIPE_PRICE_200",
	"STRIPE_PRICE_400",
	"STRIPE_PRICE_800",
	"STRIPE_PRICE_1200",
] as const;

async function main() {
	const stripe = getStripe();

	const configured = PRICE_ENV_VARS.filter((name) => process.env[name]);
	if (configured.length === 0) {
		console.warn(
			`[bootstrap-price-tiers] none of ${PRICE_ENV_VARS.join(", ")} are set — nothing to bootstrap.`,
		);
		return;
	}

	for (const name of PRICE_ENV_VARS) {
		const priceId = process.env[name];
		if (!priceId) {
			console.warn(`[bootstrap-price-tiers] ${name} not set — skipping.`);
			continue;
		}

		const price = await stripe.prices.retrieve(priceId, { expand: ["product"] });
		await syncPriceTierFromPrice(price);
		console.log(`[bootstrap-price-tiers] synced ${name} (${priceId})`);
	}
}

main()
	.catch((err) => {
		console.error("[bootstrap-price-tiers] failed", err);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
