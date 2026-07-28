import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { prisma } from "@repo/db";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { SectionHeader } from "@repo/ui/components/section-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { ARTICLES } from "@/lib/learn";
import { publicPageMetadata } from "@/lib/metadata";
import { FREE_FEATURES, PAID_FEATURES, PAID_PLAN_NAME, PAID_PLAN_PRICE_USD } from "@/lib/pricing";
import { FeatureList } from "./feature-list";
import { LearnArticlesGrid } from "./learn-articles-grid";
import { HeaderNav } from "./header-nav";
import { McpUrlCopy } from "./mcp-url-copy";
import { TechniqueGridCard } from "./technique-grid-card";
import styles from "./techniques-grid.module.css";

// The homepage's title matches the root layout's default exactly, so it's
// set as `absolute` here to skip the "%s | Atarasia" template rather than
// doubling up the site name.
const HOME_TITLE = "Atarasia — Guided therapeutic techniques, in conversation with Claude";
const HOME_DESCRIPTION =
	"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond. Talk to Claude for free, or use the full app for AI insights, chat, and progress reports.";

export const metadata: Metadata = {
	...publicPageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" }),
	title: { absolute: HOME_TITLE },
};

const PLAN_TEASER_LIMIT = 5;

const FEATURES = [
	{
		title: "Evidence-based",
		description:
			"Drawn from CBT, ACT, DBT and beyond, each technique is grounded in an established therapeutic approach.",
	},
	{
		title: "Guided, not generic",
		description:
			"Each technique adapts to what you're bringing — Claude walks you through it in a real conversation, not a static worksheet.",
	},
	{
		title: "See what's actually working",
		description:
			`${PAID_PLAN_NAME} rolls mood check-ins and session patterns into a dashboard and AI insights — progress you can see, not just feel.`,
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
					<PageHeader.Brand>
						<Link href="/"><WordMark>Atarasia</WordMark></Link>
					</PageHeader.Brand>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn={!!session} />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>Atarasia techniques, guided through real conversation</PageHeader.Title>
						<PageHeader.Description>
							Evidence-based methods from CBT, ACT, DBT and beyond &mdash;
							each one adapts to what you&apos;re actually working through.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col px-6">
				<section
						id="get-started"
						className="flex scroll-mt-8 flex-col gap-8"
					>
					<SectionHeader className="-mx-6 px-6 sm:mx-0 sm:px-0">Two ways to use Atarasia</SectionHeader>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Basic access is free in Claude, forever. {PAID_PLAN_NAME} adds
						full analysis, in Claude and on the web.
					</p>

					<div className="-mx-6 grid grid-cols-1 divide-y divide-foreground/20 sm:mx-0 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
						<div className="flex flex-col gap-5 p-6">
							<h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
								Free &mdash; in Claude only
							</h3>
							<div className="flex flex-col gap-1">
								<p className="text-3xl font-semibold">
									$0
								</p>
								<p className="text-sm text-muted-foreground">
									Basic access, forever. No credit card required.
								</p>
							</div>
							<FeatureList
								features={FREE_FEATURES}
								limit={PLAN_TEASER_LIMIT}
								moreHref="/pricing"
							/>
							<div className="mt-auto flex flex-col gap-2 pt-2">
								<p className="text-xs font-medium text-foreground">
									Get started: paste this link into Claude (Settings &rarr;
									Connectors):
								</p>
								<McpUrlCopy url={mcpUrl} />
							</div>
						</div>

						<div className="flex flex-col gap-5 bg-accent p-6 text-accent-foreground">
							<h3 className="text-xs font-semibold text-accent-foreground/70 uppercase tracking-wide">
								{PAID_PLAN_NAME}
							</h3>
							<p className="text-3xl font-semibold">
								${PAID_PLAN_PRICE_USD}
								<span className="text-base font-normal text-accent-foreground/70">
									{" "}
									/month
								</span>
							</p>
							<p className="text-sm text-accent-foreground/70">
								In Claude and on the web.
							</p>
							<FeatureList
								features={PAID_FEATURES}
								limit={PLAN_TEASER_LIMIT}
								moreHref="/pricing"
							/>
							<div className="mt-auto flex flex-col gap-2 pt-2 sm:flex-row">
								<Button render={<Link href="/sign-in" />} nativeButton={false}>
									Sign up
								</Button>
								<Button variant="ghost" render={<Link href="/pricing" />} nativeButton={false}>
									See what&rsquo;s included
								</Button>
							</div>
						</div>
					</div>
				</section>

				<section className="-mx-6 flex flex-col gap-8 border-t border-foreground/20 px-6 sm:mx-0 sm:px-0">
					<SectionHeader className="-mx-6 px-6 sm:mx-0 sm:px-0">Why it works</SectionHeader>
					<div className="-mx-6 grid grid-cols-1 divide-y divide-foreground/20 sm:mx-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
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

				{techniques.length > 0 && (
					<section className="-mx-6 flex flex-col border-t border-foreground/20 px-6 sm:mx-0 sm:px-0">
						<SectionHeader
							className="-mx-6 px-6 sm:mx-0 sm:px-0"
							actions={
								<Button
									variant="ghost"
									render={<Link href="/techniques" />}
									nativeButton={false}
								>
									All techniques <ArrowRight />
								</Button>
							}
						>
							A technique for every moment
						</SectionHeader>
						<div className={`${styles.wrap} -mx-6 sm:mx-0`}>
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

				<section className="-mx-6 flex flex-col gap-4 border-t border-foreground/20 px-6 pb-12 sm:mx-0 sm:px-0 sm:pb-16">
					<SectionHeader className="-mx-6 px-6 sm:mx-0 sm:px-0">Learn how the insights work</SectionHeader>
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
