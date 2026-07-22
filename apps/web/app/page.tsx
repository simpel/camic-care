import { headers } from "next/headers";
import Link from "next/link";
import { Check, LayoutDashboard, LogIn } from "lucide-react";
import { prisma } from "@repo/db";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { ARTICLES } from "@/lib/learn";
import { PAID_PLAN_NAME, PAID_PLAN_PRICE_USD } from "@/lib/pricing";
import { LearnArticlesGrid } from "./learn-articles-grid";
import { McpUrlCopy } from "./mcp-url-copy";
import { TechniqueGridCard } from "./technique-grid-card";
import styles from "./techniques-grid.module.css";

const FREE_PITCH = [
	"Every technique, guided through Claude",
	"Grounded in CBT, ACT, DBT and beyond",
	"Free forever",
];

const PAID_PITCH = [
	"Your full history, memory & mood tracking",
	"AI insights into your themes, patterns & progress",
	"In-app chat & emailed progress reports — no Claude needed",
];

function SectionHeading({ children }: { children: React.ReactNode }) {
	return (
		<div className="-mx-4 border-b border-foreground/20 px-4 sm:mx-0 sm:px-0">
			<h2 className="inline-block self-start border-r border-foreground/20 py-6 pr-6 text-3xl font-semibold sm:py-12 sm:pr-12">
				{children}
			</h2>
		</div>
	);
}

const FEATURES = [
	{
		title: "Evidence-based",
		description:
			"Drawn from CBT, ACT, DBT and beyond, each technique is grounded in an established therapeutic approach.",
	},
	{
		title: "Nothing gets lost",
		description:
			"Every conversation, technique and check-in is saved as you go — so when you're ready for the full picture, your whole history is already there.",
	},
	{
		title: "See what's actually working",
		description:
			"With Deep Analytics, mood check-ins and session patterns roll up into a dashboard and AI insights — progress you can see, not just feel.",
	},
];

export default async function Home() {
	const session = await auth.api.getSession({ headers: await headers() });
	const mcpUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/mcp`;

	const techniques = await prisma.technique.findMany({
		include: { school: true, category: true },
		orderBy: { name: "asc" },
	});

	const usageRank = [...techniques]
		.sort((a, b) => b.usageCount - a.usageCount)
		.map((technique) => technique.id);

	const largeCount = Math.max(1, Math.round(techniques.length * 0.12));
	const wideCount = Math.max(1, Math.round(techniques.length * 0.2));

	const sizeById = new Map<string, "large" | "wide" | "regular">();
	usageRank.forEach((id, index) => {
		if (index < largeCount) sizeById.set(id, "large");
		else if (index < largeCount + wideCount) sizeById.set(id, "wide");
		else sizeById.set(id, "regular");
	});

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					{session ? (
						<Button render={<Link href="/dashboard" />} nativeButton={false}>
							<LayoutDashboard /> Dashboard
						</Button>
					) : (
						<Button render={<Link href="/sign-in" />} nativeButton={false}>
							<LogIn /> Log in
						</Button>
					)}
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<Button variant="ghost" render={<Link href="/pricing" />} nativeButton={false}>
								Pricing
							</Button>
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction>
							<WordMark>Therapy</WordMark>
						</PageHeader.BreadcrumbAction>
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>Therapy techniques, guided through real conversation</PageHeader.Title>
						<PageHeader.Description>
							Evidence-based methods from CBT, ACT, DBT and beyond &mdash;
							each one adapts to what you&apos;re actually working through.
						</PageHeader.Description>

						<div className="grid grid-cols-1 gap-6 pt-2 sm:grid-cols-2">
							<div className="flex flex-col gap-3">
								<h2 className="text-sm font-semibold text-accent-foreground">
									Start free in Claude
								</h2>
								<p className="text-sm text-accent-foreground/80">
									Copy the link into Claude (Settings &rarr; Connectors), then
									just tell Claude what&apos;s going on. Free, forever.
								</p>
								<McpUrlCopy url={mcpUrl} />
							</div>

							<div className="flex flex-col gap-3">
								<h2 className="text-sm font-semibold text-accent-foreground">
									Or get the full app
								</h2>
								<p className="text-sm text-accent-foreground/80">
									Memory, mood tracking, AI insights, in-app chat and progress
									reports &mdash; no Claude needed. ${PAID_PLAN_PRICE_USD}/month.
								</p>
								<Button
									render={<Link href="/pricing" />}
									nativeButton={false}
									className="self-start"
								>
									See plans
								</Button>
							</div>
						</div>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col px-4 pt-8 sm:pt-0">
				<section className="flex flex-col gap-8">
					<SectionHeading>Why it works</SectionHeading>
					<div className="-mx-4 grid grid-cols-1 divide-y divide-foreground/20 sm:mx-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
						{FEATURES.map((feature) => (
							<div key={feature.title} className="flex flex-col gap-2 p-6">
								<h3 className="text-base font-semibold">{feature.title}</h3>
								<p className="text-sm text-muted-foreground text-balance">
									{feature.description}
								</p>
							</div>
						))}
					</div>
				</section>

				<section className="flex flex-col gap-8 border-t border-foreground/20">
					<SectionHeading>Start free in Claude. Upgrade when you want more.</SectionHeading>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Start free: work through any technique with Claude, at no
						cost. Everything you share keeps saving in the background &mdash;
						so when you want the full picture, or want to skip Claude
						entirely, {PAID_PLAN_NAME} unlocks your history, insights, and
						in-app chat.
					</p>

					<div className="-mx-4 grid grid-cols-1 divide-y divide-foreground/20 sm:mx-0 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
						<div className="flex flex-col gap-5 p-6">
							<h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
								Step 1 &middot; Free
							</h3>
							<p className="text-3xl font-semibold">
								$0
								<span className="text-base font-normal text-muted-foreground">
									{" "}
									forever
								</span>
							</p>
							<ul className="flex flex-col gap-3">
								{FREE_PITCH.map((label) => (
									<li key={label} className="flex items-start gap-3 text-sm">
										<Check
											className="mt-0.5 size-4 shrink-0 text-accent-foreground"
											aria-hidden
										/>
										<span className="text-balance">{label}</span>
									</li>
								))}
							</ul>
						</div>

						<div className="flex flex-col gap-5 bg-accent p-6 text-accent-foreground">
							<h3 className="text-xs font-semibold text-accent-foreground/70 uppercase tracking-wide">
								Step 2 &middot; {PAID_PLAN_NAME}
							</h3>
							<p className="text-3xl font-semibold">
								${PAID_PLAN_PRICE_USD}
								<span className="text-base font-normal text-accent-foreground/70">
									{" "}
									/month
								</span>
							</p>
							<ul className="flex flex-col gap-3">
								{PAID_PITCH.map((label) => (
									<li key={label} className="flex items-start gap-3 text-sm">
										<Check
											className="mt-0.5 size-4 shrink-0 text-accent-foreground"
											aria-hidden
										/>
										<span className="text-balance">{label}</span>
									</li>
								))}
							</ul>
							<div className="mt-auto pt-2">
								<Button render={<Link href="/pricing" />} nativeButton={false}>
									See what&rsquo;s included
								</Button>
							</div>
						</div>
					</div>
				</section>

				{techniques.length > 0 && (
					<section className="flex flex-col border-t border-foreground/20">
						<SectionHeading>A technique for every moment</SectionHeading>
						<div className={`${styles.wrap} -mx-4 sm:mx-0`}>
							<div className={styles.grid}>
								{techniques.map((technique) => (
									<TechniqueGridCard
										key={technique.id}
										technique={technique}
										size={sizeById.get(technique.id) ?? "regular"}
									/>
								))}
							</div>
						</div>
					</section>
				)}

				<section className="flex flex-col gap-4 border-t border-foreground/20 pb-12 sm:pb-16">
					<SectionHeading>Ready to start?</SectionHeading>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Copy the link below into Claude (Settings &rarr; Connectors) to
						get started — free, forever.
					</p>
					<McpUrlCopy url={mcpUrl} />
				</section>

				<section className="flex flex-col gap-4 border-t border-foreground/20">
					<SectionHeading>Learn how the insights work</SectionHeading>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Every insight on your dashboard is built from something you
						already shared &mdash; a session summary, a mood check-in.
						Here&rsquo;s how each one actually works.
					</p>
					<LearnArticlesGrid articles={ARTICLES} />
				</section>

				<footer className="relative left-1/2 w-screen -translate-x-1/2 border-t border-foreground/20 px-4 py-12 text-center text-sm text-muted-foreground">
					<Link href="/pricing" className="underline">
						Pricing
					</Link>
					<span className="mx-2">&middot;</span>
					<Link href="/privacy" className="underline">
						Privacy
					</Link>
					<span className="mx-2">&middot;</span>
					Made with ♥ by{" "}
					<a href="mailto:me@joelsanden.se" className="underline">
						Joel Sandén
					</a>
				</footer>
			</div>
		</div>
	);
}
