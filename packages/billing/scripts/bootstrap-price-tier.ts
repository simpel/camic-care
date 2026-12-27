// One-off backfill for a `PriceTier` row whose Stripe Price was created (or
// re-tagged with app_tier/credits metadata) *before* the webhook endpoint
// was registered — `catalog-sync.ts`'s `price.*`/`product.*` sync is
// webhook-driven only and not retroactive (see its module doc), so a price
// that predates the webhook never reaches `PriceTier` on its own.
//
// Usage: STRIPE_SECRET_KEY=... pnpm --filter @repo/billing bootstrap:price-tier <stripePriceId> [<stripePriceId> ...]
//
// Reuses `syncPriceTierFromPrice` (the exact function the webhook calls) so
// this is not a parallel write path — same filtering (app_tier metadata),
// same "credits" metadata requirement, same upsert shape. Safe to re-run:
// upserts, never duplicates.
import { getStripe } from "../src/stripe";
import { syncPriceTierFromPrice } from "../src/catalog-sync";
import { prisma } from "@repo/db";

const priceIds = process.argv.slice(2);

if (priceIds.length === 0) {
	console.error("Usage: bootstrap-price-tier.ts <stripePriceId> [<stripePriceId> ...]");
	process.exit(1);
}

const stripe = getStripe();

for (const priceId of priceIds) {
	const price = await stripe.prices.retrieve(priceId, { expand: ["product"] });
	const before = await prisma.priceTier.findUnique({ where: { stripePriceId: priceId } });
	await syncPriceTierFromPrice(price);
	const after = await prisma.priceTier.findUnique({ where: { stripePriceId: priceId } });
	if (!after) {
		console.warn(
			`[bootstrap-price-tier] ${priceId}: no PriceTier row after sync — check the product carries metadata.app_tier="true" and the price carries a positive integer metadata.credits (see catalog-sync.ts).`,
		);
		continue;
	}
	console.log(
		`[bootstrap-price-tier] ${priceId}: ${before ? "updated" : "created"} PriceTier ${after.id} (unitAmountCents=${after.unitAmountCents}, credits=${after.credits}, active=${after.active})`,
	);
}

await prisma.$disconnect();
