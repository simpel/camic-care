import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * THE single "Upgrade" CTA — every surface that offers the paid plan renders
 * this instead of hand-rolling its own button, so the label, the icon, and
 * the destination can't drift apart from each other.
 *
 * A plain link to `/upgrade?returnPath=...` (docs/plans/credits-billing-migration.md,
 * "Upgrade entry points + return-to-origin flow") — `/upgrade` is now the
 * canonical entry point for every "Upgrade" CTA in the app, and it owns the
 * auth-branching (anonymous → `/sign-in`) and paid-vs-unpaid branching
 * (Checkout vs. direct switch-tier call) this component used to do itself
 * back when checkout was a Stripe Payment Link with no server-side session
 * creation to redirect through.
 */
export function UpgradeButton({
	returnPath,
	className,
}: {
	returnPath: string;
	className?: string;
}) {
	return (
		<Button
			render={<Link href={`/upgrade?returnPath=${encodeURIComponent(returnPath)}`} />}
			nativeButton={false}
			className={className}
		>
			<Sparkles /> Upgrade
		</Button>
	);
}
