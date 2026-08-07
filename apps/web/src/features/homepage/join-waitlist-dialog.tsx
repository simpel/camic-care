"use client";

import { Dialog, DialogContent } from "@repo/ui/shadcn/components/ui/dialog";
import { AuthGateContent } from "@/src/features/auth/gate-content";

/**
 * Pre-launch replacement for the composer's send-while-signed-out dialog
 * (was a bare `SignInForm`, see `sign-in-dialog.tsx`): the product is still
 * gated behind an invite (see lib/auth.ts's `user.create.before` hook), so
 * surfacing a self-serve magic-link/Google sign-up here just re-opens the
 * exact hole that gate exists to close. Defers to `AuthGateContent` for the
 * pitch plus its `login` switchable view — an existing account holder is the
 * one group that legitimately shouldn't be asked to join. Invites are
 * link-only (`/invite?code=`) and never typed in-dialog, so there's no
 * "code" view here — a visitor without the emailed link has nothing to enter.
 * `/waitlist` and `/invite` remain as standalone pages (linked from emails,
 * etc.) — this is purely an in-dialog echo of the waitlist pitch so a
 * mid-composer visitor doesn't lose their typed message to a full
 * navigation.
 */
export function JoinWaitlistDialog({
	open,
	onOpenChange,
	initialView,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Forwarded to `AuthGateContent` — lets a caller that already knows the
	 * visitor wants to log in (e.g. a "Sign in" trigger) skip the waitlist
	 * pitch and land straight on that view. */
	initialView?: "join" | "login";
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="overflow-hidden p-0 text-base container-narrow sm:max-w-prose"
				initialFocus={(interactionType) => interactionType !== "touch"}
			>
				<AuthGateContent open={open} initialView={initialView} />
			</DialogContent>
		</Dialog>
	);
}
