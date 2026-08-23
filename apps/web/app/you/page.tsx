import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import type { UIMessage } from "ai";

import { listThreadMessagesPage, getMainThread } from "@repo/db/queries";
import { getOpening, INVITE_OPENING_OPTIONS } from "@repo/ai/chat";
import { auth } from "@/lib/auth";
import { checkAccessForSession } from "@/lib/require-app-access";
import { privatePageMetadata } from "@/lib/metadata";
import { greetingForHour } from "@/lib/greeting";
import { ChatClient } from "@/src/features/chat/chat-client";
import { resolveInviteOpener } from "@/src/features/chat/resolve-invite";

export const metadata: Metadata = privatePageMetadata({ title: "Chat" });

/**
 * The active conversation (#118 follow-up split of the old combined `/`):
 * the one persistent main thread (#102/#114), continued. `/` only ever
 * starts a *new* visit and hands off here — this is where the thread
 * actually lives, for the whole visit, until the idle timer lapses and the
 * next arrival on `/` bounces back here again.
 */
export default async function YouPage({
	searchParams,
}: {
	searchParams: Promise<{ invite?: string; input?: string; message?: string }>;
}) {
	// Session + query params are independent of each other, so they're
	// fetched together rather than one blocking the other — the session
	// lookup is a DB round-trip, `searchParams` isn't.
	const [session, { invite: inviteId, input: queryInput, message: queryMessage }] = await Promise.all([
		headers().then((h) => auth.api.getSession({ headers: h })),
		searchParams,
	]);
	const requestedInput = queryInput || queryMessage || undefined;

	if (!session) {
		// An invite deep link reaches `/you` directly regardless of auth state
		// (see the session-invite click route) — a logged-out visitor is sent
		// back to the landing composer with the same query string, which
		// prefills instead of losing the context.
		const params = new URLSearchParams();
		if (inviteId) params.set("invite", inviteId);
		if (requestedInput) params.set("input", requestedInput);
		const query = params.toString();
		redirect(query ? `/?${query}` : "/");
	}

	const userId = session.user.id;
	const firstName = (session.user.name || session.user.email).split(" ")[0] ?? session.user.email;

	// The invite-access gate and the main thread lookup touch unrelated
	// tables (Profile/BillingAccount/InviteCode vs. ChatThread), so they run
	// concurrently instead of the gate's sequential checks (hasAccess,
	// resolveProfileId, the billing-account lookup, and — for a brand-new
	// profile — activateProfileAccess) sitting in front of a thread lookup
	// that doesn't depend on any of them. A no-access visitor still gets an
	// unused thread lookup this way, which is cheap and simpler than
	// threading a cancellation through Promise.all.
	const [access, mainThread] = await Promise.all([checkAccessForSession(session), getMainThread(userId)]);
	if (access.status === "no-access") {
		redirect(`/waitlist?email=${encodeURIComponent(access.email)}`);
	}

	// No thread is created here — /api/chat still owns thread+slug creation
	// on the first user message (see docs/decisions/checkin-vs-session.md).
	// A clicked session invite only ever supplies this one line's *content* —
	// what *is* resolved here is the existing main thread, so this turn
	// continues it instead of spawning a second one (#114 gives every profile
	// exactly one). Runs alongside the thread's message page below — neither
	// depends on the other's result.
	const inviteOpenerPromise = inviteId ? resolveInviteOpener(userId, inviteId) : Promise.resolve(null);

	// The newest fixed-size page of the thread, not "everything since the last
	// idle gap". A time-based cutoff meant the same thread rendered differently
	// depending on when you opened it — leave an offer sitting for half an hour
	// and the question that produced your own last reply dropped off the top,
	// which read as history silently deleting itself. Reading back is now
	// deterministic: same messages every time, with `HistoryTop`'s lazy
	// pagination (the same `listThreadMessagesPage` cursor `/api/chat/history`
	// uses) for anything older. Visits are still *marked* — `visitStartIdsIn`
	// draws a "New visit" divider on the same idle gaps — they just no longer
	// truncate anything.
	const recentPromise = mainThread
		? listThreadMessagesPage(userId, { threadId: mainThread.id })
		: Promise.resolve({ messages: [], nextCursor: null, hasMore: false });

	const [recent, inviteOpener] = await Promise.all([recentPromise, inviteOpenerPromise]);

	// An invite click carries its own single opener line plus its own
	// quick-start options — a deliberate, contextual entry rather than the
	// plain greeting.
	const contextualOpener = inviteOpener ?? null;
	const contextualOptions = inviteOpener ? INVITE_OPENING_OPTIONS : [];

	// The greeting/opener line rides along as present_choices' own `question`
	// rather than a separate text part — one card, not a text bubble stacked
	// on top of a second, visually competing one (same reasoning as
	// message-row.tsx's ChoiceButtons).
	//
	// `optional: true` marks it as an opening line with a shortcut or two
	// rather than a question owed an answer: a real question locks the composer
	// until it's picked, and being greeted is not a reason to be unable to
	// type. It also skips the opt-out row, which would read as nonsense on a
	// greeting. See present-choices-card.tsx's `optional`.
	function choicesMessage(id: string, text: string, options: string[]): UIMessage {
		return {
			id,
			role: "assistant",
			parts:
				options.length > 0
					? [
						{
							type: "tool-present_choices" as const,
							toolCallId: `${id}-choices`,
							state: "output-available" as const,
							input: { question: text, options, optional: true },
							output: { question: text, options, optional: true },
						},
					]
					: [{ type: "text" as const, text }],
		};
	}

	let initialMessages: UIMessage[];
	if (contextualOpener) {
		initialMessages = [choicesMessage("opening", contextualOpener, contextualOptions)];
	} else if (recent.messages.length > 0) {
		initialMessages = recent.messages.map((m) => ({
			id: m.id,
			role: m.role as UIMessage["role"],
			parts: m.parts as UIMessage["parts"],
			// `createdAt` is what thread-history.tsx's visitStartIdsIn diffs to
			// place a "New visit" divider on an idle gap — a marker inside the
			// thread now, rather than the cutoff it used to also be.
			// `topicShift` is the persisted counterpart to that same file's
			// topicShiftIdsIn, for a "New topic" divider that survives a reload.
			metadata: {
				createdAt: m.createdAt.toISOString(),
				topicShift: m.topicShift,
			} as UIMessage["metadata"],
		}));
	} else {
		// An empty thread — nothing has ever been said here, so there's no
		// history to read back and the greeting is the whole screen. Keyed on
		// the thread being empty rather than on an idle timer: a greeting that
		// appeared or vanished with the clock is exactly the time-dependent
		// rendering the window above deliberately drops.
		const greeting = greetingForHour(new Date().getHours());
		const opening = await getOpening(userId);
		initialMessages = [choicesMessage("opening", `${greeting}, ${firstName}. ${opening.sentence}`, [])];

		// A resumable unfinished session (if any) follows the greeting as the
		// same "Session in progress / Resume session" row the thread shows
		// after a session is started (`SessionStartRow`) — tapping it opens
		// that session's sheet directly.
		//
		// It used to be a present_choices option instead ("Resume Box
		// Breathing"), which sent a chat turn and left the model to resume the
		// session via its own tool. There is no such tool now — starting or
		// reopening a session is only ever a tap (see
		// `POST /api/chat/sessions`) — so routing this through the model would
		// have meant a search, a card, and a second tap to get back into a
		// session the user is already mid-way through.
		if (opening.resume) {
			const { id, slug, techniqueName, title } = opening.resume;
			initialMessages.push({
				id: "opening-resume",
				role: "assistant",
				parts: [
					{
						type: "tool-sessions_start",
						toolCallId: `session-start-${id}`,
						state: "output-available",
						input: {},
						output: {
							threadId: id,
							slug,
							techniqueName: techniqueName ?? title ?? "Practice session",
							url: `/sessions/${slug ?? id}`,
							resumed: true,
							opener: null,
						},
					},
				],
			} as UIMessage);
		}
	}

	return (
		// No top padding here — `/you` sits directly under the fixed,
		// flow-space-free `SiteHeader` (see its own doc comment: "page content
		// starts at the very top and scrolls underneath it"), so the header
		// clearance lives inside ChatClient's scrollable transcript instead
		// (its `ConversationContent`'s `pt-16`), not on this non-scrolling
		// wrapper.
		// overflow-hidden: this box is a fixed h-svh shell, and ChatClient's
		// Conversation region (flex-1 min-h-0) is the only thing meant to
		// scroll inside it. Without this, anything that ever makes the
		// composer/footer taller than the leftover space (e.g. larger iOS
		// Dynamic Type settings) would make the whole page scroll instead of
		// just shrinking the transcript - and a page-level scroll alongside
		// SiteHeader's position: fixed is exactly the combination that
		// desyncs a fixed header's paint position on iOS Safari.
		<div className="mx-auto flex h-svh w-full flex-col overflow-hidden">
			<ChatClient
				threadId={mainThread?.id}
				initialMessages={initialMessages}
				initialInput={requestedInput}
				autoSendInitialInput={Boolean(requestedInput)}
				// A message stashed by the `/` landing composer (#118) — either
				// by a logged-in visitor navigating straight here, or a
				// logged-out one crossing the sign-in round trip — is sent here,
				// once, if one is waiting in sessionStorage.
				autoSendPendingMessage
				// Keeps the idle-timer cookie fresh so `/`'s own redirect check
				// stays accurate for the rest of this visit.
				trackVisit
				// Anything older than the page rendered above, on demand. Only
				// offered when there actually is more; the anchor is the
				// *oldest* message on screen and is excluded, since it's
				// already drawn (see ChatHistory.inclusive).
				history={
					recent.hasMore
						? { anchorId: recent.messages[0]?.id ?? null, inclusive: false }
						: undefined
				}
				// Exactly one main thread per user — never rewrite the URL to a
				// slug the way a brand-new session thread does.
				skipUrlRewrite
			/>

		</div>
	);
}
