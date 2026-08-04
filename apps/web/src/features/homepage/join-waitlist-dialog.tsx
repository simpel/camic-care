"use client";

import { Dialog, DialogContent } from "@repo/ui/shadcn/components/ui/dialog";
import { AuthGateContent } from "@/src/features/auth/gate-content";

/**
 * Pre-launch replacement for the composer's send-while-signed-out dialog
 * (was a bare `SignInForm`, see `sign-in-dialog.tsx`): the product is still
 * gated behind the waitlist (`proxy.ts`), so surfacing a self-serve
 * magic-link/Google sign-up here just re-opens the exact hole that gate
 * exists to close. Defers to `AuthGateContent` for the pitch plus its
 * `code`/`login` switchable views — the two groups who legitimately
 * shouldn't be asked to join: someone holding an invite code, and an
 * existing account holder. `/waitlist` and `/invite` remain as standalone
 * pages (linked from emails, the site gate's own redirect, etc.) — this is
 * purely an in-dialog echo of that flow so a mid-composer visitor doesn't
 * lose their typed message to a full navigation.
 */
export function JoinWaitlistDialog({
	open,
	onOpenChange,
	initialView,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Forwarded to `AuthGateContent` — lets a caller that already knows
	 * which flow the visitor wants (e.g. a "Sign in" trigger) skip the
	 * waitlist pitch and land straight on that view. */
	initialView?: "join" | "code" | "login";
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="overflow-hidden p-0 text-base container-chat sm:max-w-prose"
				initialFocus={(interactionType) => interactionType !== "touch"}
			>
				<AuthGateContent
					open={open}
					initialView={initialView}
					onCodeRedeemed={() => onOpenChange(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}
