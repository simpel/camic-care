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
	"Every technique, right inside Claude",
	"Session history & mood check-ins",
	"No signup needed to connect",
];

const PAID_PITCH = [
	"AI insights into your themes, patterns & progress",
	"Chat about it anytime, right in the app — no Claude needed",
	"Weekly & monthly progress reports by email",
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
		title: "Picks up where you left off",
		description:
			"Claude remembers what you've worked through before, so every conversation builds on the last instead of starting cold.",
	},
	{
		title: "See what's actually working",
		description:
			"Mood check-ins and session patterns roll up into a dashboard, so progress is something you can see, not just feel.",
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
						<PageHeader.Title>A guide through therapy, right inside Claude</PageHeader.Title>
						<PageHeader.Description>
							A library of evidence-based techniques from CBT, ACT, DBT and
							beyond &mdash; each one guides a real conversation, not just a
							worksheet.
						</PageHeader.Description>
						<p className="text-sm font-medium text-accent-foreground/80">
							Paste this URL into Claude, add it as a custom connector, and just
							tell Claude what&apos;s going on.
						</p>
						<McpUrlCopy url={mcpUrl} />
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col px-4 pt-8 sm:pt-0">
				<section className="flex flex-col gap-8 py-12 sm:py-16">
					<SectionHeading>Why it works</SectionHeading>
					<div className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-3 sm:gap-12">
						{FEATURES.map((feature) => (
							<div
								key={feature.title}
								className="relative border-2 border-border bg-secondary p-5 pt-8 shadow-sm"
							>
								<h3 className="absolute top-0 left-4 -translate-y-1/2 border-2 border-primary-foreground/30 bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm">
									{feature.title}
								</h3>
								<p className="text-sm text-muted-foreground text-balance">
									{feature.description}
								</p>
							</div>
						))}
					</div>
				</section>

				<section className="flex flex-col gap-8 py-12 sm:py-16">
					<SectionHeading>Free to start. More when you&rsquo;re ready.</SectionHeading>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Connecting through Claude costs nothing, always. Upgrade any
						time to turn what you&rsquo;ve shared into real insight.
					</p>

					<div className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2">
						<div className="relative flex flex-col gap-5 border-2 border-border bg-secondary p-6 pt-9 shadow-sm">
							<h3 className="absolute top-0 left-4 -translate-y-1/2 border-2 border-foreground/20 bg-secondary px-3 py-1.5 text-xs font-semibold shadow-sm">
								Free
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

						<div className="relative flex flex-col gap-5 border-2 border-primary bg-primary/5 p-6 pt-9 shadow-md">
							<h3 className="absolute top-0 left-4 -translate-y-1/2 border-2 border-primary-foreground/30 bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm">
								{PAID_PLAN_NAME}
							</h3>
							<p className="text-3xl font-semibold">
								${PAID_PLAN_PRICE_USD}
								<span className="text-base font-normal text-muted-foreground">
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
					<section className="flex flex-col py-12 sm:py-16">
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

				<section className="flex flex-col gap-4 py-12 sm:py-16">
					<SectionHeading>Ready to start?</SectionHeading>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Paste this URL and add Therapy as a custom connector in Claude.
					</p>
					<McpUrlCopy url={mcpUrl} />
				</section>

				<section className="flex flex-col gap-4 py-12 sm:py-16">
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
					Made with ♥ by{" "}
					<a href="mailto:me@joelsanden.se" className="underline">
						Joel Sandén
					</a>
				</footer>
			</div>
		</div>
	);
}
