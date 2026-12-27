"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Coins, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { formatCents } from "@repo/billing/plans";
import { signInUrl } from "@/lib/redirect";

export type CreditPackOption = {
	id: string;
	name: string;
	unitAmountCents: number;
	credits: number;
};

/** Stable toast id — a second click while one is in flight replaces the
 * toast instead of stacking a column of them. */
const TOPUP_TOAST = "buy-credits";

/**
 * A one-off credit top-up picker: a grid of `CreditPack` buttons, each
 * starting its own `mode: "payment"` Checkout Session immediately on click —
 * no plan-switch semantics, no "current pack" state, unlike `UpgradeCard`.
 * Shared between `BuyCreditsButton`'s dialog and any page that wants to
 * embed the picker directly.
 */
export function TopUpCard({
	packs,
	returnPath,
	bare = false,
}: {
	packs: CreditPackOption[];
	returnPath: string;
	/** Skips the `Card` chrome for use inside a `Dialog`, which already
	 * supplies its own surface/padding. */
	bare?: boolean;
}) {
	const [pendingPackId, setPendingPackId] = useState<string | null>(null);

	async function handleBuy(pack: CreditPackOption) {
		setPendingPackId(pack.id);
		toast.loading(`Starting checkout for ${pack.credits} credits…`, { id: TOPUP_TOAST });
		try {
			const res = await fetch("/api/billing/credit-packs/checkout", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ packId: pack.id, returnPath }),
			});
			if (res.status === 401) {
				window.location.href = signInUrl(returnPath);
				return;
			}
			const data: { url?: string; error?: string } = await res.json().catch(() => ({}));
			if (!res.ok || !data.url) {
				throw new Error(data.error ?? "request_failed");
			}
			toast.success("Redirecting to checkout…", { id: TOPUP_TOAST });
			window.location.href = data.url;
		} catch (err) {
			console.error("[topup-card] failed to start checkout", err);
			toast.error("Couldn't start checkout. Please try again.", { id: TOPUP_TOAST });
			setPendingPackId(null);
		}
	}

	if (packs.length === 0) {
		return (
			<p className="text-sm text-muted-foreground">No credit packs are available right now.</p>
		);
	}

	const body = (
		<div className="grid grid-cols-2 gap-3">
			{packs.map((pack) => (
				<Button
					key={pack.id}
					type="button"
					variant="outline"
					className="h-auto flex-col gap-1 py-4"
					disabled={pendingPackId !== null}
					onClick={() => handleBuy(pack)}
				>
					{pendingPackId === pack.id ? (
						<Loader2 className="animate-spin" />
					) : (
						<span className="text-lg font-semibold tabular-nums">{pack.credits} credits</span>
					)}
					<span className="text-sm text-muted-foreground">{formatCents(pack.unitAmountCents)}</span>
				</Button>
			))}
		</div>
	);

	if (bare) {
		return body;
	}

	return (
		<Card>
			<CardHeader>
				<CardDescription>Buy credits</CardDescription>
				<CardTitle className="text-2xl font-semibold flex items-center gap-2">
					<Coins className="size-6" /> One-time top-up
				</CardTitle>
			</CardHeader>
			<CardContent>{body}</CardContent>
		</Card>
	);
}
