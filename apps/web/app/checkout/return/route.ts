import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { resolveProfileId } from "@repo/db/queries";
import { reconcileCheckoutSession } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
	return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

/**
 * The fixed redirect target configured on the Stripe Payment Link itself
 * (Dashboard → Payment Link → "After payment") — a Payment Link has one
 * static redirect URL, not a per-checkout `success_url`, so every checkout
 * lands here first and gets sent on to wherever it actually started
 * (`/pricing` or `/you/billing`, packed into `client_reference_id` by
 * `checkout-url.ts` and unpacked by `reconcileCheckoutSession`).
 *
 * Syncs the subscription inline (the same recovery path `/you/billing` used
 * to run itself) so the destination page's entitlements are already correct
 * on the redirect that follows — no flash of stale "upgrade" UI, and
 * `?upgraded=1` only gets added once the sync actually landed.
 */
export async function GET(request: Request) {
	const url = new URL(request.url);
	const sessionId = url.searchParams.get("session_id");
	const session = await auth.api.getSession({ headers: await headers() });

	if (!session || !sessionId) {
		return NextResponse.redirect(new URL("/you/billing", appUrl()));
	}

	const profileId = await resolveProfileId(session.user.id);

	try {
		const { outcome, returnPath } = await reconcileCheckoutSession(sessionId, profileId);
		const destination = new URL(returnPath, appUrl());
		if (outcome === "synced") {
			destination.searchParams.set("upgraded", "1");
		}
		return NextResponse.redirect(destination);
	} catch (err) {
		console.error("[checkout-return] failed to reconcile checkout session", err);
		return NextResponse.redirect(new URL("/you/billing", appUrl()));
	}
}
