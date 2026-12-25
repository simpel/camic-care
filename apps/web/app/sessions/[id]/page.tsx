import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { findPracticeSessionId, getMainThread, getUnifiedSession } from "@repo/db/queries";
import { shortDate } from "@repo/ui/chat-cards";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER } from "@/lib/redirect";
import { requireAppAccess } from "@/lib/require-app-access";
import { SessionClient } from "@/src/features/sessions/session-client";
import { loadSessionView } from "@/src/features/sessions/session-view";

// Never the technique's name: a title travels further than the page does.
export const metadata: Metadata = privatePageMetadata({ title: "Session" });

/** A practice session on its own page, or the summary of a conversation saved
 * from Claude. Links from before sessions had their own ids still land here. */
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
	const [{ id }, h] = await Promise.all([params, headers()]);
	const { user } = await requireAppAccess(h.get(PATHNAME_HEADER));

	const session = await loadSessionView(user.id, id);
	if (session) {
		return (
			<div className="flex h-svh w-full flex-col overflow-hidden pt-16">
				<SessionClient key={session.id} session={session} variant="page" />
			</div>
		);
	}

	const [practiceId, saved, mainThread] = await Promise.all([
		findPracticeSessionId(user.id, id),
		getUnifiedSession(user.id, id),
		getMainThread(user.id),
	]);
	if (practiceId) redirect(`/sessions/${practiceId}`);
	if (mainThread && (mainThread.id === id || mainThread.slug === id)) redirect("/you");
	if (saved.status !== "ok" || saved.session.kind !== "conversation") notFound();

	const { title, date, outcomeSummary } = saved.session;
	return (
		<PageIntro className="max-w-prose pb-28">
			<PageIntro.Main>
				<PageIntro.Eyebrow>Saved from Claude, {shortDate(date.toISOString())}</PageIntro.Eyebrow>
				<PageIntro.Title>{title}</PageIntro.Title>
				{outcomeSummary && (
					<p className="text-lg leading-relaxed whitespace-pre-wrap">{outcomeSummary}</p>
				)}
				<Button variant="outline" render={<Link href="/you" />} nativeButton={false}>
					Back to chat
				</Button>
			</PageIntro.Main>
		</PageIntro>
	);
}
