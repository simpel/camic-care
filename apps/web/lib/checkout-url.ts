import { encodeClientReferenceId, type CheckoutReturnPath } from "@repo/billing";

/**
 * Builds the outbound URL to the Stripe Payment Link that sells "With
 * Insights" — `client_reference_id`/`prefilled_email` are Stripe-documented
 * query params on a Payment Link that carry through onto the resulting
 * Checkout Session. `client_reference_id` is packed with both the profile id
 * and `returnPath` (`encodeClientReferenceId`) — a Payment Link has one fixed
 * redirect URL (`/checkout/return`, configured in the Stripe Dashboard), not
 * a per-checkout `success_url` the way a backend-created Checkout Session
 * had, so this is the only way the return page learns which page (`/pricing`
 * or `/you/billing`) the customer actually clicked "Upgrade" on.
 * `STRIPE_PAYMENT_LINK_URL` is server-only, so this can only run
 * server-side — the caller passes the built URL down to the client
 * `CheckoutButton`. Normally called only from `UpgradeButton`
 * (`apps/web/src/components/upgrade-button.tsx`), the one shared entry point
 * for every "Upgrade" CTA in the app.
 */
export function checkoutUrl(profileId: string, email: string, returnPath: CheckoutReturnPath): string {
	const url = new URL(requirePaymentLinkUrl());
	const clientReferenceId = encodeClientReferenceId(profileId, returnPath);
	url.searchParams.set("client_reference_id", clientReferenceId);
	url.searchParams.set("prefilled_email", email);
	console.log(`[checkout-url] built ${url.toString()} (client_reference_id=${clientReferenceId})`);
	return url.toString();
}

function requirePaymentLinkUrl(): string {
	const value = process.env.STRIPE_PAYMENT_LINK_URL;
	if (!value) {
		throw new Error(
			"STRIPE_PAYMENT_LINK_URL is not set. Set it to this environment's Stripe Payment Link URL.",
		);
	}
	return value;
}
