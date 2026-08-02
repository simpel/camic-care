"use client";

import { Suspense } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/shadcn/components/ui/dialog";
import { SignInForm } from "@/src/features/sign-in/sign-in-form";

/**
 * Hitting send on the logged-out homepage composer with no session opens
 * this dialog over the startpage (#118) rather than navigating to
 * `/sign-in` — the composer/greeting dim behind it, and the typed message
 * (already stashed in `sessionStorage` by the caller before this opens) is
 * waiting to be replayed once sign-in completes. Wraps `SignInForm`'s
 * `dialog` variant, which reuses the exact same magic-link + Google logic
 * as the standalone `/sign-in` page.
 */
export function SignInDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-sm">
				<DialogHeader>
					<DialogTitle>Sign in to continue</DialogTitle>
					<DialogDescription>
						Sign in and your message picks up right where you left it.
					</DialogDescription>
				</DialogHeader>
				<Suspense>
					<SignInForm variant="dialog" />
				</Suspense>
			</DialogContent>
		</Dialog>
	);
}
