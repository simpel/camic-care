"use client";

import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Send, Ticket } from "lucide-react";
import { toast } from "sonner";
import { DialogHeader, DialogTitle } from "@repo/ui/shadcn/components/ui/dialog";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { WordMark } from "@repo/ui/components/word-mark";
import { APP_NAME } from "@/lib/app-name";
import { SignInForm } from "@/src/features/sign-in/sign-in-form";
import { joinWaitlist } from "@/src/features/waitlist/actions";
import { redeemCode } from "@/src/features/invite/actions";

type View = "join" | "code" | "login";

/**
 * Left-panel pitch per view. "join" is the only view where the visitor
 * hasn't already committed to something — no code, no existing account —
 * so it's the only one that needs the full sell (heading + checklist). The
 * other two arrive with their own incentive already in hand (a code in an
 * email, an existing account) — their panel just confirms what's about to
 * happen instead of re-selling the product.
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
	code: {
		heading: "You’re on the list",
		description: "Enter the code from your email and you’re straight in.",
	},
	login: {
		heading: "Welcome back",
		description: "Sign in to pick up right where you left off.",
	},
};

/**
 * The pre-launch gate's actual content — the waitlist pitch plus its two
 * switchable views (an invite code, an existing account) — pulled out of
 * JoinWaitlistDialog so any surface that gates on the waitlist can reuse it,
 * not just the homepage composer's Dialog. TechniqueCta's logged-out sheet
 * (technique-cta.tsx) is the second caller: same gate, same three flows,
 * just presented inside a Sheet instead of a Dialog since the technique
 * page already opened one for the (eventual) session.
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
	onCodeRedeemed,
}: {
	open: boolean;
	/** Which of the three flows to land on when the gate opens — a caller
	 * that already knows the visitor has a code (an `?code=` link) or wants
	 * a sign-in shortcut can skip past the waitlist pitch. Defaults to
	 * "join" for callers with no signal either way. */
	initialView?: View;
	/** Passed straight to SignInForm's `redirectTo` — where a successful
	 * magic-link/Google sign-in should land. Omit to fall back to that
	 * form's own default (`/you`). */
	loginRedirectTo?: string;
	onCodeRedeemed?: () => void;
}) {
	const [view, setView] = useState<View>(initialView);

	useEffect(() => {
		if (open) setView(initialView);
	}, [open, initialView]);

	const panel = VIEW_PANEL[view];

	return (
		<div className="grid grid-cols-1 sm:grid-cols-2">
			<div className="flex flex-col gap-4 bg-secondary p-6">
				<WordMark>{APP_NAME}</WordMark>
				<div className="flex flex-col gap-1">
					<h2 className="text-lg font-medium text-foreground">{panel.heading}</h2>
					<p className="text-sm text-muted-foreground">{panel.description}</p>
				</div>
				{panel.checklist && (
					<ul className="flex flex-col gap-2">
						{panel.checklist.map((line) => (
							<li key={line} className="flex items-start gap-2 text-sm text-muted-foreground">
								<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-foreground" />
								{line}
							</li>
						))}
					</ul>
				)}
			</div>
			<div className="flex flex-col gap-6 p-6">
				{view === "join" && (
					<JoinView onPickCode={() => setView("code")} onPickLogin={() => setView("login")} />
				)}
				{view === "code" && (
					<CodeView
						onBack={() => setView("join")}
						onRedeemed={() => {
							setView("join");
							onCodeRedeemed?.();
						}}
					/>
				)}
				{view === "login" && <LoginView onBack={() => setView("join")} redirectTo={loginRedirectTo} />}
			</div>
		</div>
	);
}

function JoinView({
	onPickCode,
	onPickLogin,
}: {
	onPickCode: () => void;
	onPickLogin: () => void;
}) {
	const [email, setEmail] = useState("");
	const [joined, setJoined] = useState(false);
	const [pending, setPending] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setPending(true);
		const result = await joinWaitlist(email);
		setPending(false);
		if (result.status === "error") {
			toast.error(result.message);
			return;
		}
		setJoined(true);
	}

	return (
		<>
			<DialogHeader className="items-start pr-8">
				<DialogTitle>Join the waiting list</DialogTitle>
			</DialogHeader>

			{joined ? (
				<p className="text-muted-foreground text-sm">
					You&rsquo;re on the list — we&rsquo;ll email you when it&rsquo;s your turn.
				</p>
			) : (
				<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
					<div className="flex flex-col gap-2">
						<Label htmlFor="waitlist-email">Email</Label>
						<Input
							id="waitlist-email"
							type="email"
							placeholder="e.g. name@company.com"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							disabled={pending}
							required
						/>
					</div>
					<Button type="submit" disabled={pending}>
						{pending ? <Loader2 className="animate-spin" /> : <Send />}
						{pending ? "Joining…" : "Join the waiting list"}
					</Button>
				</form>
			)}

			<div className="flex flex-col gap-1 text-sm text-muted-foreground">
				<button type="button" onClick={onPickCode} className="text-left underline underline-offset-2">
					Have an invite code?
				</button>
				<button type="button" onClick={onPickLogin} className="text-left underline underline-offset-2">
					Already have an account? Log in
				</button>
			</div>
		</>
	);
}

function CodeView({ onBack, onRedeemed }: { onBack: () => void; onRedeemed: () => void }) {
	const [code, setCode] = useState("");
	const [pending, setPending] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setPending(true);
		const result = await redeemCode(code, null);
		setPending(false);
		if (result.status === "error") {
			toast.error(result.message);
			return;
		}
		onRedeemed();
	}

	return (
		<>
			<DialogHeader className="items-start pr-8">
				<DialogTitle>Enter your invite code</DialogTitle>
			</DialogHeader>
			<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
				<div className="flex flex-col gap-2">
					<Label htmlFor="invite-code">Invite code</Label>
					<Input
						id="invite-code"
						placeholder="e.g. AB12CD34"
						value={code}
						onChange={(e) => setCode(e.target.value)}
						disabled={pending}
						required
					/>
				</div>
				<Button type="submit" disabled={pending}>
					{pending ? <Loader2 className="animate-spin" /> : <Ticket />}
					{pending ? "Checking…" : "Enter"}
				</Button>
			</form>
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
