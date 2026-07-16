import Link from "next/link";
import { LogIn } from "lucide-react";
import { prisma } from "@repo/db";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { ExamplePromptRotator } from "./example-prompt-rotator";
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
		title: "Guided, not generic",
		description:
			"Every technique walks Claude through a real conversation with you — not a static worksheet dropped into the chat.",
	},
	{
		title: "Evidence-based",
		description:
			"Drawn from CBT, ACT, DBT and beyond, each technique is grounded in an established therapeutic approach.",
	},
	{
		title: "Works where you already are",
		description:
			"No new app to learn. Connect once and Claude can reach for the right technique right inside your conversation.",
	},
];

export default async function Home() {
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
					<Button render={<Link href="/sign-in" />} nativeButton={false}>
						<LogIn /> Log in
					</Button>
					<PageHeader.BreadcrumbActions>
						<WordMark>Therapy</WordMark>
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

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
				<section className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-foreground/20">
					<div className="flex flex-col gap-4 sm:pr-8">
						<div className="flex flex-col gap-2">
							<span className="font-heading text-sm font-normal text-muted-foreground">
								01
							</span>
							<h2 className="text-2xl font-semibold">Connect in Claude</h2>
							<p className="text-base text-muted-foreground text-balance">
								Paste this URL and add Therapy as a custom connector.
							</p>
						</div>
						<McpUrlCopy url={mcpUrl} />
					</div>

					<div className="flex flex-col gap-4 sm:pl-8">
						<div className="flex flex-col gap-2">
							<span className="font-heading text-sm font-normal text-muted-foreground">
								02
							</span>
							<h2 className="text-2xl font-semibold">Start using it</h2>
							<p className="text-base text-muted-foreground text-balance">
								Just tell Claude what&apos;s going on.
							</p>
						</div>
						<ExamplePromptRotator prompts={EXAMPLE_PROMPTS} />
					</div>
				</section>

				<section className="grid grid-cols-1 gap-8 sm:grid-cols-3">
					{FEATURES.map((feature) => (
						<div key={feature.title} className="flex flex-col gap-3">
							<h2 className="text-lg font-semibold">{feature.title}</h2>
							<p className="text-sm text-muted-foreground text-balance">
								{feature.description}
							</p>
						</div>
					))}
				</section>

				{techniques.length > 0 && (
					<section className="flex flex-col gap-6">
						<h2 className="text-2xl font-semibold">A technique for every moment</h2>
						<div className={styles.wrap}>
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
			</div>
		</div>
	);
}
