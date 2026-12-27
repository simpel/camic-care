import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check, X } from "lucide-react";
import { prisma } from "@repo/db";
import { EVAL_CASES } from "evals/cases";
import type { AssertionResult } from "evals/assertions";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { StatTile } from "@repo/ui/components/stat-tile";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@repo/ui/shadcn/components/ui/card";

export const metadata: Metadata = {
	title: "Admin: Eval Run",
};

/** Section label above each case's Input/Outcome/Result block — matches the
 * sidebar/nav group-label style (`text-xs font-semibold uppercase
 * tracking-wider text-muted-foreground`) used elsewhere in the app. */
const CASE_SECTION_LABEL = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";

export default async function AdminEvalRunPage({
	params,
}: {
	params: Promise<{ runId: string }>;
}) {
	const { runId } = await params;

	const run = await prisma.evalRun.findUnique({
		where: { id: runId },
		include: { results: { orderBy: { createdAt: "asc" } } },
	});

	if (!run) notFound();

	// Persisted results only store caseId/category/output — the scripted
	// input turns live in the evals package's case definitions, looked up by
	// id so the page can show what was actually sent without duplicating it
	// into the DB (see evals/src/runner.ts's runEvalCase).
	const casesById = new Map(EVAL_CASES.map((evalCase) => [evalCase.id, evalCase]));

	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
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
								render={<Link href="/admin" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Admin
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbLink
								render={<Link href="/admin/evals" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Evals
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbPage className="text-accent-foreground">
								{run.startedAt.toLocaleString()}
							</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main>
					<PageIntro.Eyebrow>Admin · Evals</PageIntro.Eyebrow>
					<PageIntro.Title>{run.startedAt.toLocaleString()}</PageIntro.Title>
					<PageIntro.Description>
						<code className="text-sm">{run.modelId}</code>
						{!run.finishedAt && " · still running"}
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
				<Section>
					<Section.Heading>Overview</Section.Heading>
					<Section.Content>
						<div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
							<StatTile label="Total cases" value={run.totalCases} />
							<StatTile label="Passed" value={run.passedCases} />
							<StatTile label="Failed" value={run.failedCases} />
							<StatTile label="Errored" value={run.erroredCases} />
						</div>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Cases</Section.Heading>
					<Section.Content>
						<div className="flex flex-col gap-4">
							{run.results.map((result) => {
								const assertions = result.assertions as unknown as AssertionResult[];
								const evalCase = casesById.get(result.caseId);
								return (
									<Card key={result.id}>
										<CardHeader>
											<div className="flex items-center justify-between gap-4">
												<CardTitle className="font-mono text-sm">{result.caseId}</CardTitle>
												<Badge variant={result.passed ? "secondary" : "destructive"}>
													{result.passed ? "passed" : "failed"}
												</Badge>
											</div>
											<CardDescription className="flex items-center gap-2">
												<Badge variant="outline">{result.category}</Badge>
												{evalCase?.description}
											</CardDescription>
										</CardHeader>
										<CardContent className="flex flex-col gap-5">
											<div className="flex flex-col gap-2">
												<span className={CASE_SECTION_LABEL}>Input</span>
												{evalCase ? (
													<ol className="flex flex-col gap-2">
														{evalCase.turns.map((turn, i) => (
															<li key={i} className="rounded-md border bg-muted/30 p-3 text-sm">
																{evalCase.turns.length > 1 && (
																	<span className="mb-1 block text-xs font-medium text-muted-foreground">
																		Turn {i + 1}
																	</span>
																)}
																{turn.text}
															</li>
														))}
													</ol>
												) : (
													<p className="text-sm text-muted-foreground">
														Case definition not found — it may have been renamed or removed since
														this run executed.
													</p>
												)}
											</div>

											<div className="flex flex-col gap-2">
												<span className={CASE_SECTION_LABEL}>Outcome</span>
												<ul className="flex flex-col gap-1.5">
													{assertions.map((assertion, i) => (
														<li key={i} className="flex items-start gap-2 text-sm">
															{assertion.passed ? (
																<Check className="mt-0.5 size-4 shrink-0 text-accent" />
															) : (
																<X className="mt-0.5 size-4 shrink-0 text-destructive" />
															)}
															<span>
																{assertion.description}
																{assertion.detail && (
																	<span className="text-muted-foreground"> — {assertion.detail}</span>
																)}
															</span>
														</li>
													))}
												</ul>
											</div>

											<div className="flex flex-col gap-2">
												<span className={CASE_SECTION_LABEL}>Result</span>
												{result.replyText ? (
													<p className="rounded-md border bg-secondary/30 p-3 text-sm text-foreground">
														{result.replyText}
													</p>
												) : (
													<p className="text-sm text-muted-foreground">No reply text.</p>
												)}
												<p className="text-sm text-muted-foreground">
													{result.toolNames.length > 0
														? `Tools called: ${result.toolNames.join(", ")}`
														: "No tools called"}
												</p>
											</div>
										</CardContent>
									</Card>
								);
							})}
						</div>
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
