"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { DialogHeader, DialogTitle } from "@repo/ui/shadcn/components/ui/dialog";
import { SignInForm } from "@/src/features/sign-in/sign-in-form";
import { JoinWaitlistForm } from "@/src/features/waitlist/join-waitlist-form";

type View = "join" | "login";

/**
 * Pre-launch auth gate content: ultra-minimal single-column waitlist signup
 * plus its switchable in-dialog login view.
 *
 * `open` resets the view back to "join" whenever the host toggles it open.
 */
export function AuthGateContent({
	open,
	initialView = "join",
	loginRedirectTo,
}: {
	open: boolean;
	initialView?: View;
	loginRedirectTo?: string;
}) {
	const [view, setView] = useState<View>(initialView);

	useEffect(() => {
		if (open) setView(initialView);
	}, [open, initialView]);

	if (view === "login") {
		return (
			<div className="flex flex-col gap-6 p-6 sm:p-8 max-w-md mx-auto w-full">
				<DialogHeader className="items-start">
					<DialogTitle>Sign in to continue</DialogTitle>
				</DialogHeader>
				<Suspense>
					<SignInForm variant="dialog" redirectTo={loginRedirectTo} />
				</Suspense>
				<button
					type="button"
					onClick={() => setView("join")}
					className="text-left text-sm text-muted-foreground underline underline-offset-2"
				>
					Back to waitlist
				</button>
			</div>
		);
	}

	const signInHref = loginRedirectTo
		? `/sign-in?redirectTo=${encodeURIComponent(loginRedirectTo)}`
		: "/sign-in";

	return (
		<div className="flex flex-col gap-6 p-6 sm:p-8 max-w-md mx-auto w-full">
			<div className="flex flex-col gap-1.5 text-left">
				<h2 className="text-xl font-semibold tracking-tight text-foreground">
					Join the waiting list
				</h2>
				<p className="text-sm text-muted-foreground">
					We’re onboarding members gradually. Enter your email for early access.
				</p>
			</div>

			<JoinWaitlistForm variant="stacked" buttonText="Join waitlist" placeholder="name@company.com" />

			<div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
				<button
					type="button"
					onClick={() => setView("login")}
					className="hover:text-foreground underline underline-offset-4 transition-colors text-left"
				>
					Already have an account? Log in
				</button>
				<Link
					href={signInHref}
					className="hover:text-foreground underline underline-offset-4 transition-colors text-right"
				>
					Go to /sign-in →
				</Link>
			</div>
		</div>
	);
}
