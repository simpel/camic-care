"use client";

import { Dialog, DialogContent } from "@repo/ui/shadcn/components/ui/dialog";
import { AuthGateContent } from "@/src/features/auth/gate-content";

/**
 * Pre-launch replacement for the composer's send-while-signed-out dialog:
 * the product is still gated behind an invite, so surfacing a self-serve
 * magic-link/Google sign-up here echoes that gate. Defers to `AuthGateContent`
 * for the pitch plus its `login` switchable view.
 */
export function JoinWaitlistDialog({
	open,
	onOpenChange,
	initialView,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Forwarded to `AuthGateContent` — lets a caller that already knows the
	 * visitor wants to log in skip the waitlist pitch and land straight on that view. */
	initialView?: "join" | "login";
}) {
	return (
		// `disablePointerDismissal`: the homepage is taller than the viewport once
		// logged out (the features section below the fold), and Base UI's touch
		// outside-press dismissal is "sloppy" — a touchstart on the backdrop
		// followed by >10px of touchmove closes the dialog, indistinguishable from
		// a finger trying to scroll the page behind it. Without this, dragging to
		// scroll the homepage dismissed the dialog first, then scrolled the
		// now-unlocked page underneath. Escape and the close button still work.
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent
				className="overflow-hidden p-0 text-base sm:max-w-md"
				initialFocus={(interactionType) => interactionType !== "touch"}
			>
				<AuthGateContent open={open} initialView={initialView} />
			</DialogContent>
		</Dialog>
	);
}
