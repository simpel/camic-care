import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import type { UIMessage } from "ai";
import { getEntitlements } from "@repo/billing";
import { prisma } from "@repo/db";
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
import { LogoutButton } from "../../logout-button";
import { ChatClient } from "../chat-client";
import { ChatPaywall } from "../chat-paywall";

export default async function ChatThreadPage({
	params,
}: {
	params: Promise<{ threadId: string }>;
}) {
	const { threadId } = await params;
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const entitlements = await getEntitlements(user.id);

	// A downgraded user's old thread links should fall back to the paywall
	// rather than a 404 (the thread still exists, they just can't use chat
	// right now) — only look the thread up at all once we know they're paid,
	// both to save the query and to keep the ownership check below as the
	// sole source of a 404 for a paid user.
	if (!entitlements.paid) {
		return (
			<div className="flex flex-col">
				<PageHeader>
					<PageHeader.Breadcrumb>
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
									<BreadcrumbPage className="text-accent-foreground">Chat</BreadcrumbPage>
								</BreadcrumbItem>
							</BreadcrumbList>
						</Breadcrumb>
						<PageHeader.BreadcrumbActions>
							<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
								<LogoutButton />
							</PageHeader.BreadcrumbAction>
							<PageHeader.BreadcrumbAction>
								<WordMark>Therapy</WordMark>
							</PageHeader.BreadcrumbAction>
						</PageHeader.BreadcrumbActions>
					</PageHeader.Breadcrumb>
					<PageHeader.Body>
						<PageHeader.Main>
							<PageHeader.Title>Chat</PageHeader.Title>
						</PageHeader.Main>
					</PageHeader.Body>
				</PageHeader>
				<ChatPaywall />
			</div>
		);
	}

	// IDOR guard: scope the lookup to userId directly (findFirst with both
	// id and userId) rather than fetching by id and checking after, so a
	// thread that belongs to someone else looks identical to one that
	// doesn't exist at all.
	const thread = await prisma.chatThread.findFirst({
		where: { id: threadId, userId: user.id },
		include: { messages: { orderBy: { createdAt: "asc" } } },
	});

	if (!thread) {
		notFound();
	}

	const initialMessages: UIMessage[] = thread.messages.map((m) => ({
		id: m.id,
		role: m.role as UIMessage["role"],
		parts: m.parts as UIMessage["parts"],
	}));

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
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
									render={<Link href="/dashboard/chat" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Chat
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									{thread.title ?? "Untitled conversation"}
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<LogoutButton />
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction>
							<WordMark>Therapy</WordMark>
						</PageHeader.BreadcrumbAction>
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>{thread.title ?? "Untitled conversation"}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
				<ChatClient threadId={thread.id} initialMessages={initialMessages} />
			</div>
		</div>
	);
}
