import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@repo/db";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";

export default async function TechniqueDetailPage({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;

	const technique = await prisma.technique.findUnique({
		where: { slug },
		include: {
			school: true,
			category: true,
			variables: { orderBy: { order: "asc" } },
		},
	});

	if (!technique) {
		notFound();
	}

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
								<BreadcrumbLink
									render={<Link href="/techniques" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Techniques
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									{technique.name}
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction>
							<WordMark>Therapy</WordMark>
						</PageHeader.BreadcrumbAction>
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>
							{technique.school.name} &middot; {technique.category.name}
						</PageHeader.Eyebrow>
						<PageHeader.Title>{technique.name}</PageHeader.Title>
						<PageHeader.Description>
							{technique.tagline ?? technique.description}
						</PageHeader.Description>
					</PageHeader.Main>

					{technique.triggerExamples.length > 0 && (
						<PageHeader.Aside>
							<ul className="flex flex-col gap-3">
								{technique.triggerExamples.map((example) => (
									<li
										key={example}
										className="text-lg text-accent-foreground/70 italic"
									>
										&ldquo;{example}&rdquo;
									</li>
								))}
							</ul>
						</PageHeader.Aside>
					)}
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-2xl flex-col gap-16 px-4 py-16">
				{technique.indications && (
					<section className="flex flex-col gap-4">
						<h2 className="text-2xl font-semibold">When it helps most</h2>
						<p className="text-lg leading-relaxed text-muted-foreground">
							{technique.indications}
						</p>
					</section>
				)}
			</div>

			{(technique.benefitSummary || technique.variables.length > 0) && (
				<div className="mx-auto max-w-4xl pl-32 py-16 bg-accent/20 relative">
					{technique.benefitSummary && (
						<section className="mr-52 my-8 flex flex-col gap-4">
							<h2 className="text-2xl font-semibold">Why it works</h2>
							<p className="text-lg leading-relaxed text-muted-foreground">
								{technique.benefitSummary}
							</p>
						</section>
					)}

					{technique.variables.length > 0 && (
						<div className="absolute right-0 top-1/2 w-96 shrink-0 self-start border-2 translate-x-1/2 -translate-y-1/2 border-border bg-secondary p-6 pt-10 shadow-sm">
							<h2 className="absolute top-0 left-6 -translate-y-1/2 border-2 border-primary-foreground/30 bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm">
								What you&rsquo;ll bring
							</h2>
							<ol>
								{technique.variables.map((variable, index) => (
									<li key={variable.id} className="mb-4 last:mb-0">
										<span className="font-mono text-sm text-primary">
											{String(index + 1).padStart(2, "0")}{" "}
										</span>
										<span className="font-medium">{variable.label}</span>{" "}
										<span className="text-muted-foreground">
											{variable.placeholder ?? variable.description}
										</span>
									</li>
								))}
							</ol>
						</div>
					)}
				</div>
			)}

			<div className="mx-auto flex w-full max-w-2xl flex-col gap-16 px-4 py-16">
				{technique.bestForSummary && (
					<section className="flex flex-col gap-4">
						<h2 className="text-2xl font-semibold">Good for</h2>
						<p className="text-lg leading-relaxed text-muted-foreground">
							{technique.bestForSummary}
						</p>
					</section>
				)}

				{technique.safetyNote && (
					<section className="flex flex-col gap-4">
						<h2 className="text-2xl font-semibold">
							Not the right fit if&hellip;
						</h2>
						<p className="text-lg leading-relaxed text-muted-foreground">
							{technique.safetyNote}
						</p>
						{technique.contraindications && (
							<p className="text-lg leading-relaxed text-muted-foreground">
								{technique.contraindications}
							</p>
						)}
					</section>
				)}

				{technique.evidenceSource && (
					<section className="flex flex-col gap-3 border-t-2 border-border pt-8">
						<h2 className="text-2xl font-semibold">Sources</h2>
						<p className="font-mono text-sm leading-relaxed text-muted-foreground">
							{technique.evidenceSource}
						</p>
					</section>
				)}
			</div>
		</div>
	);
}
