"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { formatCents } from "@repo/billing/plans";
import { FeatureList } from "@/src/components/feature-list";
import { PAID_FEATURES } from "@/lib/pricing";

export type UpgradeTier = {
	id: string;
	name: string;
	unitAmountCents: number;
	credits: number;
};

/** Stable toast id — a second click while one is in flight replaces the
 * toast instead of stacking a column of them. */
const UPGRADE_TOAST = "upgrade-tier";

/**
 * The single "Upgrade" card described in docs/plans/credits-billing-migration.md
 * ("Upgrade page UI"): a dropdown tier picker whose price/credits/features
 * update live on selection, a full-width primary Upgrade button, and a
 * feature checklist headed by "<credits> credits / month". Shared between
 * `/upgrade` (the canonical entry point) and `/profile/billing`'s own upgrade/
 * switch-plan section, so the two never drift.
 *
 * `currentTierId` decides which backend call the button makes: null/undefined
 * means there's no active subscription yet, so the button starts a Checkout
 * Session (`/api/billing/checkout`); a tier id means there's an existing
 * subscriber switching plans, so it calls `/api/billing/switch-tier` instead
 * and — per "Upgrade entry points" in the plan — redirects straight to
 * `returnPath?upgraded=1` with no Stripe round-trip.
 */
export function UpgradeCard({
	tiers,
	currentTierId,
	initialTierId,
	returnPath,
}: {
	tiers: UpgradeTier[];
	currentTierId?: string | null;
	/** Preselects a tier (e.g. from /pricing's `?tier=` link) for a visitor
	 * with no subscription yet. Ignored once subscribed — `currentTierId`
	 * always wins, since switching plans should default to what you already
	 * have, not whatever you happened to click through from. */
	initialTierId?: string | null;
	returnPath: string;
}) {
	const router = useRouter();
	const isSubscribed = currentTierId != null;
	const defaultTierId =
		currentTierId ??
		(initialTierId && tiers.some((t) => t.id === initialTierId) ? initialTierId : undefined) ??
		tiers[Math.floor(tiers.length / 2)]?.id ??
		tiers[0]?.id;
	const [selectedTierId, setSelectedTierId] = useState<string | undefined>(defaultTierId);
	const [pending, setPending] = useState(false);

	const selectedTier = tiers.find((tier) => tier.id === selectedTierId);
	const sameTier = isSubscribed && selectedTierId === currentTierId;

	async function handleUpgrade() {
		if (!selectedTier) return;
		setPending(true);
		toast.loading(isSubscribed ? "Switching plan…" : "Starting checkout…", {
			id: UPGRADE_TOAST,
		});
		try {
			const endpoint = isSubscribed ? "/api/billing/switch-tier" : "/api/billing/checkout";
			const res = await fetch(endpoint, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ tierId: selectedTier.id, returnPath }),
			});
			const data: { url?: string; error?: string } = await res.json().catch(() => ({}));
			if (!res.ok) {
				throw new Error(data.error ?? "request_failed");
			}

			if (isSubscribed) {
				toast.success("Plan updated", { id: UPGRADE_TOAST });
				router.push(`${returnPath}?upgraded=1`);
				return;
			}

			if (!data.url) {
				throw new Error("missing_checkout_url");
			}
			toast.success("Redirecting to checkout…", { id: UPGRADE_TOAST });
			window.location.href = data.url;
		} catch (err) {
			console.error("[upgrade-card] failed to update plan", err);
			toast.error("Couldn't update your plan. Please try again.", { id: UPGRADE_TOAST });
			setPending(false);
		}
	}

	if (!selectedTier) return null;

	const features = [{ label: `${selectedTier.credits} credits / month` }, ...PAID_FEATURES];

	return (
		<Card>
			<CardHeader>
				<CardDescription>{isSubscribed ? "Switch plan" : "Choose your plan"}</CardDescription>
				<CardTitle className="text-2xl font-semibold tabular-nums">
					{formatCents(selectedTier.unitAmountCents)}
					<span className="text-base font-normal text-muted-foreground">/month</span>
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-6">
				<Select
					value={selectedTierId}
					onValueChange={(value) => {
						if (value) setSelectedTierId(value);
					}}
					disabled={pending}
				>
					<SelectTrigger className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{tiers.map((tier) => (
							<SelectItem key={tier.id} value={tier.id}>
								{tier.name} — {formatCents(tier.unitAmountCents)}/month
							</SelectItem>
						))}
					</SelectContent>
				</Select>

				<Button type="button" className="w-full" disabled={pending || sameTier} onClick={handleUpgrade}>
					{pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
					{sameTier ? "Current plan" : "Upgrade"}
				</Button>

				<FeatureList features={features} />
			</CardContent>
		</Card>
	);
}
