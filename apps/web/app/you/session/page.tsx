import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import type { UIMessage } from "ai";
import { getEntitlements } from "@repo/billing";
import { getOpeningInsightsLines } from "@repo/ai/chat";
import { resolveInviteOpener } from "./resolve-invite";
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
import { HeaderNav } from "../../header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { greetingForHour } from "@/lib/greeting";
import { ChatClient } from "../chat-client";
import { ChatPaywall } from "../chat-paywall";

export const metadata: Metadata = {
	title: "New session",
};

function Crumb() {
	return (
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
						<BreadcrumbLink
							render={<Link href="/you" />}
							className="text-accent-foreground/70 hover:text-accent-foreground"
						>
							You
						</BreadcrumbLink>
					</BreadcrumbItem>
					<BreadcrumbSeparator className="text-accent-foreground/50" />
					<BreadcrumbItem>
						<BreadcrumbPage className="text-accent-foreground">New session</BreadcrumbPage>
					</BreadcrumbItem>
				</BreadcrumbList>
			</Breadcrumb>
			<PageHeader.BreadcrumbActions>
				<HeaderNav loggedIn />
			</PageHeader.BreadcrumbActions>
		</PageHeader.Breadcrumb>
	);
}

/**
 * A brand-new, ephemeral chat session — no ChatThread exists until the first
 * message is sent (see ChatClient/ /api/chat). This used to be what `/you`
 * rendered directly for paid users; `/you` is now a dashboard that nudges
 * here, and a continued thread lives at its permalink under /you/sessions.
 */
export default async function NewSessionPage({
	searchParams,
}: {
	searchParams: Promise<{ invite?: string }>;
}) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	const entitlements = await getEntitlements(user.id);
	const { invite: inviteId } = await searchParams;

	return (
		<div className="flex flex-col">
			<PageHeader>
				<Crumb />
				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{greeting}</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			{entitlements.paid ? <PaidChat userId={user.id} inviteId={inviteId} /> : <ChatPaywall />}
		</div>
	);
}

async function PaidChat({ userId, inviteId }: { userId: string; inviteId?: string }) {
	// No thread is created here — /api/chat still owns thread+slug creation
	// on the first user message (see docs/decisions/checkin-vs-session.md).
	// A clicked session invite only ever supplies this one line's *content*.
	const inviteOpener = inviteId ? await resolveInviteOpener(userId, inviteId) : null;
	const insightsLines = inviteOpener ? [] : await getOpeningInsightsLines(userId);
	const openingMessage: UIMessage = {
		id: "opening",
		role: "assistant",
		// One part per line — the chat UI already renders each message part as
		// its own paragraph (see MessagePart in chat-client.tsx), so a couple of
		// short lines read as short, separate beats rather than one paragraph.
		parts: inviteOpener
			? [{ type: "text", text: inviteOpener }]
			: insightsLines.length > 0
				? insightsLines.map((text) => ({ type: "text" as const, text }))
				: [{ type: "text", text: "What's on your mind today?" }],
	};

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
			<ChatClient initialMessages={[openingMessage]} />
		</div>
	);
}
