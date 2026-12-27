import { headers } from "next/headers";
import type { Metadata } from "next";
import type { UIMessage } from "ai";
import { getOpening } from "@repo/ai/chat";
import { getMainThread, listThreadMessagesPage } from "@repo/db/queries";
import { greeting } from "@/lib/greeting";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER } from "@/lib/redirect";
import { requireAppAccess } from "@/lib/require-app-access";
import { MainChat } from "@/src/features/chat/main-chat";
import { currentVisit } from "@/src/features/chat/visit";

export const metadata: Metadata = privatePageMetadata({ title: "Chat" });

/**
 * The main chat. Coming back mid-conversation continues it; otherwise the visit
 * opens on something fresh and the conversation carries on underneath.
 */
export default async function YouPage({
	searchParams,
}: {
	searchParams: Promise<{ input?: string; message?: string }>;
}) {
	const [{ input, message }, h] = await Promise.all([searchParams, headers()]);
	const { user } = await requireAppAccess(h.get(PATHNAME_HEADER));

	const thread = await getMainThread(user.id);
	const recent = thread
		? await listThreadMessagesPage(user.id, { threadId: thread.id })
		: { messages: [], hasMore: false };
	const visit = currentVisit(recent.messages, new Date());

	const oldestShown = visit[0];
	const latest = recent.messages.at(-1);
	const history = oldestShown
		? recent.hasMore || oldestShown !== recent.messages[0]
			? { anchorId: oldestShown.id, inclusive: false }
			: undefined
		: latest && { anchorId: latest.id, inclusive: true };

	return (
		// `overflow-hidden`: the transcript is the only thing here that scrolls. A
		// page that scrolls as well makes iOS Safari lose the fixed site header.
		<div className="mx-auto flex h-svh w-full flex-col overflow-hidden">
			<MainChat
				threadId={thread?.id}
				initialMessages={visit.map((m) => ({
					id: m.id,
					role: m.role as UIMessage["role"],
					parts: m.parts as UIMessage["parts"],
					metadata: { topicShift: m.topicShift },
				}))}
				opening={
					oldestShown
						? null
						: {
								heading: greeting(new Date().getHours(), user.name?.split(" ")[0] || null),
								// Not awaited: writing it can take a few seconds, and the page
								// is usable without it.
								text: getOpening(user.id),
							}
				}
				history={history}
				initialInput={input || message}
			/>
		</div>
	);
}
