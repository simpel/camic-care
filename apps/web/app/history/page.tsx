import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

import { getMainThread } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { ThreadHistoryView } from "../../src/features/chat/thread-history-view";

// A generic, static title — this page renders the user's own private
// conversation, which must never end up in shared metadata.
export const metadata: Metadata = privatePageMetadata({ title: "History" });

/**
 * The full main-thread scrollback (#118 follow-up), read-only — where
 * "show me everything" lives now that `/you` only ever shows the current
 * visit. No composer, no `useChat`; just the same lazy-paginated,
 * infinite-scroll-up loading a resumed session sheet uses.
 */
export default async function HistoryPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}

	const mainThread = await getMainThread(session.user.id);

	return (
		<div className="mx-auto flex w-full container-chat flex-1 flex-col px-4">
			<p className="pt-8">
				<Link href="/you" className="text-sm text-muted-foreground underline hover:no-underline">
					Back to conversation
				</Link>
			</p>
			{mainThread?.latestMessageId ? (
				<ThreadHistoryView threadId={mainThread.id} anchorId={mainThread.latestMessageId} />
			) : (
				<p className="py-8 text-center text-sm text-muted-foreground">
					Nothing here yet — start a conversation first.
				</p>
			)}
		</div>
	);
}
