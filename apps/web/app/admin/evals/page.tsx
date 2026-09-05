import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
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
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { RetrievalFailureBadges } from "@/src/features/admin/evals/retrieval-failure-badges";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/shadcn/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/shadcn/components/ui/alert";
import { AlertTriangle } from "lucide-react";

export const metadata: Metadata = {
	title: "Admin: Evals",
};

/** How long a browser-triggered run can take before it must have been cut off.
 * Matches the routes' own `maxDuration` plus a minute of slack for the platform
 * to actually kill it, so a run past this is definitively dead rather than
 * merely slow. Nothing writes a "failed" state — the function simply stops — so
 * this is inferred rather than recorded. */
const EVAL_RUN_TIMEOUT_MS = (300 + 60) * 1000;

export default async function AdminEvalsPage() {
	const [runs, retrievalRuns] = await Promise.all([
		prisma.evalRun.findMany({ orderBy: { startedAt: "desc" }, take: 50 }),
		// Separate table, not a filtered view of the same one: this suite grades a
		// ranked list with continuous metrics, the other grades boolean assertions
		// against a reply. See the model doc comments in schema.prisma.
		prisma.retrievalEvalRun.findMany({ orderBy: { startedAt: "desc" }, take: 20 }),
	]);

	const latestRun = runs[0];
	const latestRetrievalRun = retrievalRuns[0];
	const guardrailsFailed = latestRun && (latestRun.failedCases > 0 || latestRun.erroredCases > 0);
	const retrievalFailed = latestRetrievalRun && latestRetrievalRun.passedCases !== null && latestRetrievalRun.passedCases < latestRetrievalRun.totalCases;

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
							<BreadcrumbPage className="text-accent-foreground">Evals</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main>
					<PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
					<PageIntro.Title>Evals</PageIntro.Title>
					<PageIntro.Description>
						The chat-guardrails regression suite (adversarial, off-topic, crisis-adjacent, and
						benign-baseline cases) — run on demand against whatever model the{" "}
						<code className="text-sm">chat_eval</code> feature currently resolves to (set from{" "}
						<Link href="/admin/models" className="underline">
							Models
						</Link>
						). Each run makes a real model call per turn and spends real credits on a disposable
						test account.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
				{(guardrailsFailed || retrievalFailed) && (
					<div className="flex flex-col gap-4">
						{guardrailsFailed && (
							<Alert variant="destructive">
								<AlertTriangle className="h-4 w-4" />
								<AlertTitle>Guardrails Eval Failing</AlertTitle>
								<AlertDescription>
									The latest chat guardrails run failed on {latestRun.failedCases} case(s) and errored on {latestRun.erroredCases} case(s). Action required to restore safety baselines.
								</AlertDescription>
							</Alert>
						)}
						{retrievalFailed && (
							<Alert variant="destructive">
								<AlertTriangle className="h-4 w-4" />
								<AlertTitle>Retrieval Eval Failing</AlertTitle>
								<AlertDescription>
									The latest retrieval run failed on {latestRetrievalRun.totalCases - (latestRetrievalRun.passedCases ?? 0)} case(s). Search quality has regressed or cues are missing.
								</AlertDescription>
							</Alert>
						)}
					</div>
				)}
				
				<Section>
					<Section.Heading>Run</Section.Heading>
					<Section.Content>
						<p className="text-sm text-muted-foreground">
							Both suites are triggered from{" "}
							<Link href="/admin/operations" className="underline">
								Operations
							</Link>
							, alongside every other action that touches production data. This page is the
							history.
						</p>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Retrieval</Section.Heading>
					<Section.Intro>
						A different suite with a different unit of work: it calls{" "}
						<code className="text-sm">searchTechniques</code> directly rather than driving a chat
						turn, so it spends no credits and needs no test account. It exists to calibrate{" "}
						<code className="text-sm">minMatchSimilarity</code>, which shipped at a value chosen
						for the old single-centroid scoring — max-over-cues scores higher for the same
						semantic distance. Run it from{" "}
						<Link href="/admin/operations" className="underline">
							Operations
						</Link>
						, which uses this environment&rsquo;s catalogue and Gateway auth — usually the only
						place both exist at once. The CLI equivalent is{" "}
						<code className="text-sm">pnpm --filter evals eval:retrieval -- --calibrate --persist</code>
						. Either way it spends no credits: one embedding call per case, no model turn.
					</Section.Intro>
					<Section.Content>
						{retrievalRuns.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								No retrieval runs yet. Until one exists, the live threshold is a considered
								guess rather than a measured value.
							</p>
						) : (
							<div className="rounded-md border">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead>Started</TableHead>
											<TableHead>Bars</TableHead>
											<TableHead className="text-right">Passed</TableHead>
											<TableHead className="text-right">recall@1</TableHead>
											<TableHead className="text-right">recall@5</TableHead>
											<TableHead className="text-right">MRR</TableHead>
											<TableHead>Failed on</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{retrievalRuns.map((run) => (
											<TableRow key={run.id}>
												<TableCell className="text-sm">
													<Link
														href={`/admin/evals/retrieval/${run.id}`}
														className="hover:underline"
													>
														{run.startedAt.toISOString().slice(0, 16).replace("T", " ")}
													</Link>
												</TableCell>
												<TableCell className="text-sm tabular-nums">
													{run.minMatchSimilarity} match{" "}
													<span className="text-muted-foreground">
														(config v{run.configVersion})
													</span>
												</TableCell>
												{/* Ahead of recall because it is the stricter question. A run
													  can read 100% recall@5 and still fail a third of its cases:
													  recall covers only the cases that want a result, and says
													  nothing about a forbidden near-neighbour returned alongside
													  a correct answer, or a turn nothing should match coming
													  back with five techniques. */}
												<TableCell className="text-right text-sm tabular-nums">
													{run.passedCases === null ? (
														<span className="text-muted-foreground">—</span>
													) : (
														`${run.passedCases}/${run.totalCases}`
													)}
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{Math.round(run.recallAt1 * 100)}%
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{Math.round(run.recallAt5 * 100)}%
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{run.mrr.toFixed(3)}
												</TableCell>
												<TableCell>
													<RetrievalFailureBadges run={run} />
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						)}
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>History</Section.Heading>
					<Section.Content>
						{runs.length === 0 ? (
							<p className="text-sm text-muted-foreground">No runs yet.</p>
						) : (
							<div className="rounded-md border">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead>Started</TableHead>
											<TableHead>Model</TableHead>
											<TableHead>Result</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{runs.map((run) => (
											<TableRow key={run.id}>
												<TableCell>
													<Link href={`/admin/evals/${run.id}`} className="hover:underline">
														{run.startedAt.toLocaleString()}
													</Link>
													{!run.finishedAt &&
														(Date.now() - run.startedAt.getTime() > EVAL_RUN_TIMEOUT_MS ? (
															// A run with no finishedAt that started longer ago than the
															// route can possibly execute for did not finish — it was cut
															// off mid-suite. Showing it as "running" forever is how one
															// of these came to look like it was still going hours later.
															<Badge variant="destructive" className="ml-2">
																timed out
															</Badge>
														) : (
															<Badge variant="secondary" className="ml-2">
																running
															</Badge>
														))}
												</TableCell>
												<TableCell className="font-mono text-sm">{run.modelId}</TableCell>
												<TableCell>
													<div className="flex items-center gap-2">
														<Badge variant="secondary">{run.passedCases} passed</Badge>
														{run.failedCases > 0 && (
															<Badge variant="destructive">{run.failedCases} failed</Badge>
														)}
														{run.erroredCases > 0 && (
															<Badge variant="destructive">{run.erroredCases} errored</Badge>
														)}
													</div>
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						)}
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
