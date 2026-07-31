import { Sparkles } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * Links out to the Stripe Payment Link that sells "With Insights" — the
 * whole checkout flow is a Stripe-hosted page now, so this is a plain link,
 * not a fetch-then-redirect. `href` is built server-side by the caller
 * (normally `UpgradeButton`, see `../components/upgrade-button.tsx`) from
 * `process.env.STRIPE_PAYMENT_LINK_URL` plus `client_reference_id`/
 * `prefilled_email` query params — that env var is server-only, so the URL
 * has to be assembled before it reaches this client component.
 */
export function CheckoutButton({
	href,
	className,
	children = (
		<>
			<Sparkles /> Upgrade
		</>
	),
}: {
	href: string;
	className?: string;
	children?: React.ReactNode;
}) {
	return (
		<Button render={<a href={href} />} nativeButton={false} className={cn(className)}>
			{children}
		</Button>
	);
}
