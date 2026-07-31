import { headers } from "next/headers";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { resolveProfileId } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { auth } from "@/lib/auth";
import { checkoutUrl } from "@/lib/checkout-url";
import { CheckoutButton } from "./checkout-button";

/**
 * THE single "Upgrade" CTA — every surface that offers the paid plan renders
 * this instead of hand-rolling its own button, so the label, the icon, and
 * the destination can't drift apart from each other. Always reads "Upgrade"
 * and always leads to the Stripe Payment Link (via `CheckoutButton`), never
 * to `/pricing` as an intermediate stop.
 *
 * `returnPath` is the page this button is rendered on — packed into the
 * Payment Link's `client_reference_id` (see `@repo/billing`'s
 * `encodeClientReferenceId`) so `/checkout/return` sends the browser back to
 * wherever the upgrade was actually started, not a fixed page.
 *
 * Signed-out and anonymous sessions can't check out (no email to prefill,
 * and anonymous accounts must create a real one first), so this falls back
 * to a plain sign-in link — still labelled "Upgrade" so the CTA never
 * changes wording depending on auth state.
 */
export async function UpgradeButton({
	returnPath,
	className,
}: {
	returnPath: string;
	className?: string;
}) {
	const session = await auth.api.getSession({ headers: await headers() });

	if (!session || session.user.isAnonymous) {
		return (
			<Button render={<Link href="/sign-in" />} nativeButton={false} className={className}>
				<Sparkles /> Upgrade
			</Button>
		);
	}

	const profileId = await resolveProfileId(session.user.id);
	return (
		<CheckoutButton
			href={checkoutUrl(profileId, session.user.email, returnPath)}
			className={className}
		/>
	);
}
