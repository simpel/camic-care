import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { MessageCircle, Plus } from "lucide-react";
import { prisma } from "@repo/db";
import { getEntitlements } from "@repo/billing";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { relativeTime } from "@/lib/relative-time";
import { LogoutButton } from "../logout-button";
import { ChatPaywall } from "./chat-paywall";

export default async function ChatIndexPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const entitlements = await getEntitlements(user.id);

	const threads = entitlements.paid
		? await prisma.chatThread.findMany({
				where: { userId: user.id },
				orderBy: { updatedAt: "desc" },
				select: { id: true, title: true, updatedAt: true },
			})
		: [];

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
									render={<Link href="/dashboard" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Dashboard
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
						<PageHeader.Eyebrow>Talk it through</PageHeader.Eyebrow>
						<PageHeader.Title>Chat</PageHeader.Title>
						<PageHeader.Description>
							{entitlements.paid
								? "Pick up a past conversation, or start a new one."
								: "A supportive-reflection companion, right in your dashboard."}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			{!entitlements.paid ? (
				<ChatPaywall />
			) : (
				<div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-16">
					<Button render={<Link href="/dashboard/chat/new" />} nativeButton={false} className="self-start">
						<Plus /> New chat
					</Button>

					{threads.length === 0 ? (
						<section className="flex flex-col items-start gap-4">
							<h2 className="text-2xl font-semibold">No conversations yet</h2>
							<p className="max-w-md text-lg text-muted-foreground text-balance">
								Start a new chat whenever you want to talk something through
								&mdash; it&rsquo;ll remember your sessions, techniques, and check-ins.
							</p>
						</section>
					) : (
						<ul className="flex flex-col gap-2">
							{threads.map((thread) => (
								<li key={thread.id}>
									<Link
										href={`/dashboard/chat/${thread.id}`}
										className="group flex items-center justify-between gap-4 border-2 border-transparent px-2 py-3 hover:border-border"
									>
										<span className="flex items-center gap-3 min-w-0">
											<MessageCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
											<span className="truncate font-medium group-hover:underline">
												{thread.title ?? "Untitled conversation"}
											</span>
										</span>
										<span className="shrink-0 text-sm text-muted-foreground">
											{relativeTime(thread.updatedAt)}
										</span>
									</Link>
								</li>
							))}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}
