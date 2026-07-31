import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { Lock, MessageCircle, Target } from "lucide-react";
import { listGoals, MAX_GOALS_LIST_LIMIT, type GoalStatus } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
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
import { UpgradeButton } from "../../../src/components/upgrade-button";
import { auth } from "@/lib/auth";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { relativeTime } from "@/lib/relative-time";

export const metadata: Metadata = { title: "Goals" };

const STATUS_LABEL: Record<GoalStatus, string> = {
	mentioned: "Mentioned",
	progressing: "Progressing",
	achieved: "Achieved",
};

// mentioned = just stated (muted), progressing = in motion (primary),
// achieved = done (solid). Kept to the existing Badge variants.
const STATUS_VARIANT: Record<GoalStatus, "outline" | "secondary" | "default"> = {
	mentioned: "outline",
	progressing: "secondary",
	achieved: "default",
};

function GoalStatusBadge({ status }: { status: GoalStatus }) {
	return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

export default async function GoalsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	// Reviewing goals is paid (With Insights). A free user's goals are still
	// saved silently — they just can't browse them here until they upgrade, so
	// they get an upgrade prompt.
	const entitlements = await getEntitlements(user.id);
	if (!entitlements.paid) {
		return <LockedGoals />;
	}

	const goals = await listGoals(user.id, MAX_GOALS_LIST_LIMIT);

	const description =
		goals.length === 0
			? "Goals you talk through with Claude or the in-app chat will show up here."
			: `${goals.length} goal${goals.length === 1 ? "" : "s"} you're working toward.`;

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
									Goals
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
						<PageHeader.Title>Your goals</PageHeader.Title>
						<PageHeader.Description>{description}</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
				{goals.length === 0 ? (
					<section className="flex flex-col items-start gap-4">
						<Heading>Nothing here yet</Heading>
						<p className="max-w-md text-lg text-muted-foreground text-balance">
							When you mention something you&rsquo;re working toward, Claude or the
							in-app chat can offer to save it as a goal, and it shows up here.
						</p>
						<Button render={<Link href="/you" />} nativeButton={false}>
							<MessageCircle /> Start a conversation
						</Button>
					</section>
				) : (
					<div className="flex flex-col gap-3">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Goal</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Last mentioned</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{goals.map((goal) => (
									<TableRow key={goal.id}>
										<TableCell className="whitespace-normal font-medium">
											{goal.label}
										</TableCell>
										<TableCell>
											<GoalStatusBadge status={goal.status} />
										</TableCell>
										<TableCell className="text-right text-muted-foreground">
											{relativeTime(goal.lastMentioned)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<Link
							href="/you"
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

// Locked goals view for free users — a plain upgrade prompt instead of the
// list (their goals are saved silently, just not shown).
function LockedGoals() {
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
								<BreadcrumbPage className="text-accent-foreground">Goals</BreadcrumbPage>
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
						<PageHeader.Title>Your goals</PageHeader.Title>
						<PageHeader.Description>
							Goal tracking is part of {PAID_PLAN_NAME}. Upgrade to save and
							revisit the goals you&rsquo;re working toward here.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
				<section className="flex flex-col gap-4 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
					<div className="flex items-center gap-2">
						<Lock className="size-5 text-primary" aria-hidden />
						<Heading>Goal tracking is part of {PAID_PLAN_NAME}</Heading>
					</div>
					<p className="max-w-2xl text-muted-foreground text-balance">
						{PAID_PLAN_NAME} lets you save the goals you&rsquo;re working toward and
						track their progress over time &mdash; alongside mood tracking, AI
						insights, session history, and in-app chat.
					</p>
					<div className="flex items-center gap-2 text-muted-foreground">
						<Target className="size-4" aria-hidden />
						<span className="text-sm">Your goals are still saved &mdash; they unlock here when you upgrade.</span>
					</div>
					<UpgradeButton returnPath="/you/goals" className="self-start" />
				</section>
			</div>
		</div>
	);
}
