import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { LayoutDashboard, Lock } from "lucide-react";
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
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { PageHeader } from "@repo/ui/components/page-header";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { WordMark } from "@repo/ui/components/word-mark";
import { relativeTime } from "@/lib/relative-time";
import { LogoutButton } from "../logout-button";

export default async function SessionsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	// Session history is a paid (Deep Analytics) surface. Summaries still
	// save in the background for free users — they just can't read them here
	// until they upgrade.
	const entitlements = await getEntitlements(user.id);
	if (!entitlements.paid) {
		const sessionsTotal = await prisma.conversationSummary.count({
			where: { userId: user.id },
		});
		return <LockedSessions sessionsTotal={sessionsTotal} />;
	}

	const summaries = await prisma.conversationSummary.findMany({
		where: { userId: user.id },
		orderBy: { createdAt: "desc" },
	});

	const description =
		summaries.length === 0
			? "Summaries of your conversations with Claude will show up here."
			: `${summaries.length} session${summaries.length === 1 ? "" : "s"} summarized so far.`;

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
								<BreadcrumbPage className="text-accent-foreground">
									Sessions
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
						<PageHeader.Eyebrow>Your data</PageHeader.Eyebrow>
						<PageHeader.Title>Your sessions</PageHeader.Title>
						<PageHeader.Description>{description}</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
				{summaries.length === 0 ? (
					<section className="flex flex-col items-start gap-4">
						<h2 className="text-2xl font-semibold">Nothing here yet</h2>
						<p className="max-w-md text-lg text-muted-foreground text-balance">
							When you talk to Claude, it can save a summary of the
							conversation &mdash; those summaries will show up here.
						</p>
						<Button render={<Link href="/dashboard" />} nativeButton={false}>
							<LayoutDashboard /> Back to dashboard
						</Button>
					</section>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Session</TableHead>
								<TableHead className="text-right">Date</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{summaries.map((summary) => (
								<TableRow key={summary.id}>
									<TableCell className="whitespace-normal">
										<Link
											href={`/dashboard/sessions/${summary.id}`}
											className="font-medium hover:underline"
										>
											{summary.title}
										</Link>
									</TableCell>
									<TableCell className="text-right text-muted-foreground">
										{relativeTime(summary.createdAt)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</div>
		</div>
	);
}

// Locked sessions view for free users — a count of what's saved and waiting,
// plus an upgrade CTA, instead of the readable list.
function LockedSessions({ sessionsTotal }: { sessionsTotal: number }) {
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
								<BreadcrumbPage className="text-accent-foreground">Sessions</BreadcrumbPage>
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
						<PageHeader.Eyebrow>Your data</PageHeader.Eyebrow>
						<PageHeader.Title>Your sessions</PageHeader.Title>
						<PageHeader.Description>
							{sessionsTotal > 0
								? `${sessionsTotal} session${sessionsTotal === 1 ? "" : "s"} saved and waiting — unlock Deep Analytics to read them.`
								: "Your saved sessions live here. Talk through something with Claude and they'll start collecting."}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
				<section className="flex flex-col gap-4 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
					<div className="flex items-center gap-2">
						<Lock className="size-5 text-primary" aria-hidden />
						<h2 className="text-2xl font-semibold">Session history is part of Deep Analytics</h2>
					</div>
					<p className="max-w-2xl text-muted-foreground text-balance">
						Your conversations keep saving in the background as you talk with Claude.
						Subscribe to browse and revisit them, alongside mood tracking, AI insights,
						and in-app chat.
					</p>
					<Button render={<Link href="/pricing" />} nativeButton={false} className="self-start">
						See plans
					</Button>
				</section>
			</div>
		</div>
	);
}
