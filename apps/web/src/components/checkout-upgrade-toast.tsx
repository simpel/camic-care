"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PAID_PLAN_NAME } from "@/lib/pricing";

/**
 * Fires the "subscription started" toast when `/checkout/return` sends the
 * customer back here with `?upgraded=1`, then strips the param so refreshing
 * the page doesn't re-toast. Mount on every page `CheckoutButton` can be
 * clicked from (`/profile/billing`) — those pages already hide their
 * upgrade UI once the subscription exists, which it does by the time this
 * param is set (`/checkout/return` syncs the subscription before redirecting).
 */
export function CheckoutUpgradeToast() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();

	useEffect(() => {
		if (searchParams.get("upgraded") !== "1") return;
		const credits = searchParams.get("credits");
		toast.success(
			credits
				? `Subscription started — ${credits} credits/month, welcome to ${PAID_PLAN_NAME}!`
				: `Subscription started — welcome to ${PAID_PLAN_NAME}!`
		);
		router.replace(pathname, { scroll: false });
	}, [searchParams, router, pathname]);

	return null;
}
