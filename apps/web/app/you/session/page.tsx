import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import type { UIMessage } from "ai";
import { getEntitlements } from "@repo/billing";
import { getMainThread } from "@repo/db/queries";
import { getOpening, INVITE_OPENING_OPTIONS } from "@repo/ai/chat";
import { resolveInviteOpener } from "../../../src/features/you/session/resolve-invite";
import { resolveTechniqueStart } from "../../../src/features/you/session/resolve-technique-start";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { greetingForHour } from "@/lib/greeting";
import { ChatClient } from "../../../src/features/you/chat-client";
import { ChatPaywall } from "../../../src/features/you/chat-paywall";

export const metadata: Metadata = {
	title: "Chat",
};

function Crumb() {
	return (
		<PageHeader.Breadcrumb>
			<PageHeader.Brand>
				<Link href="/you"><WordMark>{APP_NAME}</WordMark></Link>
			</PageHeader.Brand>
			<Breadcrumb>
				<BreadcrumbList>
					<BreadcrumbItem>
						<BreadcrumbLink
							render={<Link href="/" />}
							className="text-accent-foreground/70 hover:text-accent-foreground"
						>
							Home
						</BreadcrumbLink>
					</BreadcrumbItem>
					<BreadcrumbSeparator className="text-accent-foreground/50" />
					<BreadcrumbItem>
						<BreadcrumbLink
							render={<Link href="/you" />}
							className="text-accent-foreground/70 hover:text-accent-foreground"
						>
							You
						</BreadcrumbLink>
					</BreadcrumbItem>
					<BreadcrumbSeparator className="text-accent-foreground/50" />
					<BreadcrumbItem>
						<BreadcrumbPage className="text-accent-foreground">Chat</BreadcrumbPage>
					</BreadcrumbItem>
				</BreadcrumbList>
			</Breadcrumb>
		</PageHeader.Breadcrumb>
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
export default async function MainThreadPage({
	searchParams,
}: {
	searchParams: Promise<{ invite?: string; technique?: string }>;
}) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	const entitlements = await getEntitlements(user.id);
	const { invite: inviteId, technique: techniqueSlug } = await searchParams;

	return (
		<div className="flex flex-col">
			<PageHeader>
				<Crumb />
				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{greeting}</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			{entitlements.canUseLlm ? (
				<PaidChat userId={user.id} inviteId={inviteId} techniqueSlug={techniqueSlug} />
			) : (
				<ChatPaywall returnPath="/you/session" />
			)}
		</div>
	);
}

async function PaidChat({
	userId,
	inviteId,
	techniqueSlug,
}: {
	userId: string;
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
		<div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4">
			<ChatClient
				threadId={mainThread?.id}
				initialMessages={[openingMessage]}
				initialInput={techniqueStart?.starterInput}
				// The greeting sits alone until asked otherwise: the thread's own
				// messages are behind the "Show earlier messages" control, paged in
				// from the newest one that existed when this page rendered.
				history={mainThread?.latestMessageId ? { anchorId: mainThread.latestMessageId } : undefined}
				// A message the logged-out homepage composer stashed before sign-in
				// (#118) is sent here, once, if one is waiting in sessionStorage —
				// this is the main thread's own return landing, the one surface
				// that flow always funnels back to via /you's redirect.
				autoSendPendingMessage
			/>
		</div>
	);
}
