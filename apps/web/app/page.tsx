import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import type { UIMessage } from "ai";

import { getMainThread } from "@repo/db/queries";
import { getOpening, INVITE_OPENING_OPTIONS } from "@repo/ai/chat";
import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { greetingForHour } from "@/lib/greeting";
import { HomepageComposer } from "../src/features/homepage/homepage-composer";
import { HomepageFeatures } from "../src/features/homepage/homepage-features";
import { ChatClient } from "../src/features/you/chat-client";
import { resolveInviteOpener } from "../src/features/you/session/resolve-invite";
import { resolveTechniqueStart } from "../src/features/you/session/resolve-technique-start";
import { APP_NAME } from "@/lib/app-name";
import { Heart } from "lucide-react";

// The homepage's title matches the root layout's default exactly, so it's
// set as `absolute` here to skip the "%s | {APP_NAME}" template rather than
// doubling up the site name.
const HOME_TITLE = `${APP_NAME} — Guided therapeutic techniques, in conversation with Claude`;
const HOME_DESCRIPTION =
	"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond. Talk to Claude for free, or use the full app for AI insights, chat, and progress reports.";

export const metadata: Metadata = {
	...publicPageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" }),
	title: { absolute: HOME_TITLE },
};

// Composer-only above the fold (#118): chat is the only primary surface in
// the first viewport, per #95. The detailed marketing content this page used
// to carry ("Two ways to use", the techniques grid, "Why it works", the
// learn-articles list) isn't duplicated here — it lives at /pricing and
// /techniques as their own routes — but a big-picture feature pass now sits
// below the fold, revealed on scroll rather than fighting the composer for
// attention on load.
//
// `/` **is** the one persistent main thread (#102/#114) — there is no
// separate `/you/session` route anymore. A logged-out visitor gets the
// stateless composer below; a logged-in visitor gets the real thread
// (`MainThread`) in the exact same slot, so signing in never means
// navigating anywhere else to keep talking.
//
// Two sections: the chat section pins to a full viewport (the site header is
// `fixed` with no flow space reserved, see site-header.tsx, and floats over
// the top of it rather than pushing it down — no top offset here, the
// header's own gradient fade is what keeps the composer readable underneath
// it); the content section below grows to fit its content, with the gradient
// blob animation spanning its full extent behind everything in it.
export default async function Home({
	searchParams,
}: {
	searchParams: Promise<{ technique?: string; invite?: string }>;
}) {
	const session = await auth.api.getSession({ headers: await headers() });
	const { technique: techniqueSlug, invite: inviteId } = await searchParams;

	return (
		<div className="flex flex-col">
			<section className="flex min-h-screen flex-col justify-center">
				{session ? (
					<MainThread
						userId={session.user.id}
						firstName={(session.user.name || session.user.email).split(" ")[0] ?? session.user.email}
						inviteId={inviteId}
						techniqueSlug={techniqueSlug}
					/>
				) : (
					<HomepageComposer techniqueSlug={techniqueSlug} />
				)}
			</section>

			{!session && (
				<section className="bg-accent">

					<HomepageFeatures />

					<footer className="mx-auto w-full container-standard flex gap-16 my-16">
						<Link href="/pricing" className="underline">
							Pricing
						</Link>
						<Link href="/privacy" className="underline">
							Privacy
						</Link>
						<span>

							Made with <Heart /> by
							<a href="mailto:me@joelsanden.se" className="underline">
								Joel Sandén
							</a>
						</span>
					</footer>
				</section>
			)}
		</div>
	);
}

/**
 * The return landing for the one persistent main thread (#102): every visit
 * opens on a fresh, ephemeral greeting that is never written to the thread,
 * with the real scrollback one tap away above it. The thread itself is the
 * profile's `mainThreadId` (#114) — it's created lazily by /api/chat on the
 * first message ever sent, so a brand-new account lands here with no thread
 * and nothing to show behind the greeting.
 */
async function MainThread({
	userId,
	firstName,
	inviteId,
	techniqueSlug,
}: {
	userId: string;
	firstName: string;
	inviteId?: string;
	techniqueSlug?: string;
}) {
	// No thread is created here — /api/chat still owns thread+slug creation
	// on the first user message (see docs/decisions/checkin-vs-session.md).
	// A clicked session invite only ever supplies this one line's *content*,
	// and a technique-page "Start session" click only supplies an opener +
	// prefilled first message — same non-committal shape. What *is* resolved
	// here is the existing main thread, so this turn continues it instead of
	// spawning a second one (#114 gives every profile exactly one).
	const [mainThread, techniqueStart] = await Promise.all([
		getMainThread(userId),
		techniqueSlug ? resolveTechniqueStart(techniqueSlug) : null,
	]);
	const inviteOpener = !techniqueStart && inviteId ? await resolveInviteOpener(userId, inviteId) : null;
	const opening = techniqueStart || inviteOpener ? null : await getOpening(userId);

	const greeting = greetingForHour(new Date().getHours());
	const openingLines = techniqueStart
		? [techniqueStart.opener]
		: inviteOpener
			? [inviteOpener]
			: opening && opening.lines.length > 0
				? opening.lines
				: ["What's on your mind today?"];

	// Quick starts, rendered as buttons by the same component the model's own
	// present_choices calls go through — so the first turn already offers a
	// tap instead of a blank composer. A technique start is the exception: its
	// prefilled first message *is* the quick start, and a competing row of
	// buttons next to it would just be a second thing to decide about.
	const openingOptions = techniqueStart
		? []
		: inviteOpener
			? INVITE_OPENING_OPTIONS
			: (opening?.options ?? []);

	// An unfinished session is offered right here in the greeting (#101/#117):
	// shaped as a completed sessions_start call, which is the one synthetic
	// part that can actually reopen a session — one tap into the session sheet
	// with its transcript, no model turn in between. Same display-only rules
	// as the choices below it, and the client's own "was it on screen at
	// mount" gating means it renders as an inline row rather than throwing the
	// sheet up over the greeting unasked.
	const resume = opening?.resume ?? null;
	const resumeParts =
		resume && resume.techniqueName
			? [
					{
						type: "tool-sessions_start" as const,
						toolCallId: `opening-resume-${resume.id}`,
						state: "output-available" as const,
						input: { techniqueSlug: resume.techniqueSlug ?? "" },
						output: {
							threadId: resume.id,
							slug: resume.slug,
							title: resume.title,
							techniqueName: resume.techniqueName,
							techniqueSlug: resume.techniqueSlug,
							resumed: true,
							url: `/you/sessions/${resume.slug ?? resume.id}`,
						},
					},
				]
			: [];

	const openingMessage: UIMessage = {
		id: "opening",
		role: "assistant",
		// One part per line — the chat UI already renders each message part as
		// its own paragraph (see MessagePart in chat-client.tsx), so a couple of
		// short lines read as short, separate beats rather than one paragraph.
		parts: [
			...openingLines.map((text) => ({ type: "text" as const, text })),
			...resumeParts,
			// Shaped as a completed present_choices call so it renders through
			// the normal path. This turn is never persisted and never sent back
			// to the server (the client only ever posts the newest *user*
			// message), so the synthetic tool-call id is display-only.
			...(openingOptions.length > 0
				? [
						{
							type: "tool-present_choices" as const,
							toolCallId: "opening-choices",
							state: "output-available" as const,
							input: { options: openingOptions },
							output: { options: openingOptions },
						},
					]
				: []),
		],
	};

	return (
		<div className="mx-auto flex w-full container-standard flex-1 flex-col px-4">
			<p className="pb-4 text-lg text-muted-foreground text-balance">
				{greeting}, {firstName}
			</p>
			<ChatClient
				threadId={mainThread?.id}
				initialMessages={[openingMessage]}
				initialInput={techniqueStart?.starterInput}
				// The greeting sits alone until asked otherwise: the thread's own
				// messages are behind the "Show earlier messages" control, paged in
				// from the newest one that existed when this page rendered.
				history={mainThread?.latestMessageId ? { anchorId: mainThread.latestMessageId } : undefined}
				// A message stashed before sign-in (#118) — either by this same
				// composer opening the sign-in dialog, or an OAuth/magic-link round
				// trip via `/you`'s `PendingMessageRedirect` — is sent here, once,
				// if one is waiting in sessionStorage. `/` is the one and only
				// consumer now that it's also the main thread's own landing.
				autoSendPendingMessage
			/>
		</div>
	);
}
