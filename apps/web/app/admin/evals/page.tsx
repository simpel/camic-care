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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/shadcn/components/ui/table";
import { RunEvalsButton } from "@/src/features/admin/evals/run-evals-button";

export const metadata: Metadata = {
	title: "Admin: Evals",
};

export default async function AdminEvalsPage() {
	const runs = await prisma.evalRun.findMany({
		orderBy: { startedAt: "desc" },
		take: 50,
	});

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
				<Section>
					<Section.Heading>Run</Section.Heading>
					<Section.Content>
						<RunEvalsButton />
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
													{!run.finishedAt && (
														<Badge variant="secondary" className="ml-2">
															running
														</Badge>
													)}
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
