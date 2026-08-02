import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import type { UIMessage } from "ai";
import { getEntitlements } from "@repo/billing";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { relativeTime } from "@/lib/relative-time";
import { ChatClient } from "../../../../src/features/you/chat-client";
import { ChatPaywall } from "../../../../src/features/you/chat-paywall";
import { SessionWrapUp } from "../../../../src/features/you/chat-cards";

// A generic, static title — this page renders the user's own private
// conversation, which must never end up in a <title> or shared metadata.
export const metadata: Metadata = { title: "Session" };

/** Whether the model's own session_complete card is already sitting in this
 * transcript (#117). When it is, the page must not draw a second wrap-up
 * under the chat — it would repeat the same outcome text twice. A session
 * ended with the manual control has no such part, so that one gets the
 * page-level wrap-up instead. */
function hasCompletionCard(messages: { parts: unknown }[]): boolean {
	return messages.some((message) =>
		(Array.isArray(message.parts) ? message.parts : []).some(
			(part) => (part as { type?: string } | null)?.type === "tool-session_complete"
		)
	);
}

function Crumb({ title }: { title: string }) {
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
							render={<Link href="/you/sessions" />}
							className="text-accent-foreground/70 hover:text-accent-foreground"
						>
							Sessions
						</BreadcrumbLink>
					</BreadcrumbItem>
					<BreadcrumbSeparator className="text-accent-foreground/50" />
					<BreadcrumbItem>
						<BreadcrumbPage className="text-accent-foreground">{title}</BreadcrumbPage>
					</BreadcrumbItem>
				</BreadcrumbList>
			</Breadcrumb>
			<PageHeader.BreadcrumbActions>
				<HeaderNav loggedIn />
			</PageHeader.BreadcrumbActions>
		</PageHeader.Breadcrumb>
	);
}

export default async function SessionDetailPage({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	// Session history itself is available to every user (no free/paid split,
	// see #113); a *new* chat turn still needs credits, so an out-of-credits
	// account sees the paywall instead of the chat UI when landing directly
	// on a thread. (Reading an already-saved summary below doesn't need
	// credits at all — only the ChatClient path does.)
	const entitlements = await getEntitlements(user.id);
	if (!entitlements.canUseLlm) {
		return (
			<div className="flex flex-col">
				<PageHeader>
					<Crumb title="Session" />
					<PageHeader.Body>
						<PageHeader.Main>
							<PageHeader.Title>Session</PageHeader.Title>
						</PageHeader.Main>
					</PageHeader.Body>
				</PageHeader>
				<ChatPaywall returnPath={`/you/sessions/${slug}`} />
			</div>
		);
	}

	// IDOR guard: scope every lookup to profileId directly (both slug and the
	// raw-id fallback for a pre-backfill legacy row) so a session that
	// belongs to someone else — or doesn't exist — looks identical.
	const profileId = await resolveProfileId(user.id);
	const thread = await prisma.chatThread.findFirst({
		where: { profileId, OR: [{ slug }, { id: slug }] },
		include: {
			messages: { orderBy: { createdAt: "asc" } },
			technique: { select: { name: true } },
		},
	});

	if (thread) {
		const initialMessages: UIMessage[] = thread.messages.map((m) => ({
			id: m.id,
			role: m.role as UIMessage["role"],
			parts: m.parts as UIMessage["parts"],
		}));

		// A session thread (#105) is a fully distinct screen: technique name,
		// an in-progress/completed indicator, and a border accent — everything
		// else (main threads, and "app" ConversationSummary rows below) stays
		// the plain conversation view. A completed session also shows its
		// wrap-up (#117) under the transcript — unless the model's own
		// session_complete card is already in it.
		const isSession = thread.kind === "session";

		return (
			<div className="flex flex-col">
				<PageHeader>
					<Crumb title={thread.title ?? "Untitled conversation"} />
					<PageHeader.Body>
						<PageHeader.Main>
							{isSession && thread.technique && (
								<PageHeader.Eyebrow className="flex items-center gap-2">
									{thread.technique.name}
									<Badge variant={thread.status === "completed" ? "secondary" : "default"}>
										{thread.status === "completed" ? "Completed" : "In progress"}
									</Badge>
								</PageHeader.Eyebrow>
							)}
							<PageHeader.Title>{thread.title ?? "Untitled conversation"}</PageHeader.Title>
							{isSession && (
								<Link
									href="/you"
									className="text-sm text-accent-foreground/70 underline hover:no-underline"
								>
									Back to main thread
								</Link>
							)}
						</PageHeader.Main>
					</PageHeader.Body>
				</PageHeader>

				<div
					className={cn(
						"mx-auto flex w-full max-w-7xl flex-1 flex-col px-4",
						isSession && "border-2 border-accent"
					)}
				>
					<ChatClient threadId={thread.id} initialMessages={initialMessages} />
					{isSession && thread.status === "completed" && !hasCompletionCard(thread.messages) && (
						<div className="pb-8">
							<SessionWrapUp
								techniqueName={thread.technique?.name}
								outcomeSummary={thread.outcomeSummary}
								backHref={null}
							/>
						</div>
					)}
				</div>
			</div>
		);
	}

	const summary = await prisma.conversationSummary.findFirst({
		where: { profileId, OR: [{ slug }, { id: slug }] },
	});

	if (!summary) {
		notFound();
	}

	return (
		<div className="flex flex-col">
			<PageHeader>
				<Crumb title={summary.title} />
				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{relativeTime(summary.createdAt)}</PageHeader.Eyebrow>
						<PageHeader.Title>{summary.title}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
				<section className="flex flex-col gap-4">
					<p className="text-lg leading-relaxed text-muted-foreground text-balance">
						{summary.summary}
					</p>
				</section>
			</div>
		</div>
	);
}
