"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/**
 * Fires the "subscription started"/"credits added" toast when
 * `/checkout/return` sends the customer back here with `?upgraded=1` or
 * `?topup=1`, then strips the param so refreshing the page doesn't re-toast.
 * Mount on every page `UpgradeButton`/`BuyCreditsButton` can be clicked from
 * (`/account/billing`) — those pages already reflect the new subscription/
 * balance by the time either param is set (`/checkout/return` syncs before
 * redirecting).
 */
export function CheckoutUpgradeToast() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();

	useEffect(() => {
		const upgraded = searchParams.get("upgraded") === "1";
		const topup = searchParams.get("topup") === "1";
		if (!upgraded && !topup) return;

		const credits = searchParams.get("credits");
		if (upgraded) {
			toast.success(
				credits
					? `Subscription started — ${credits} credits/month. Welcome aboard!`
					: `Subscription started — welcome aboard!`
			);
		} else {
			toast.success(credits ? `${credits} credits added to your account!` : "Credits added to your account!");
		}
		router.replace(pathname, { scroll: false });
	}, [searchParams, router, pathname]);

	return null;
}
