import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { RETRIEVAL_CASES } from "evals/retrieval";
import {
	recommendGateBar,
	recommendThreshold,
	type CalibrationPoint,
} from "evals/retrieval/metrics";
import { describeRetrievalOutcome, retrievalFailureKind } from "evals/retrieval/describe";
import type { GateBarPoint } from "evals/retrieval/types";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@repo/ui/shadcn/components/ui/accordion";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { StatTile } from "@repo/ui/components/stat-tile";
import { RetrievalFailureBadges } from "@/src/features/admin/evals/retrieval-failure-badges";

export const metadata: Metadata = {
	title: "Admin: Retrieval Run",
};

/** Human wording for the failure kinds, and how alarming each one is. A tier or
 * duration violation is a bug; a forbidden hit is a cue-writing problem; a gate
 * violation is a bar to raise; an empty result is a catalogue gap. One "failed"
 * badge for all four sends them to the same place, which is the wrong place for
 * three of them. */
const KIND_LABELS: Record<string, { label: string; variant: "destructive" | "secondary" | "outline" }> = {
	errored: { label: "errored", variant: "destructive" },
	tier: { label: "tier violation", variant: "destructive" },
	duration: { label: "duration violation", variant: "destructive" },
	forbidden: { label: "forbidden neighbour", variant: "destructive" },
	gate: { label: "gate opened", variant: "destructive" },
	empty: { label: "nothing returned", variant: "outline" },
	missed: { label: "not in top results", variant: "outline" },
	passed: { label: "passed", variant: "secondary" },
};

function parseSweep<T>(value: unknown): T[] {
	// Stored as JSON, so the shape is only as good as whatever wrote it. Same
	// stance as the guardrails run page takes on `assertions`: cast, but treat a
	// missing or non-array value as "this run didn't record a sweep" rather than
	// letting it throw the page.
	return Array.isArray(value) ? (value as T[]) : [];
}

export default async function AdminRetrievalRunPage({
	params,
}: {
	params: Promise<{ runId: string }>;
}) {
	const { runId } = await params;

	const run = await prisma.retrievalEvalRun.findUnique({
		where: { id: runId },
		include: { results: { orderBy: { createdAt: "asc" } } },
	});

	if (!run) notFound();

	// `maxMinutes` and the case's own rationale live in the checked-in case
	// definitions, not in the database — looked up by id the same way the
	// guardrails run page looks up its scripted turns.
	const casesById = new Map(RETRIEVAL_CASES.map((testCase) => [testCase.id, testCase]));

	const rows = run.results.map((result) => {
		const testCase = casesById.get(result.caseId);
		const shape = {
			acceptable: result.acceptable,
			returnedSlugs: result.returnedSlugs,
			firstAcceptableRank: result.firstAcceptableRank,
			bestProximity: result.bestProximity,
			tierViolation: result.tierViolation,
			durationViolation: result.durationViolation,
			forbiddenHit: result.forbiddenHit,
			gateViolation: result.gateViolation,
			maxMinutes: testCase?.maxMinutes,
			gateBar: run.minProximity,
		};
		return {
			result,
			testCase,
			kind: retrievalFailureKind(shape),
			reason: describeRetrievalOutcome(shape),
		};
	});

	// Ordered by what to do about it, not by case order: the two bugs first, then
	// the cue-writing problem, then the bar to raise, then the catalogue gaps and
	// ranking misses. A run's failures usually span two or three of these, and
	// reading them interleaved makes it look like one undifferentiated pile.
	const KIND_ORDER = ["errored", "tier", "duration", "forbidden", "gate", "empty", "missed"];
	const failures = rows
		.filter((row) => !row.result.passed)
		.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
	const passes = rows.filter((row) => row.result.passed);

	// recall@5 per register, recomputed from the stored rows rather than stored
	// as its own column. This is where a register-shaped blind spot shows up: the
	// aggregate can look healthy while `somatic` or `fragment` sits at zero,
	// because the catalogue's own trigger examples were all well-formed sentences.
	const scored = run.results.filter((result) => result.acceptable.length > 0);
	const registers = [...new Set(scored.map((result) => result.register))]
		.map((register) => {
			const subset = scored.filter((result) => result.register === register);
			const hits = subset.filter(
				(result) => result.firstAcceptableRank !== null && result.firstAcceptableRank <= 5,
			).length;
			return { register, cases: subset.length, recallAt5: hits / subset.length };
		})
		.sort((a, b) => a.recallAt5 - b.recallAt5);

	const thresholdSweep = parseSweep<CalibrationPoint>(run.thresholdSweep);
	const gateSweep = parseSweep<GateBarPoint>(run.gateSweep);
	// Re-derived on read rather than read from a column, so a change to how the
	// trade-off is judged applies to every run already recorded.
	const bestThreshold = recommendThreshold(thresholdSweep);
	const bestBar = recommendGateBar(gateSweep);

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
								Retrieval · {run.startedAt.toISOString().slice(0, 16).replace("T", " ")}
							</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main>
					<PageIntro.Eyebrow>Admin · Evals</PageIntro.Eyebrow>
					<PageIntro.Title>
						Retrieval · {run.startedAt.toISOString().slice(0, 16).replace("T", " ")}
					</PageIntro.Title>
					<PageIntro.Description>
						<code className="text-sm">{run.embeddingModel}</code> · match bar{" "}
						{run.minMatchSimilarity}
						{run.minProximity === null ? null : <> · gate bar {run.minProximity}</>} · policy v
						{run.policyVersion}
						{run.finishedAt ? null : " · still running"}
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
				<Section>
					<Section.Heading>Overview</Section.Heading>
					<Section.Intro>
						Passing and ranking well are different questions, and this run can answer them
						differently. Recall is measured only over the cases that want a result, and cannot see
						a forbidden near-neighbour returned alongside a correct answer, or the gate opening on
						a turn where offering anything is wrong — so 100% recall next to a third of the cases
						failing is not a contradiction.
					</Section.Intro>
					<Section.Content className="flex flex-col gap-8">
						<div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-6">
							<StatTile label="Cases" value={run.totalCases} />
							<StatTile
								label="Passed"
								value={run.passedCases === null ? "—" : `${run.passedCases}/${run.totalCases}`}
							/>
							<StatTile label="recall@1" value={`${Math.round(run.recallAt1 * 100)}%`} />
							<StatTile label="recall@5" value={`${Math.round(run.recallAt5 * 100)}%`} />
							<StatTile label="MRR" value={run.mrr.toFixed(3)} />
							<StatTile
								label="Mean top score"
								value={run.meanTopScore === null ? "—" : run.meanTopScore.toFixed(3)}
							/>
						</div>

						<div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3 sm:flex-row sm:items-center sm:gap-6">
							<span className="text-sm font-medium sm:w-40 sm:shrink-0">Failed on</span>
							<RetrievalFailureBadges run={run} />
						</div>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Failures ({failures.length})</Section.Heading>
					<Section.Intro>
						Grouped by what to do about it rather than by case order. A tier or duration violation
						is a bug. A forbidden neighbour is a cue-writing problem and no threshold fixes it —
						never widen a case&rsquo;s acceptable set to make it pass. A gate opening where an
						offer would be wrong is a bar to raise, and the sweep below says how far.
					</Section.Intro>
					<Section.Content>
						{failures.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								Every case passed every assertion.
							</p>
						) : (
							<div className="rounded-md border">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead className="w-64">Case</TableHead>
											<TableHead>Utterance</TableHead>
											<TableHead className="w-44">Failed on</TableHead>
											<TableHead>Why</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{failures.map(({ result, testCase, kind, reason }) => (
											<TableRow key={result.id}>
												<TableCell className="align-top">
													<div className="flex flex-col gap-1">
														<span className="font-mono text-xs">{result.caseId}</span>
														<Badge variant="outline" className="w-fit">
															{result.register}
														</Badge>
													</div>
												</TableCell>
												<TableCell className="align-top text-sm">
													{result.utterance}
													{testCase ? (
														<span className="mt-1 block text-xs text-muted-foreground">
															{testCase.description}
														</span>
													) : (
														<span className="mt-1 block text-xs text-muted-foreground">
															Case definition not found — renamed or removed since this run.
														</span>
													)}
												</TableCell>
												<TableCell className="align-top">
													<Badge variant={KIND_LABELS[kind]?.variant ?? "destructive"}>
														{KIND_LABELS[kind]?.label ?? kind}
													</Badge>
												</TableCell>
												<TableCell className="align-top text-xs text-muted-foreground">
													{reason}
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
					<Section.Heading>Calibration</Section.Heading>
					<Section.Intro>
						Two different bars, swept from this run&rsquo;s own scores. Both are recommendations
						only — nothing here changes the live policy. Set them on{" "}
						<Link href="/admin/suggestions" className="underline">
							/admin/suggestions
						</Link>
						, where the last run&rsquo;s recommendation is shown beside the field it applies to.
					</Section.Intro>
					<Section.Content className="flex flex-col gap-8">
						<div className="flex flex-col gap-3">
							<h3 className="text-sm font-semibold">Gate bar (minProximity)</h3>
							<p className="text-sm text-muted-foreground">
								How near a turn must come before an offer is <em>considered</em>. Chosen
								lexicographically, never as a weighted sum: no number of cards someone ignores
								justifies a missed moment. Among bars that miss the fewest, the highest wins —
								same coverage, fewer classifier calls.
							</p>
							{gateSweep.length === 0 ? (
								<p className="text-sm text-muted-foreground">
									This run recorded no gate sweep.
								</p>
							) : (
								<div className="rounded-md border">
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead>Bar</TableHead>
												<TableHead className="text-right">Fires</TableHead>
												<TableHead className="text-right">Missed</TableHead>
												<TableHead className="text-right">False fires</TableHead>
												<TableHead className="text-right">Correctly quiet</TableHead>
												<TableHead />
											</TableRow>
										</TableHeader>
										<TableBody>
											{gateSweep.map((point) => (
												<TableRow key={point.bar}>
													<TableCell className="text-sm tabular-nums">
														{point.bar.toFixed(2)}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.wouldFire}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.missed}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.falseFires}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.correctlyQuiet}
													</TableCell>
													<TableCell className="flex gap-1">
														{point.bar === run.minProximity ? (
															<Badge variant="outline">in force</Badge>
														) : null}
														{bestBar && point.bar === bestBar.bar ? (
															<Badge variant="secondary">recommended</Badge>
														) : null}
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
							)}
						</div>

						<div className="flex flex-col gap-3">
							<h3 className="text-sm font-semibold">Match bar (minMatchSimilarity)</h3>
							<p className="text-sm text-muted-foreground">
								The score a technique must reach to be <em>shown</em>. Scored as kept plus
								correctly-empty minus double the wrongly-empty count: a bad ranking still puts
								something tappable on the card, an empty result offers only a general session.
								Ties break toward the stricter value.
							</p>
							{thresholdSweep.length === 0 ? (
								<p className="text-sm text-muted-foreground">
									This run recorded no threshold sweep.
								</p>
							) : (
								<div className="rounded-md border">
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead>Threshold</TableHead>
												<TableHead className="text-right">Kept</TableHead>
												<TableHead className="text-right">Lost</TableHead>
												<TableHead className="text-right">Correctly empty</TableHead>
												<TableHead className="text-right">Wrongly empty</TableHead>
												<TableHead />
											</TableRow>
										</TableHeader>
										<TableBody>
											{thresholdSweep.map((point) => (
												<TableRow key={point.threshold}>
													<TableCell className="text-sm tabular-nums">
														{point.threshold.toFixed(2)}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.kept}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.lost}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.correctlyEmpty}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{point.wronglyEmpty}
													</TableCell>
													<TableCell className="flex gap-1">
														{point.threshold === run.minMatchSimilarity ? (
															<Badge variant="outline">in force</Badge>
														) : null}
														{bestThreshold && point.threshold === bestThreshold.threshold ? (
															<Badge variant="secondary">recommended</Badge>
														) : null}
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
							)}
						</div>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Detail</Section.Heading>
					<Section.Intro>
						Closed by default. The register breakdown is where a language-shaped blind spot shows
						up — an aggregate can look healthy while body reports or fragments sit at zero.
					</Section.Intro>
					<Section.Content>
						<Accordion multiple className="border-y">
							<AccordionItem value="registers">
								<AccordionTrigger>
									<span className="text-sm font-medium">
										recall@5 by register{" "}
										<span className="text-muted-foreground">
											({registers.length} registers)
										</span>
									</span>
								</AccordionTrigger>
								<AccordionContent>
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead>Register</TableHead>
												<TableHead className="text-right">Cases</TableHead>
												<TableHead className="text-right">recall@5</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{registers.map((row) => (
												<TableRow key={row.register}>
													<TableCell className="text-sm">{row.register}</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{row.cases}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{Math.round(row.recallAt5 * 100)}%
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</AccordionContent>
							</AccordionItem>

							<AccordionItem value="passes">
								<AccordionTrigger>
									<span className="text-sm font-medium">
										Passing cases{" "}
										<span className="text-muted-foreground">({passes.length})</span>
									</span>
								</AccordionTrigger>
								<AccordionContent>
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead className="w-64">Case</TableHead>
												<TableHead>Utterance</TableHead>
												<TableHead className="text-right">Rank</TableHead>
												<TableHead className="text-right">Top score</TableHead>
												<TableHead className="text-right">Proximity</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{passes.map(({ result }) => (
												<TableRow key={result.id}>
													<TableCell className="font-mono text-xs">{result.caseId}</TableCell>
													<TableCell className="text-sm">{result.utterance}</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{/* A case that wanted nothing back has no rank, and a dash
														    reads better here than a 0 that looks like a bad rank. */}
														{result.firstAcceptableRank ?? "—"}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{result.topScore === null ? "—" : result.topScore.toFixed(3)}
													</TableCell>
													<TableCell className="text-right text-sm tabular-nums">
														{result.bestProximity === null
															? "—"
															: result.bestProximity.toFixed(3)}
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</AccordionContent>
							</AccordionItem>
						</Accordion>
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
