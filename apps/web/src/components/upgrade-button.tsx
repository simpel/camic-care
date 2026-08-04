"use client";

import { useState, type ComponentProps } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Sparkles, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import { UpgradeCard, type UpgradeTier } from "@/src/features/billing/upgrade-card";

type TiersResponse = { tiers: UpgradeTier[]; currentTierId: string | null };

/**
 * THE single "Upgrade" CTA — every surface that offers a paid plan or a plan
 * switch renders this instead of hand-rolling its own button, so the label,
 * the icon, and the flow can't drift apart from each other.
 *
 * Opens a dialog with the tier picker (`UpgradeCard`) rather than navigating
 * to a page — there is no `/upgrade` route anymore. The dialog fetches the
 * tier catalog and the caller's current tier itself (`/api/billing/tiers`)
 * on open, since this button can be rendered from anywhere (a page that
 * already has that data server-side, like `/profile/billing`, renders
 * `UpgradeCard` directly instead of going through this button). Choosing a
 * paid tier for the first time still leaves the app for Stripe Checkout —
 * that's the one case that isn't "a page", by design.
 */
export function UpgradeButton({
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
	const router = useRouter();
	const pathname = usePathname();
	const [open, setOpen] = useState(false);
	const [loading, setLoading] = useState(false);
	const [data, setData] = useState<TiersResponse | null>(null);

	function handleOpenChange(nextOpen: boolean) {
		setOpen(nextOpen);
		if (nextOpen && !data && !loading) {
			setLoading(true);
			fetch("/api/billing/tiers")
				.then((res) => res.json())
				.then((json: TiersResponse) => setData(json))
				.finally(() => setLoading(false));
		}
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogTrigger
				render={<Button className={className} variant={variant} size={size} />}
				nativeButton={false}
			>
				<Sparkles /> Upgrade
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{data?.currentTierId ? "Switch plan" : "Upgrade"}</DialogTitle>
					<DialogDescription>
						{data?.currentTierId
							? "Change your plan — credits update at your next renewal, or right away on an upgrade."
							: "More credits for AI chat, insights, and reports — everything else is already included."}
					</DialogDescription>
				</DialogHeader>
				{!data ? (
					<div className="flex items-center justify-center py-8">
						<Loader2 className="size-5 animate-spin text-muted-foreground" />
					</div>
				) : (
					<UpgradeCard
						tiers={data.tiers}
						currentTierId={data.currentTierId}
						returnPath={returnPath ?? pathname}
						bare
						onUpgraded={() => {
							setOpen(false);
							router.refresh();
						}}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
