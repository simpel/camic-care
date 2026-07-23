import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { UIMessage } from "ai";
import { getEntitlements } from "@repo/billing";
import { getOpeningInsightsLines } from "@repo/ai/chat";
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
import { HeaderNav } from "../header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { greetingForHour } from "@/lib/greeting";
import { ChatClient } from "./chat-client";
import { YouTeaser } from "./you-teaser";

export default async function YouPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	const entitlements = await getEntitlements(user.id);

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>Therapy</WordMark></Link>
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
								<BreadcrumbPage className="text-accent-foreground">You</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{greeting}</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			{entitlements.paid ? (
				<PaidChat userId={user.id} />
			) : (
				<YouTeaser userId={user.id} />
			)}
		</div>
	);
}

async function PaidChat({ userId }: { userId: string }) {
	const insightsLines = await getOpeningInsightsLines(userId);
	const openingMessage: UIMessage = {
		id: "opening",
		role: "assistant",
		// One part per line — the chat UI already renders each message part as
		// its own paragraph (see MessagePart in chat-client.tsx), so a couple of
		// short lines read as short, separate beats rather than one paragraph.
		parts:
			insightsLines.length > 0
				? insightsLines.map((text) => ({ type: "text" as const, text }))
				: [{ type: "text", text: "What's on your mind today?" }],
	};

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
			<ChatClient initialMessages={[openingMessage]} />
		</div>
	);
}
