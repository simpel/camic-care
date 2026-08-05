"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Sparkles, TrendingDown } from "lucide-react";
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
import { signInUrl } from "@/lib/redirect";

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
 * `UpgradeButton`'s dialog (the canonical entry point, used everywhere else
 * in the app) and `/profile/billing`'s own inline upgrade/switch-plan
 * section, so the two never drift.
 *
 * `currentTierId` decides which backend call the button makes: null/undefined
 * means there's no active subscription yet, so the button starts a Checkout
 * Session (`/api/billing/checkout`) — the one case that still leaves the app
 * (to Stripe); a tier id means there's an existing subscriber switching
 * plans, so it calls `/api/billing/switch-tier` instead, no Stripe round-trip.
 *
 * Every upgrade/switch-plan surface is a dialog now (`UpgradeButton`), not a
 * page — `onUpgraded` is how a switch reports success back to whatever
 * opened the dialog (close it, toast, refresh) instead of this component
 * navigating anywhere itself. Omit it to fall back to the original
 * `/profile/billing`-embedded behaviour of pushing `returnPath?upgraded=1`.
 */
export function UpgradeCard({
	tiers,
	currentTierId,
	initialTierId,
	returnPath,
	onUpgraded,
	bare = false,
}: {
	tiers: UpgradeTier[];
	currentTierId?: string | null;
	/** Preselects a tier (e.g. from a `?tier=` query param) for a visitor
	 * with no subscription yet. Ignored once subscribed — `currentTierId`
	 * always wins, since switching plans should default to what you already
	 * have, not whatever you happened to click through from. */
	initialTierId?: string | null;
	returnPath: string;
	/** Called after a successful tier switch (never after Checkout, which
	 * always leaves the page for Stripe regardless). */
	onUpgraded?: () => void;
	/** Skips the `Card` chrome for use inside a `Dialog`, which already
	 * supplies its own surface/padding. */
	bare?: boolean;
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
	const currentTier = tiers.find((tier) => tier.id === currentTierId);
	const sameTier = isSubscribed && selectedTierId === currentTierId;
	// Price, not credits, decides the direction — the two happen to move
	// together in this catalog, but price is the one Stripe actually bills on.
	const isDowngrade =
		isSubscribed &&
		!!currentTier &&
		!!selectedTier &&
		selectedTier.unitAmountCents < currentTier.unitAmountCents;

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
			if (res.status === 401) {
				window.location.href = signInUrl(returnPath);
				return;
			}
			const data: { url?: string; error?: string } = await res.json().catch(() => ({}));
			if (!res.ok) {
				throw new Error(data.error ?? "request_failed");
			}

			if (isSubscribed) {
				toast.success(`Switched to ${selectedTier.credits} credits/month`, { id: UPGRADE_TOAST });
				if (onUpgraded) {
					onUpgraded();
				} else {
					router.push(`${returnPath}?upgraded=1`);
				}
				setPending(false);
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

	const body = (
		<>
			<Select
				value={selectedTierId}
				onValueChange={(value) => {
					if (value) setSelectedTierId(value);
				}}
				disabled={pending}
			>
				<SelectTrigger className="w-full">
					<SelectValue>
						{(value: string | null) => {
							const tier = tiers.find((t) => t.id === value);
							return tier ? `${tier.credits} credits — ${formatCents(tier.unitAmountCents)}/month` : "";
						}}
					</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{tiers.map((tier) => (
						<SelectItem key={tier.id} value={tier.id}>
							{tier.credits} credits — {formatCents(tier.unitAmountCents)}/month
						</SelectItem>
					))}
				</SelectContent>
			</Select>

			<Button type="button" className="w-full" disabled={pending || sameTier} onClick={handleUpgrade}>
				{pending ? (
					<Loader2 className="animate-spin" />
				) : isDowngrade ? (
					<TrendingDown />
				) : (
					<Sparkles />
				)}
				{sameTier
					? "Current plan"
					: `${isDowngrade ? "Downgrade" : "Upgrade"} to ${selectedTier.credits} credits/month`}
			</Button>

			<FeatureList features={features} />
		</>
	);

	const price = (
		<CardTitle className="text-2xl font-semibold tabular-nums">
			{formatCents(selectedTier.unitAmountCents)}
			<span className="text-base font-normal text-muted-foreground">/month</span>
		</CardTitle>
	);

	if (bare) {
		return (
			<div className="flex flex-col gap-6">
				{price}
				{body}
			</div>
		);
	}

	return (
		<Card>
			<CardHeader>
				<CardDescription>{isSubscribed ? "Switch plan" : "Choose your plan"}</CardDescription>
				{price}
			</CardHeader>
			<CardContent className="flex flex-col gap-6">{body}</CardContent>
		</Card>
	);
}
