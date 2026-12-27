import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { Heading } from "@repo/ui/components/heading";
import { isOnWaitlist } from "@repo/db/queries";
import { publicPageMetadata } from "@/lib/metadata";
import { checkAppAccess } from "@/lib/require-app-access";
import { JoinWaitlistButton } from "@/src/features/waitlist/join-waitlist-button";
import { JoinWaitlistForm } from "@/src/features/waitlist/join-waitlist-form";

export const metadata: Metadata = publicPageMetadata({
	title: "Join the waiting list",
	description:
		"Real therapeutic techniques, guided step by step with AI-driven follow-up. Join the waiting list for early access.",
	path: "/waitlist",
});

// Pure gate page (#118 follow-up): the techniques list this used to render
// below the form is public on its own now (/library/techniques), so this page has
// one job left — get an email. No card chrome (the design system reserves
// Card for a genuinely distinct object, not a form wrapper).
//
// Doubles as the landing spot for a blocked sign-in attempt (see
// require-app-access.ts's `requireAppAccess`, and the session-invites click
// route), and the copy adjusts to acknowledge they just tried to sign in. If
// access has since been granted (an admin invited this email, or this visitor
// already has access), skip the form entirely and let them straight in — this
// page should never dead-end someone who's allowed in.
//
// **A signed-in visitor is never asked for an email.** `checkAppAccess`
// already resolved their session, so an authenticated account with no invite
// gets a one-tap join button bound to the session's own address (or, if
// they've already joined, just the confirmation) — no form, no retyping an
// address we're holding. `?email=` stays for the signed-*out* arrival, where
// it's the only thing that knows who was turned away.
export default async function WaitlistPage({
	searchParams,
}: {
	searchParams: Promise<{ email?: string }>;
}) {
	const { email } = await searchParams;
	const access = await checkAppAccess();
	if (access.status === "ok") {
		redirect("/you");
	}

	const sessionEmail = access.status === "no-access" ? access.email : null;
	const alreadyJoined = sessionEmail ? await isOnWaitlist(sessionEmail) : false;
	const blocked = Boolean(sessionEmail ?? email);

	const heading = alreadyJoined
		? "You're on the list"
		: blocked
			? "You're not on the list yet"
			: "Join the waiting list";
	const intro = alreadyJoined
		? `You've joined with ${sessionEmail}. We'll email an invite as soon as a spot opens up — nothing else to do in the meantime.`
		: blocked
			? "This email hasn't been invited yet. Join the list and we'll send an invite."
			: "We're onboarding gradually. Leave your email and we'll send you an invite.";

	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink render={<Link href="/" />}>Home</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>Waiting list</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
				<div className="flex w-full container-standard flex-col items-center gap-8">
					<div className="flex flex-col items-center gap-3">
						<Heading as="h1">{heading}</Heading>
						<p className="text-lg text-muted-foreground text-balance max-w-prose">{intro}</p>
					</div>
					{sessionEmail && !alreadyJoined && <JoinWaitlistButton email={sessionEmail} />}
					{!sessionEmail && (
						<div className="max-w-sm w-full">
							<JoinWaitlistForm variant="stacked" defaultEmail={email} />
						</div>
					)}
				</div>
			</main>
		</div>
	);
}
