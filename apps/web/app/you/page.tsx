import { redirect } from "next/navigation";
import type { Metadata } from "next";
import type { UIMessage } from "ai";

import { getCurrentVisitMessages, getMainThread } from "@repo/db/queries";
import { getOpening, INVITE_OPENING_OPTIONS } from "@repo/ai/chat";
import { checkAppAccess } from "@/lib/require-app-access";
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
	const access = await checkAppAccess();
	const { invite: inviteId, input: queryInput, message: queryMessage } = await searchParams;
	const requestedInput = queryInput || queryMessage || undefined;

	if (access.status === "no-session") {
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
	if (access.status === "no-access") {
		redirect(`/waitlist?email=${encodeURIComponent(access.email)}`);
	}

	const session = access.session;
	const userId = session.user.id;
	const firstName = (session.user.name || session.user.email).split(" ")[0] ?? session.user.email;

	// No thread is created here — /api/chat still owns thread+slug creation
	// on the first user message (see docs/decisions/checkin-vs-session.md).
	// A clicked session invite only ever supplies this one line's *content* —
	// what *is* resolved here is the existing main thread, so this turn
	// continues it instead of spawning a second one (#114 gives every profile
	// exactly one).
	const mainThread = await getMainThread(userId);
	const inviteOpener = inviteId ? await resolveInviteOpener(userId, inviteId) : null;

	// An invite click carries its own single opener line plus its own
	// quick-start options — a deliberate, contextual entry rather than the
	// plain greeting.
	const contextualOpener = inviteOpener ?? null;
	const contextualOptions = inviteOpener ? INVITE_OPENING_OPTIONS : [];

	const currentVisit = mainThread
		? await getCurrentVisitMessages(userId, mainThread.id)
		: { messages: [], truncated: false };

	// The greeting/opener line rides along as present_choices' own `question`
	// rather than a separate text part — one card, not a text bubble stacked
	// on top of a second, visually competing one (same reasoning as
	// message-row.tsx's ChoiceButtons).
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
							input: { question: text, options },
							output: { question: text, options },
						},
					]
					: [{ type: "text" as const, text }],
		};
	}

	let initialMessages: UIMessage[];
	if (contextualOpener) {
		initialMessages = [choicesMessage("opening", contextualOpener, contextualOptions)];
	} else if (currentVisit.messages.length > 0) {
		initialMessages = currentVisit.messages.map((m) => ({
			id: m.id,
			role: m.role as UIMessage["role"],
			parts: m.parts as UIMessage["parts"],
			// Lets the client tell this visit's first message apart from the
			// scrollback loaded above it (thread-history.tsx's visitStartIdsIn) —
			// the same gap this page's `getCurrentVisitMessages` cutoff is
			// itself computed from. `topicShift` is the persisted counterpart to
			// that same file's topicShiftIdsIn, for a "New topic" divider that
			// survives a reload.
			metadata: {
				createdAt: m.createdAt.toISOString(),
				topicShift: m.topicShift,
			} as UIMessage["metadata"],
		}));
	} else {
		// Nothing said yet this visit, no contextual entry point — the same
		// ephemeral, non-persisted greeting the old combined `/` opened on.
		// A resumable unfinished session (if any) rides along as a
		// present_choices option — picking it is a normal chat turn, which
		// gives the model the chance to resume it via the sessions_start tool
		// exactly as if the visitor had asked in their own words.
		const greeting = greetingForHour(new Date().getHours());
		const opening = await getOpening(userId);
		const resumeOption = opening.resume?.techniqueName
			? [`Resume ${opening.resume.techniqueName}`]
			: [];
		initialMessages = [
			choicesMessage("opening", `${greeting}, ${firstName}. ${opening.sentence}`, resumeOption),
		];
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
				// Exactly one main thread per user — never rewrite the URL to a
				// slug the way a brand-new session thread does.
				skipUrlRewrite
			/>

		</div>
	);
}
