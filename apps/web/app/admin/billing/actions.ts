"use server";

import { setupStripeCatalog, type StripeCatalogResult } from "@repo/billing";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Runs the same idempotent Stripe catalog setup as
 * `pnpm --filter @repo/billing setup:stripe`, against whichever Stripe
 * account this environment's `STRIPE_SECRET_KEY` points at (sandbox on
 * Preview/Development, live on Production — see packages/billing/CLAUDE.md).
 * Throws (caught by the client button) on the first mismatch between an
 * existing Stripe price and what the code expects, rather than silently
 * drifting.
 */
export async function syncStripeCatalog(): Promise<StripeCatalogResult> {
	await requireAdmin();

	return setupStripeCatalog();
}
