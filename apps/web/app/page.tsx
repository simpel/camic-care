import { headers } from "next/headers";
import Link from "next/link";
import { LayoutDashboard, LogIn } from "lucide-react";
import { prisma } from "@repo/db";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { McpUrlCopy } from "./mcp-url-copy";
import { TechniqueGridCard } from "./technique-grid-card";
import styles from "./techniques-grid.module.css";

const EXAMPLE_PROMPTS = [
	"I'm spiraling before a big meeting, help me calm down",
	"Walk me through box breathing",
	"I can't stop ruminating about something I said",
	"Give me a technique for falling back asleep",
	"I'm dreading a hard conversation with my manager",
];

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
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col px-4 pt-8 sm:pt-0">
				<section className="flex flex-col gap-10 py-8 sm:gap-12 sm:py-12">
					<div className="flex flex-col gap-4">
						<div className="flex flex-col gap-2">
							<span className="font-heading text-sm font-normal text-muted-foreground">
								01
							</span>
							<h2 className="text-2xl font-semibold sm:text-3xl">Connect in Claude</h2>
							<p className="max-w-lg text-base text-muted-foreground text-balance">
								Paste this URL and add Therapy as a custom connector.
							</p>
						</div>
						<McpUrlCopy url={mcpUrl} />
					</div>

					<div className="flex flex-col gap-4 border-t border-foreground/20 pt-8 sm:pt-12">
						<div className="flex flex-col gap-2">
							<span className="font-heading text-sm font-normal text-muted-foreground">
								02
							</span>
							<h2 className="text-xl font-semibold text-muted-foreground">
								Start using it
							</h2>
							<p className="text-base text-muted-foreground text-balance">
								Just tell Claude what&apos;s going on.
							</p>
						</div>
						<div className="flex flex-wrap gap-2">
							{EXAMPLE_PROMPTS.map((prompt) => (
								<span
									key={prompt}
									className="border-2 border-border bg-secondary px-3 py-2 text-sm text-foreground shadow-sm"
								>
									{prompt}
								</span>
							))}
						</div>
					</div>
				</section>

				<section className="mt-8 grid grid-cols-1 gap-x-8 gap-y-10 border-t border-foreground/20 pt-12 sm:grid-cols-3 sm:gap-12">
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
				</section>

				{techniques.length > 0 && (
					<section className="flex flex-col">
						<div className="-mx-4 border-b border-foreground/20 px-4 sm:mx-0 sm:px-0">
							<h2 className="inline-block self-start border-r border-foreground/20 py-6 pr-6 text-3xl font-semibold sm:py-12 sm:pr-12">
								A technique for every moment
							</h2>
						</div>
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

				<section className="flex flex-col gap-4 border-t border-foreground/20 py-12">
					<h2 className="text-2xl font-semibold">Ready to start?</h2>
					<p className="max-w-lg text-base text-muted-foreground text-balance">
						Paste this URL and add Therapy as a custom connector in Claude.
					</p>
					<McpUrlCopy url={mcpUrl} />
				</section>

				<footer className="relative left-1/2 w-screen -translate-x-1/2 border-t border-foreground/20 px-4 py-12 text-center text-sm text-muted-foreground">
					Made with ♥ by{" "}
					<a href="mailto:me@joelsanden.se" className="underline">
						Joel Sandén
					</a>
				</footer>
			</div>
		</div>
	);
}
