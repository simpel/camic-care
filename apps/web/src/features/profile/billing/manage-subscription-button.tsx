"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";

type PortalResponse = { url?: string; error?: string };

/**
 * POSTs /api/billing/portal and redirects to the returned Stripe Billing
 * Portal URL — scoped to cancel + payment method + invoice history only
 * (docs/plans/credits-billing-migration.md, "Backend endpoints" #3; plan
 * switching lives in the `UpgradeButton` dialog instead). The route 404s with
 * {error: "no_billing_account"} for a subscribed-looking session that
 * somehow has no BillingAccount row (should not happen in practice, but
 * handled gracefully rather than crashing).
 */
export function ManageSubscriptionButton({ className }: { className?: string }) {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleClick() {
		setPending(true);
		setError(null);
		try {
			const res = await fetch("/api/billing/portal", { method: "POST" });
			const data: PortalResponse = await res.json().catch(() => ({}));
			if (res.status === 404 && data.error === "no_billing_account") {
				setError("No billing account on file yet. Try again in a moment.");
				setPending(false);
				return;
			}
			if (!res.ok || !data.url) {
				setError("Couldn't open the billing portal. Please try again.");
				setPending(false);
				return;
			}
			window.location.href = data.url;
		} catch (err) {
			console.error("[billing-portal] failed to open", err);
			setError("Couldn't open the billing portal. Please try again.");
			setPending(false);
		}
	}

	return (
		<div className="flex flex-col items-start gap-2">
			<Button
				type="button"
				variant="outline"
				onClick={handleClick}
				disabled={pending}
				className={cn(className)}
			>
				{pending && <Loader2 className="animate-spin" />}
				Manage subscription
			</Button>
			{error && <p className="text-sm text-destructive">{error}</p>}
		</div>
	);
}
