import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { Lock, MessageCircle } from "lucide-react";
import { listUnifiedSessions, MAX_UNIFIED_SESSIONS } from "@repo/db/queries";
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
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { Heading } from "@repo/ui/components/heading";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../src/components/header-nav";
import { SessionSourceBadge } from "../../../src/features/you/session-source-badge";
import { UpgradeButton } from "../../../src/components/upgrade-button";
import { auth } from "@/lib/auth";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { relativeTime } from "@/lib/relative-time";

export const metadata: Metadata = { title: "Sessions" };

export default async function SessionsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	// Browsing session history is paid (With Insights). A free user's
	// summaries are still saved silently — they just can't read them here
	// until they upgrade, so they get an upgrade prompt.
	const entitlements = await getEntitlements(user.id);
	if (!entitlements.paid) {
		return <LockedSessions />;
	}

	const sessions = await listUnifiedSessions(user.id, MAX_UNIFIED_SESSIONS);

	const description =
		sessions.length === 0
			? "Your conversations with Claude and in-app chats will show up here."
			: `${sessions.length} session${sessions.length === 1 ? "" : "s"} across Claude and in-app chat.`;

	return (
		<div className="flex flex-col">
			<PageHeader>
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
									render={<Link href="/you" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									You
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									Sessions
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>Your data</PageHeader.Eyebrow>
						<PageHeader.Title>Your sessions</PageHeader.Title>
						<PageHeader.Description>{description}</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
				{sessions.length === 0 ? (
					<section className="flex flex-col items-start gap-4">
						<Heading>Nothing here yet</Heading>
						<p className="max-w-md text-lg text-muted-foreground text-balance">
							When you talk to Claude it can save a summary of the conversation,
							and any chats you have in the app show up here too.
						</p>
						<Button render={<Link href="/you/session" />} nativeButton={false}>
							<MessageCircle /> Start a conversation
						</Button>
					</section>
				) : (
					<div className="flex flex-col gap-3">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Session</TableHead>
									<TableHead>Source</TableHead>
									<TableHead className="text-right">Date</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{sessions.map((item) => (
									<TableRow key={`${item.source}-${item.id}`}>
										<TableCell className="whitespace-normal">
											<Link
												href={`/you/sessions/${item.slug ?? item.id}`}
												className="font-medium hover:underline"
											>
												{item.title}
											</Link>
										</TableCell>
										<TableCell>
											<SessionSourceBadge source={item.source} />
										</TableCell>
										<TableCell className="text-right text-muted-foreground">
											{relativeTime(item.date)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<Link
							href="/you/session"
							className="self-end text-sm text-muted-foreground hover:text-foreground hover:underline"
						>
							Start a new conversation
						</Link>
					</div>
				)}
			</div>
		</div>
	);
}

// Locked sessions view for free users — a plain upgrade prompt instead of
// the readable list (their summaries are saved silently, just not shown).
function LockedSessions() {
	return (
		<div className="flex flex-col">
			<PageHeader>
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
								<BreadcrumbPage className="text-accent-foreground">Sessions</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>Your data</PageHeader.Eyebrow>
						<PageHeader.Title>Your sessions</PageHeader.Title>
						<PageHeader.Description>
							Saved sessions are part of {PAID_PLAN_NAME}. Upgrade to browse
							and revisit your conversations here.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
				<section className="flex flex-col gap-4 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
					<div className="flex items-center gap-2">
						<Lock className="size-5 text-primary" aria-hidden />
						<Heading>Session history is part of {PAID_PLAN_NAME}</Heading>
					</div>
					<p className="max-w-2xl text-muted-foreground text-balance">
						{PAID_PLAN_NAME} lets you browse and revisit your saved conversations
						&mdash; Claude recalls them across sessions, alongside mood
						tracking, AI insights, and in-app chat.
					</p>
					<UpgradeButton returnPath="/you/sessions" className="self-start" />
				</section>
			</div>
		</div>
	);
}
