"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/**
 * Fires the "subscription started"/"credits added" toast when
 * `/checkout/return` sends the customer back here with `?upgraded=1` or
 * `?topup=1`, then strips the param so refreshing the page doesn't re-toast.
 * Mounted in the root layout, so it covers every page `UpgradeButton`/
 * `BuyCreditsButton` can be clicked from — those pages already reflect the
 * new subscription/balance by the time either param is set
 * (`/checkout/return` syncs before redirecting).
 *
 * Either param can also arrive as `failed`, which is the case that matters
 * most: the customer has been charged at Stripe and the grant/sync did not
 * land. Without this branch the redirect is indistinguishable from success —
 * back on the page, no toast, balance unchanged — which is precisely how a
 * top-up that never credited anyone looked like it had worked.
 */
export function CheckoutUpgradeToast() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();

	useEffect(() => {
		const upgraded = searchParams.get("upgraded");
		const topup = searchParams.get("topup");
		if (!upgraded && !topup) return;

		const credits = searchParams.get("credits");
		if (upgraded === "failed" || topup === "failed") {
			toast.error(
				topup === "failed"
					? "Your payment went through, but we couldn't add the credits. Contact support and we'll sort it out — you won't be charged twice."
					: "Your payment went through, but we couldn't finish setting up your subscription. Contact support and we'll sort it out.",
				{ duration: 15000 }
			);
		} else if (upgraded === "1") {
			toast.success(
				credits
					? `Subscription started: ${credits} credits/month. Welcome aboard!`
					: `Subscription started. Welcome aboard!`
			);
		} else if (topup === "1") {
			toast.success(credits ? `${credits} credits added to your account!` : "Credits added to your account!");
		} else {
			return;
		}
		router.replace(pathname, { scroll: false });
	}, [searchParams, router, pathname]);

	return null;
}
