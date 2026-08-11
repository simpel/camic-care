import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import type { UIMessage } from "ai";

import { getCurrentVisitMessages, getMainThread } from "@repo/db/queries";
import { getOpening, INVITE_OPENING_OPTIONS } from "@repo/ai/chat";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { greetingForHour } from "@/lib/greeting";
import { ChatClient } from "@/src/features/chat/chat-client";
import { resolveInviteOpener } from "@/src/features/chat/resolve-invite";
import { resolveTechniqueStart } from "@/src/features/chat/resolve-technique-start";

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
	searchParams: Promise<{ technique?: string; invite?: string; input?: string; message?: string }>;
}) {
	const session = await auth.api.getSession({ headers: await headers() });
	const { technique: techniqueSlug, invite: inviteId, input: queryInput, message: queryMessage } = await searchParams;
	const requestedInput = queryInput || queryMessage || undefined;

	if (!session) {
		// A technique/invite deep link reaches `/you` directly regardless of
		// auth state (see TechniqueCta, the session-invite click route) — a
		// logged-out visitor is sent back to the landing composer with the
		// same query string, which prefills instead of losing the context.
		const params = new URLSearchParams();
		if (techniqueSlug) params.set("technique", techniqueSlug);
		if (inviteId) params.set("invite", inviteId);
		if (requestedInput) params.set("input", requestedInput);
		const query = params.toString();
		redirect(query ? `/?${query}` : "/");
	}

	const userId = session.user.id;
	const firstName = (session.user.name || session.user.email).split(" ")[0] ?? session.user.email;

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

	// A technique start or an invite click carries its own single opener line
	// (and, for the invite, its own quick-start options) — a deliberate,
	// contextual entry rather than the plain greeting.
	const contextualOpener = techniqueStart?.opener ?? inviteOpener ?? null;
	const contextualOptions = techniqueStart ? [] : inviteOpener ? INVITE_OPENING_OPTIONS : [];

	const currentVisit = mainThread
		? await getCurrentVisitMessages(userId, mainThread.id)
		: { messages: [], truncated: false };

	function choicesMessage(id: string, text: string, options: string[]): UIMessage {
		return {
			id,
			role: "assistant",
			parts: [
				{ type: "text" as const, text },
				...(options.length > 0
					? [
						{
							type: "tool-present_choices" as const,
							toolCallId: `${id}-choices`,
							state: "output-available" as const,
							input: { options },
							output: { options },
						},
					]
					: []),
			],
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
		<div className="mx-auto flex h-dvh w-full flex-col">
			<ChatClient
				threadId={mainThread?.id}
				initialMessages={initialMessages}
				initialInput={requestedInput ?? techniqueStart?.starterInput}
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
