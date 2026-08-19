import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { resolveProfileId } from "@repo/db/queries";
import { reconcileCheckoutSession, reconcileTopUpCheckoutSession } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
	return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";
}

/**
 * The `success_url` target for a backend-created Checkout Session
 * (`/api/billing/checkout`, docs/plans/credits-billing-migration.md
 * "Backend endpoints" #1) — also still the Stripe Payment Link's fixed
 * "After payment" redirect for any subscription created before that
 * migration, so both attribution schemes are handled below. Also the target
 * for a one-off top-up Checkout Session (`/api/billing/credit-packs/checkout`),
 * distinguished by the `kind=topup` query param that route sets — a
 * payment-mode session has nothing subscription-shaped to reconcile, so it
 * goes through `reconcileTopUpCheckoutSession` instead.
 *
 * `returnPath` arrives as a real query param on `success_url` now (set by
 * `/api/billing/checkout`/`/api/billing/credit-packs/checkout`); the legacy
 * Payment Link flow has no per-checkout `success_url`, so for those
 * `reconcileCheckoutSession`'s own decode of `client_reference_id` is the
 * only source and the query param is absent — prefer the query param when
 * present, fall back to whatever the reconcile call resolves otherwise.
 *
 * Syncs inline (the same recovery path `/account/billing` used to run
 * itself) so the destination page's entitlements are already correct on the
 * redirect that follows — no flash of stale "upgrade"/balance UI, and the
 * success param only gets added once the sync actually landed.
 */
export async function GET(request: Request) {
	const url = new URL(request.url);
	const sessionId = url.searchParams.get("session_id");
	const returnPathParam = url.searchParams.get("returnPath");
	const creditsParam = url.searchParams.get("credits");
	const kind = url.searchParams.get("kind"); // "topup" | null (default: subscription)
	const session = await auth.api.getSession({ headers: await headers() });

	if (!session || !sessionId) {
		return NextResponse.redirect(new URL("/account/billing", appUrl()));
	}

	const profileId = await resolveProfileId(session.user.id);

	const isSafeReturnPath = (path: string) =>
		path.startsWith("/") && !path.startsWith("//") && !path.includes("://");
	const safeReturnPathParam = returnPathParam && isSafeReturnPath(returnPathParam) ? returnPathParam : null;

	try {
		if (kind === "topup") {
			const { outcome, returnPath } = await reconcileTopUpCheckoutSession(sessionId, profileId);
			const destination = new URL(safeReturnPathParam ?? returnPath, appUrl());
			if (outcome === "granted" || outcome === "already_granted") {
				destination.searchParams.set("topup", "1");
				if (creditsParam) destination.searchParams.set("credits", creditsParam);
			} else if (outcome === "unattributable" || outcome === "no_billing_account") {
				// Paid at Stripe, and nobody can be credited — the session has no
				// resolvable profile, or the buyer has no BillingAccount row to
				// write into. Say so. Silently redirecting to an unchanged
				// balance is the worst possible outcome here: the customer has
				// been charged and has no way to tell that anything went wrong,
				// which is exactly how this bug went unnoticed for as long as it
				// did. The two outcomes NOT treated as failures are the two that
				// aren't ones: `not_ready` (payment still settling — the webhook
				// finishes the job) and `mismatch` (the session belongs to a
				// different profile, which the webhook still credits correctly;
				// whoever is looking at this page simply isn't its owner and is
				// owed nothing).
				destination.searchParams.set("topup", "failed");
			}
			return NextResponse.redirect(destination);
		}

		const { outcome, returnPath } = await reconcileCheckoutSession(sessionId, profileId);
		const destination = new URL(safeReturnPathParam ?? returnPath, appUrl());
		if (outcome === "synced") {
			destination.searchParams.set("upgraded", "1");
			if (creditsParam) destination.searchParams.set("credits", creditsParam);
		} else if (outcome === "unattributable") {
			// Same reasoning as the top-up branch: a paid subscription nobody
			// can be attributed to is a real failure, and a redirect with no
			// param at all is indistinguishable from success. Much rarer here
			// than for a top-up — `createCheckoutSession` always stamps
			// `metadata.profileId` — but the silent shape is identical, so it
			// gets the same honest signal. `not_ready` and `superseded` stay
			// silent: the first means the webhook hasn't landed yet, the second
			// is a late event about a subscription this profile has already
			// replaced. Neither is anything the customer needs to act on.
			destination.searchParams.set("upgraded", "failed");
		}
		return NextResponse.redirect(destination);
	} catch (err) {
		console.error("[checkout-return] failed to reconcile checkout session", err);
		// Same reasoning as the `topup: "failed"` branch above: the customer
		// may well have paid, so land them somewhere that admits the sync
		// didn't complete rather than on a silently unchanged balance.
		const failed = new URL(safeReturnPathParam ?? "/account/billing", appUrl());
		failed.searchParams.set(kind === "topup" ? "topup" : "upgraded", "failed");
		return NextResponse.redirect(failed);
	}
}
