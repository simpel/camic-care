import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { MessageCircle, RotateCcw } from "lucide-react";
import { listUnifiedSessions, MAX_UNIFIED_SESSIONS, type UnifiedSessionListItem } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";
import { SessionSourceBadge } from "../../../src/features/you/session-source-badge";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { relativeTime } from "@/lib/relative-time";

export const metadata: Metadata = { title: "Sessions" };

function sessionHref(item: UnifiedSessionListItem): string {
	return `/you/sessions/${item.slug ?? item.id}`;
}

function InProgressRow({ item }: { item: UnifiedSessionListItem }) {
	return (
		<Link
			href={sessionHref(item)}
			className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-none hover:bg-secondary/50"
		>
			<div className="flex flex-col gap-0.5">
				<span className="text-sm font-medium">{item.title}</span>
				<span className="flex items-center gap-2 text-xs text-muted-foreground">
					{item.technique ?? <SessionSourceBadge source={item.source} />}
				</span>
			</div>
			<span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent-foreground">
				<RotateCcw className="size-3" aria-hidden />
				Resume
			</span>
		</Link>
	);
}

function CompletedRow({ item }: { item: UnifiedSessionListItem }) {
	return (
		<Link
			href={sessionHref(item)}
			className="flex flex-col gap-0.5 border-b border-border py-2.5 last:border-none hover:bg-secondary/50"
		>
			<div className="flex items-center justify-between gap-3">
				<span className="text-sm font-medium">{item.title}</span>
				<span className="shrink-0 text-xs text-muted-foreground">{relativeTime(item.date)}</span>
			</div>
			{item.outcomeSummary && (
				<p className="line-clamp-1 text-xs text-muted-foreground">{item.outcomeSummary}</p>
			)}
		</Link>
	);
}

export default async function SessionsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const sessions = await listUnifiedSessions(user.id, MAX_UNIFIED_SESSIONS);
	const inProgress = sessions.filter((s) => s.status === "in_progress");
	const completed = sessions.filter((s) => s.status === "completed");

	return (
		<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-8">
			<BackRow label="Sessions" />

			{sessions.length === 0 ? (
				<section className="flex flex-col items-start gap-4">
					<Heading>Nothing here yet</Heading>
					<p className="max-w-md text-lg text-muted-foreground text-balance">
						When you talk to Claude it can save a summary of the conversation,
						and any sessions you start in the app show up here too.
					</p>
					<Button render={<Link href="/you/session" />} nativeButton={false}>
						<MessageCircle /> Start a conversation
					</Button>
				</section>
			) : (
				<>
					{inProgress.length > 0 && (
						<div className="flex flex-col gap-1">
							<p className="text-xs font-medium text-muted-foreground">In progress</p>
							{inProgress.map((item) => (
								<InProgressRow key={`${item.source}-${item.id}`} item={item} />
							))}
						</div>
					)}

					{completed.length > 0 && (
						<div className="flex flex-col gap-1">
							<p className="text-xs font-medium text-muted-foreground">Completed</p>
							{completed.map((item) => (
								<CompletedRow key={`${item.source}-${item.id}`} item={item} />
							))}
						</div>
					)}

					<Link
						href="/you/session"
						className="self-end text-sm text-muted-foreground hover:text-foreground hover:underline"
					>
						Start a new conversation
					</Link>
				</>
			)}
		</div>
	);
}
