import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { resolveProfileId } from "@repo/db/queries";
import { reconcileCheckoutSession } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
	return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

/**
 * The `success_url` target for a backend-created Checkout Session
 * (`/api/billing/checkout`, docs/plans/credits-billing-migration.md
 * "Backend endpoints" #1) — also still the Stripe Payment Link's fixed
 * "After payment" redirect for any subscription created before that
 * migration, so both attribution schemes are handled below.
 *
 * `returnPath` arrives as a real query param on `success_url` now (set by
 * `/api/billing/checkout`); the legacy Payment Link flow has no per-checkout
 * `success_url`, so for those `reconcileCheckoutSession`'s own decode of
 * `client_reference_id` is the only source and the query param is absent —
 * prefer the query param when present, fall back to whatever
 * `reconcileCheckoutSession` resolves otherwise.
 *
 * Syncs the subscription inline (the same recovery path `/profile/billing` used
 * to run itself) so the destination page's entitlements are already correct
 * on the redirect that follows — no flash of stale "upgrade" UI, and
 * `?upgraded=1` only gets added once the sync actually landed.
 */
export async function GET(request: Request) {
	const url = new URL(request.url);
	const sessionId = url.searchParams.get("session_id");
	const returnPathParam = url.searchParams.get("returnPath");
	const creditsParam = url.searchParams.get("credits");
	const session = await auth.api.getSession({ headers: await headers() });

	if (!session || !sessionId) {
		return NextResponse.redirect(new URL("/profile/billing", appUrl()));
	}

	const profileId = await resolveProfileId(session.user.id);

	const isSafeReturnPath = (path: string) =>
		path.startsWith("/") && !path.startsWith("//") && !path.includes("://");

	try {
		const { outcome, returnPath } = await reconcileCheckoutSession(sessionId, profileId);
		const safeReturnPathParam = returnPathParam && isSafeReturnPath(returnPathParam) ? returnPathParam : null;
		const destination = new URL(safeReturnPathParam ?? returnPath, appUrl());
		if (outcome === "synced") {
			destination.searchParams.set("upgraded", "1");
			if (creditsParam) destination.searchParams.set("credits", creditsParam);
		}
		return NextResponse.redirect(destination);
	} catch (err) {
		console.error("[checkout-return] failed to reconcile checkout session", err);
		return NextResponse.redirect(new URL("/profile/billing", appUrl()));
	}
}
