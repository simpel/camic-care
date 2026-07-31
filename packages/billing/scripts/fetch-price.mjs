// Pulls the live unit amount for STRIPE_PRICE_ID from Stripe and writes it to
// src/generated/price.json, which `../src/plans.ts` imports as
// BASE_PRICE_USD_CENTS. Runs at build time (see turbo.json's "fetch-price"
// task) so a price change in the Stripe Dashboard reaches the site on the
// next deploy with no code change.
//
// Skips (leaving the committed fallback file in place) rather than failing
// the build when STRIPE_SECRET_KEY/STRIPE_PRICE_ID aren't set — e.g. a local
// `pnpm build` without Stripe creds, or a CI job that doesn't need them.
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import Stripe from "stripe";

const outPath = fileURLToPath(new URL("../src/generated/price.json", import.meta.url));

const secretKey = process.env.STRIPE_SECRET_KEY;
const priceId = process.env.STRIPE_PRICE_ID;

if (!secretKey || !priceId) {
	console.warn(
		"[fetch-price] STRIPE_SECRET_KEY or STRIPE_PRICE_ID not set — keeping committed price.json as-is.",
	);
	process.exit(0);
}

const stripe = new Stripe(secretKey, { apiVersion: "2026-02-25.clover" });
const price = await stripe.prices.retrieve(priceId);

if (typeof price.unit_amount !== "number") {
	console.error(`[fetch-price] Price ${priceId} has no fixed unit_amount (not a flat recurring price?).`);
	process.exit(1);
}

await writeFile(
	outPath,
	JSON.stringify(
		{ unitAmountCents: price.unit_amount, currency: price.currency, source: "stripe" },
		null,
		"\t",
	) + "\n",
);

console.log(
	`[fetch-price] Wrote ${price.unit_amount} ${price.currency} from ${priceId} to ${outPath}`,
);
