"use client";

import { useState, type ComponentProps } from "react";
import { usePathname } from "next/navigation";
import { Coins, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import { TopUpCard, type CreditPackOption } from "@/src/features/billing/topup-card";

type CreditPacksResponse = { packs: CreditPackOption[] };

/**
 * THE "Buy credits" CTA — every surface that offers a one-off top-up renders
 * this instead of hand-rolling its own button, mirroring `UpgradeButton`'s
 * role for subscriptions. Opens a dialog with the pack picker (`TopUpCard`)
 * rather than navigating anywhere; the dialog fetches the pack catalog
 * itself (`/api/billing/credit-packs`) on open, since this button can be
 * rendered from anywhere. Unlike `UpgradeButton`, every pack purchase leaves
 * the app for Stripe Checkout — there's no in-place "switch" outcome to
 * report back, so there's no `onUpgraded`-style callback here.
 */
export function BuyCreditsButton({
	className,
	returnPath,
	variant,
	size,
}: {
	className?: string;
	/** Where Stripe Checkout returns to after payment. Defaults to the
	 * current page. */
	returnPath?: string;
	variant?: ComponentProps<typeof Button>["variant"];
	size?: ComponentProps<typeof Button>["size"];
}) {
	const pathname = usePathname();
	const [open, setOpen] = useState(false);
	const [loading, setLoading] = useState(false);
	const [data, setData] = useState<CreditPacksResponse | null>(null);

	function handleOpenChange(nextOpen: boolean) {
		setOpen(nextOpen);
		if (nextOpen && !data && !loading) {
			setLoading(true);
			fetch("/api/billing/credit-packs")
				.then((res) => res.json())
				.then((json: CreditPacksResponse) => setData(json))
				.finally(() => setLoading(false));
		}
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogTrigger
				render={<Button className={className} variant={variant} size={size} />}
				nativeButton={true}
			>
				<Coins /> Buy credits
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Buy credits</DialogTitle>
					<DialogDescription>A one-time top-up, on top of whatever plan you&rsquo;re on.</DialogDescription>
				</DialogHeader>
				{!data ? (
					<div className="flex items-center justify-center py-8">
						<Loader2 className="size-5 animate-spin text-muted-foreground" />
					</div>
				) : (
					<TopUpCard packs={data.packs} returnPath={returnPath ?? pathname} bare />
				)}
			</DialogContent>
		</Dialog>
	);
}
