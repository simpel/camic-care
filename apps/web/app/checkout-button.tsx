"use client";

import { useState } from "react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { PAID_PLAN_NAME } from "@/lib/pricing";

type CheckoutResponse = { url?: string; error?: string; message?: string };

/**
 * POSTs /api/stripe/checkout and redirects the browser to the returned
 * Stripe Checkout URL. Shared between /pricing (signed-in, free -> paid
 * upsell) and /you/billing (same upsell, shown when not subscribed)
 * so the request/redirect/error handling only lives in one place.
 *
 * The route itself already rejects unauthenticated and anonymous sessions
 * (401 / 403 with a `message`) — callers of this button are expected to
 * only render it for a signed-in, non-anonymous, not-yet-paid user, but any
 * `{error, message}` response is still surfaced here as a fallback.
 */
export function CheckoutButton({
	className,
	children = `Upgrade — ${PAID_PLAN_NAME}`,
}: {
	className?: string;
	children?: React.ReactNode;
}) {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleClick() {
		setPending(true);
		setError(null);
		try {
			const res = await fetch("/api/stripe/checkout", { method: "POST" });
			const data: CheckoutResponse = await res.json().catch(() => ({}));
			if (!res.ok || data.error || !data.url) {
				setError(data.message ?? "Couldn't start checkout. Please try again.");
				setPending(false);
				return;
			}
			window.location.href = data.url;
		} catch (err) {
			console.error("[checkout] failed to start", err);
			setError("Couldn't start checkout. Please try again.");
			setPending(false);
		}
	}

	return (
		<div className="flex flex-col items-start gap-2">
			<Button type="button" onClick={handleClick} disabled={pending} className={cn(className)}>
				{pending ? "Redirecting…" : children}
			</Button>
			{error && <p className="text-sm text-destructive">{error}</p>}
		</div>
	);
}
