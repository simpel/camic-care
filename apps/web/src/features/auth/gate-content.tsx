"use client";

import { Suspense, useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { DialogHeader, DialogTitle } from "@repo/ui/shadcn/components/ui/dialog";
import { APP_NAME } from "@/lib/app-name";
import { SignInForm } from "@/src/features/sign-in/sign-in-form";
import { JoinWaitlistForm } from "@/src/features/waitlist/join-waitlist-form";
import { Logo } from "@/src/components/logo";

type View = "join" | "login";

/**
 * Left-panel pitch per view. "join" is the only view where the visitor
 * hasn't already committed to something — no existing account — so it's the
 * only one that needs the full sell (heading + checklist). "login" arrives
 * with its own incentive already in hand (an existing account) — its panel
 * just confirms what's about to happen instead of re-selling the product.
 * There's no in-dialog "code" view — an invite is link-only now
 * (`/invite?code=`), so a visitor without the emailed link has nothing to
 * type here.
 */
const VIEW_PANEL: Record<
	View,
	{ heading: string; description: string; checklist?: readonly string[] }
> = {
	join: {
		heading: "Pick up right where you left it",
		description:
			"We’re onboarding gradually — your message will be waiting once you’re in.",
		checklist: [
			"Guided CBT, ACT and DBT techniques",
			"Mood check-ins with trends over time",
			"Private — nothing shared, ever",
		],
	},
	login: {
		heading: "Welcome back",
		description: "Sign in to pick up right where you left off.",
	},
};

/**
 * The pre-launch gate's actual content — the waitlist pitch plus its
 * switchable login view — pulled out of JoinWaitlistDialog so any surface
 * that gates on the waitlist can reuse it, not just the homepage composer's
 * Dialog. TechniqueCta's logged-out sheet (technique-cta.tsx) is the second
 * caller: same gate, same two flows, just presented inside a Sheet instead of
 * a Dialog since the technique page already opened one for the (eventual)
 * session.
 *
 * `open` resets the view back to "join" whenever the host toggles it back
 * open — the same behavior JoinWaitlistDialog used to get for free from its
 * own onOpenChange, now needed explicitly since this component no longer
 * owns that lifecycle.
 */
export function AuthGateContent({
	open,
	initialView = "join",
	loginRedirectTo,
}: {
	open: boolean;
	/** Which of the two flows to land on when the gate opens — a caller that
	 * wants a sign-in shortcut can skip past the waitlist pitch. Defaults to
	 * "join" for callers with no signal either way. */
	initialView?: View;
	/** Passed straight to SignInForm's `redirectTo` — where a successful
	 * magic-link/Google sign-in should land. Omit to fall back to that
	 * form's own default (`/you`). */
	loginRedirectTo?: string;
}) {
	const [view, setView] = useState<View>(initialView);

	useEffect(() => {
		if (open) setView(initialView);
	}, [open, initialView]);

	const panel = VIEW_PANEL[view];

	return (
		<div className="grid grid-cols-1 sm:grid-cols-2">
			<div className="flex flex-col gap-6 bg-secondary p-8">
				<Logo />
				<div className="flex flex-col gap-2">
					<h2 className="text-lg font-medium text-foreground">{panel.heading}</h2>
					<p className="text-sm text-muted-foreground">{panel.description}</p>
				</div>
				{panel.checklist && (
					<ul className="flex flex-col gap-3">
						{panel.checklist.map((line) => (
							<li key={line} className="flex items-start gap-2 text-sm text-muted-foreground">
								<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-foreground" />
								{line}
							</li>
						))}
					</ul>
				)}
			</div>
			<div className="flex flex-col gap-8 p-8">
				{view === "join" && <JoinView onPickLogin={() => setView("login")} />}
				{view === "login" && <LoginView onBack={() => setView("join")} redirectTo={loginRedirectTo} />}
			</div>
		</div>
	);
}

function JoinView({ onPickLogin }: { onPickLogin: () => void }) {
	return (
		<>
			<DialogHeader className="items-start pr-8">
				<DialogTitle>Join the waiting list</DialogTitle>
			</DialogHeader>

			<JoinWaitlistForm variant="stacked" />

			<div className="flex flex-col gap-2 text-sm text-muted-foreground">
				<button type="button" onClick={onPickLogin} className="text-left underline underline-offset-2">
					Already have an account? Log in
				</button>
			</div>
		</>
	);
}

function LoginView({ onBack, redirectTo }: { onBack: () => void; redirectTo?: string }) {
	return (
		<>
			<DialogHeader className="items-start pr-8">
				<DialogTitle>Sign in to continue</DialogTitle>
			</DialogHeader>
			<Suspense>
				<SignInForm variant="dialog" redirectTo={redirectTo} />
			</Suspense>
			<button
				type="button"
				onClick={onBack}
				className="text-left text-sm text-muted-foreground underline underline-offset-2"
			>
				Back
			</button>
		</>
	);
}
