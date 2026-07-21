import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BookOpen, CreditCard, Lock, MessageCircle, Settings, Sparkles } from "lucide-react";
import { prisma } from "@repo/db";
import { getEntitlements } from "@repo/billing";
import { relativeTime } from "@/lib/relative-time";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";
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
import { UsageChart } from "./usage-chart";
import { MoodChart } from "./mood-chart";
import { LogoutButton } from "./logout-button";


const RECENT_COUNT = 5;
const SESSIONS_TABLE_COUNT = 8;
const CHART_DAYS = 30;

const GREETINGS_BY_PERIOD: Record<"night" | "morning" | "afternoon" | "evening", string[]> = {
	night: [
		"Hi there, night owl",
		"Burning the midnight oil?",
		"Still up? Let's make it count",
		"Quiet hours, clear mind",
	],
	morning: [
		"Good morning!",
		"Rise and shine",
		"Morning! Ready for today?",
		"Fresh start, good morning",
	],
	afternoon: [
		"Good afternoon!",
		"Hope your day's going well",
		"Afternoon check-in",
		"Halfway through the day",
	],
	evening: [
		"Good evening!",
		"Winding down?",
		"Evening! How was today?",
		"Time to reflect",
	],
};

function periodForHour(hour: number): keyof typeof GREETINGS_BY_PERIOD {
	if (hour < 5) return "night";
	if (hour < 12) return "morning";
	if (hour < 17) return "afternoon";
	if (hour < 22) return "evening";
	return "night";
}

function greetingForHour(hour: number): string {
	const options = GREETINGS_BY_PERIOD[periodForHour(hour)];
	return options[Math.floor(Math.random() * options.length)]!;
}

type Trend = "up" | "down" | "steady" | "new";

const TREND_SENTENCES: Record<Trend, string[]> = {
	up: [
		"You've been picking this up more lately{school}.",
		"Busier week than usual{school} — nice momentum.",
		"You're leaning into this more these days{school}.",
	],
	down: [
		"Things have been quieter lately{school}.",
		"You've slowed down a bit recently{school}.",
		"Fewer sessions than before{school} — all good, pick it back up anytime.",
	],
	steady: [
		"You've kept a steady rhythm{school}.",
		"Consistent as ever{school}.",
		"Same steady pace{school}.",
	],
	new: [
		"You're just getting started{school}.",
		"Early days{school} — more will show up here as you go.",
		"Fresh start{school}.",
	],
};

function trendSentence(trend: Trend, favoriteSchool: string | null): string {
	const options = TREND_SENTENCES[trend];
	const template = options[Math.floor(Math.random() * options.length)]!;
	const school = favoriteSchool ? `, mostly around ${favoriteSchool}` : "";
	return template.replace("{school}", school);
}

function mostCommon(names: string[]): string | null {
	if (names.length === 0) return null;
	const counts = new Map<string, number>();
	for (const name of names) {
		counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

function average(values: number[]): number | null {
	if (values.length === 0) return null;
	return Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10;
}

export default async function DashboardPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	// The dashboard is a paid (Deep Analytics) surface. Free users see a
	// locked view that shows what's already saved and waiting, but not the
	// data itself — data keeps recording in the background regardless of plan.
	const entitlements = await getEntitlements(user.id);
	if (!entitlements.paid) {
		return <LockedDashboard userId={user.id} firstName={firstName} greeting={greeting} />;
	}

	const [usages, summaries, sessionsTotal, moodCheckins] = await Promise.all([
		prisma.techniqueUsage.findMany({
			where: { userId: user.id },
			include: { technique: { include: { category: true, school: true } } },
			orderBy: { createdAt: "desc" },
		}),
		prisma.conversationSummary.findMany({
			where: { userId: user.id },
			orderBy: { createdAt: "desc" },
			take: SESSIONS_TABLE_COUNT,
		}),
		prisma.conversationSummary.count({ where: { userId: user.id } }),
		prisma.moodCheckin.findMany({
			where: { userId: user.id },
			orderBy: { createdAt: "desc" },
		}),
	]);

	const favoriteSchool = mostCommon(usages.map((u) => u.technique.school.name));
	const favoriteCategory = mostCommon(usages.map((u) => u.technique.category.name));
	const favoriteTechnique = mostCommon(usages.map((u) => u.technique.name));
	const recent = usages.slice(0, RECENT_COUNT);

	const now = Date.now();
	const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
	const recentWeekCount = usages.filter((u) => now - u.createdAt.getTime() < WEEK_MS).length;
	const priorWeekCount = usages.filter((u) => {
		const age = now - u.createdAt.getTime();
		return age >= WEEK_MS && age < 2 * WEEK_MS;
	}).length;

	let trend: Trend = "new";
	if (priorWeekCount > 0 || recentWeekCount > 0) {
		if (priorWeekCount === 0) trend = "up";
		else if (recentWeekCount > priorWeekCount) trend = "up";
		else if (recentWeekCount < priorWeekCount) trend = "down";
		else trend = "steady";
	}

	const hasActivity = usages.length > 0 || summaries.length > 0 || moodCheckins.length > 0;
	const description = hasActivity
		? trendSentence(trend, favoriteSchool)
		: "Your session history and favorite techniques will show up here once you start using them through Claude.";

	const techniqueCountsByDay = new Map<string, Map<string, number>>();
	for (const usage of usages) {
		const key = usage.createdAt.toISOString().slice(0, 10);
		const byTechnique = techniqueCountsByDay.get(key) ?? new Map<string, number>();
		byTechnique.set(usage.technique.name, (byTechnique.get(usage.technique.name) ?? 0) + 1);
		techniqueCountsByDay.set(key, byTechnique);
	}
	const chartData = Array.from({ length: CHART_DAYS }, (_, i) => {
		const date = new Date(now - (CHART_DAYS - 1 - i) * 24 * 60 * 60 * 1000);
		const key = date.toISOString().slice(0, 10);
		const byTechnique = techniqueCountsByDay.get(key);
		const techniques = byTechnique
			? [...byTechnique.entries()].map(([name, count]) => ({ name, count }))
			: [];
		const calls = techniques.reduce((sum, t) => sum + t.count, 0);
		return { date: key, calls, techniques };
	});

	const moodByDay = new Map<string, { sum: number; count: number; note: string | null }>();
	for (const checkin of moodCheckins) {
		const key = checkin.createdAt.toISOString().slice(0, 10);
		const entry = moodByDay.get(key) ?? { sum: 0, count: 0, note: null };
		entry.sum += checkin.rating;
		entry.count += 1;
		if (entry.note === null) entry.note = checkin.note;
		moodByDay.set(key, entry);
	}
	const moodChartData = Array.from({ length: CHART_DAYS }, (_, i) => {
		const date = new Date(now - (CHART_DAYS - 1 - i) * 24 * 60 * 60 * 1000);
		const key = date.toISOString().slice(0, 10);
		const entry = moodByDay.get(key);
		return {
			date: key,
			rating: entry ? Math.round((entry.sum / entry.count) * 10) / 10 : null,
			note: entry?.note ?? null,
		};
	});

	const recentMoodAvg = average(
		moodCheckins.filter((c) => now - c.createdAt.getTime() < WEEK_MS).map((c) => c.rating)
	);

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

							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									Dashboard
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button
								variant="ghost"
								render={<Link href="/dashboard/insights" />}
								nativeButton={false}
							>
								<Sparkles /> Insights
							</Button>
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button
								variant="ghost"
								render={<Link href="/dashboard/chat" />}
								nativeButton={false}
							>
								<MessageCircle /> Chat
							</Button>
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button
								variant="ghost"
								render={<Link href="/dashboard/billing" />}
								nativeButton={false}
							>
								<CreditCard /> Billing
							</Button>
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button
								variant="ghost"
								render={<Link href="/dashboard/settings" />}
								nativeButton={false}
							>
								<Settings /> Settings
							</Button>
						</PageHeader.BreadcrumbAction>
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
						<PageHeader.Eyebrow>
							{greeting}
						</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
						<PageHeader.Description>
							{description}
						</PageHeader.Description>


					</PageHeader.Main>


				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
				{!hasActivity ? (
					<section className="flex flex-col items-start gap-4">
						<h2 className="text-2xl font-semibold">Nothing here yet</h2>
						<p className="max-w-md text-lg text-muted-foreground text-balance">
							Sessions and techniques are used through Claude &mdash; ask it for
							help with something and it&rsquo;ll draw from this library. Your
							activity will show up here.
						</p>
						<Button render={<Link href="/techniques" />} nativeButton={false}>
							<BookOpen /> Browse techniques
						</Button>
					</section>
				) : (
					<>
						{summaries.length > 0 && (
							<section className="flex flex-col gap-6">
								<h2 className="text-2xl font-semibold">Your sessions</h2>
								<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
									<Card>
										<CardHeader>
											<CardDescription>Sessions</CardDescription>
											<CardTitle className="text-3xl font-semibold tabular-nums">
												{sessionsTotal}
											</CardTitle>
										</CardHeader>
									</Card>
									<Card>
										<CardHeader>
											<CardDescription>Favorite technique</CardDescription>
											<CardTitle className="font-heading text-2xl font-normal">
												{favoriteTechnique ?? "—"}
											</CardTitle>
										</CardHeader>
									</Card>
									<Card>
										<CardHeader>
											<CardDescription>Most used category</CardDescription>
											<CardTitle className="font-heading text-2xl font-normal">
												{favoriteCategory ?? "—"}
											</CardTitle>
										</CardHeader>
									</Card>
								</div>

								<div className="flex flex-col gap-3">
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
									{sessionsTotal > summaries.length && (
										<Link
											href="/dashboard/sessions"
											className="self-end text-sm text-muted-foreground hover:text-foreground hover:underline"
										>
											View all
										</Link>
									)}
								</div>
							</section>
						)}

						{moodCheckins.length > 0 && (
							<section className="flex flex-col gap-6">
								<div className="flex items-baseline justify-between gap-4">
									<h2 className="text-2xl font-semibold">How you&rsquo;ve been feeling</h2>
									<span className="shrink-0 text-sm text-muted-foreground">
										{recentMoodAvg !== null
											? `${recentMoodAvg} / 5 this week`
											: `${moodCheckins.length} check-in${moodCheckins.length === 1 ? "" : "s"}`}
									</span>
								</div>
								<MoodChart data={moodChartData} />
							</section>
						)}

						{usages.length > 0 && (
							<section className="flex flex-col gap-6">
								<h2 className="text-2xl font-semibold">Technique usage</h2>
								<UsageChart data={chartData} />
							</section>
						)}

						{usages.length > 0 && (
							<section className="flex flex-col gap-6">
								<h2 className="text-2xl font-semibold">Recent techniques</h2>
								<div className="flex flex-col gap-5">
									{recent.map((usage) => (
										<Link
											key={usage.id}
											href={`/techniques/${usage.technique.slug}`}
											className="group flex items-baseline justify-between gap-4"
										>
											<div className="flex flex-col gap-1">
												<span className="font-heading text-xs font-normal text-muted-foreground">
													{usage.technique.category.name}
												</span>
												<span className="text-base font-medium group-hover:underline">
													{usage.technique.name}
												</span>
											</div>
											<span className="shrink-0 text-sm text-muted-foreground">
												{relativeTime(usage.createdAt)}
											</span>
										</Link>
									))}
								</div>
							</section>
						)}
					</>
				)}
			</div>
		</div>
	);
}

// Locked dashboard for free users. Shows aggregate counts of what's already
// saved (a conversion nudge — "your history is here, waiting") without
// rendering the sessions/mood data itself, which is the paid product.
async function LockedDashboard({
	userId,
	firstName,
	greeting,
}: {
	userId: string;
	firstName: string;
	greeting: string;
}) {
	const [sessionsTotal, techniqueUsageTotal, moodCheckinTotal] = await Promise.all([
		prisma.conversationSummary.count({ where: { userId } }),
		prisma.techniqueUsage.count({ where: { userId } }),
		prisma.moodCheckin.count({ where: { userId } }),
	]);
	const hasData = sessionsTotal + techniqueUsageTotal + moodCheckinTotal > 0;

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
								<BreadcrumbPage className="text-accent-foreground">Dashboard</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button variant="ghost" render={<Link href="/dashboard/billing" />} nativeButton={false}>
								<CreditCard /> Billing
							</Button>
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button variant="ghost" render={<Link href="/dashboard/settings" />} nativeButton={false}>
								<Settings /> Settings
							</Button>
						</PageHeader.BreadcrumbAction>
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
						<PageHeader.Eyebrow>{greeting}</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
						<PageHeader.Description>
							{hasData
								? "Everything you've worked through so far is saved and waiting — unlock Deep Analytics to see it."
								: "Start talking through techniques with Claude and your history will collect here, ready to unlock with Deep Analytics."}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
				<section className="flex flex-col gap-6 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
					<div className="flex flex-col gap-2">
						<div className="flex items-center gap-2">
							<Lock className="size-5 text-primary" aria-hidden />
							<h2 className="text-2xl font-semibold">Unlock your dashboard</h2>
						</div>
						<p className="max-w-2xl text-muted-foreground text-balance">
							Deep Analytics turns everything you talk through into a dashboard &mdash;
							session history, mood over time, technique usage, and AI insight into your
							themes and progress. It also unlocks in-app chat, so you can skip Claude
							entirely.
						</p>
					</div>

					{hasData && (
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
							<Card>
								<CardHeader>
									<CardDescription>Sessions saved</CardDescription>
									<CardTitle className="text-3xl font-semibold tabular-nums">
										{sessionsTotal}
									</CardTitle>
								</CardHeader>
							</Card>
							<Card>
								<CardHeader>
									<CardDescription>Techniques used</CardDescription>
									<CardTitle className="text-3xl font-semibold tabular-nums">
										{techniqueUsageTotal}
									</CardTitle>
								</CardHeader>
							</Card>
							<Card>
								<CardHeader>
									<CardDescription>Mood check-ins</CardDescription>
									<CardTitle className="text-3xl font-semibold tabular-nums">
										{moodCheckinTotal}
									</CardTitle>
								</CardHeader>
							</Card>
						</div>
					)}

					<div className="flex flex-wrap gap-3">
						<Button render={<Link href="/pricing" />} nativeButton={false}>
							See plans
						</Button>
						<Button variant="outline" render={<Link href="/techniques" />} nativeButton={false}>
							<BookOpen /> Browse techniques
						</Button>
					</div>
				</section>
			</div>
		</div>
	);
}
