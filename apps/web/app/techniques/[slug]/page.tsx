import { cache } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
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
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { HeaderNav } from "../../header-nav";

// Shared between generateMetadata and the page body so a request only ever
// does the lookup once (React dedupes calls with identical arguments within
// a single render).
const getTechnique = cache(async (slug: string) => {
	return prisma.technique.findUnique({
		where: { slug },
		include: {
			school: true,
			category: true,
			variables: { orderBy: { order: "asc" } },
		},
	});
});

export async function generateMetadata({
	params,
}: {
	params: Promise<{ slug: string }>;
}): Promise<Metadata> {
	const { slug } = await params;
	const technique = await getTechnique(slug);
	if (!technique) return {};

	return publicPageMetadata({
		title: technique.name,
		description: technique.tagline ?? technique.description,
		path: `/techniques/${technique.slug}`,
	});
}

export default async function TechniqueDetailPage({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	const session = await auth.api.getSession({ headers: await headers() });

	const technique = await getTechnique(slug);

	if (!technique) {
		notFound();
	}

	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "DefinedTerm",
		name: technique.name,
		description: technique.description,
		inDefinedTermSet: {
			"@type": "DefinedTermSet",
			name: "Therapy techniques",
			url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/techniques`,
		},
	};

	return (
		<div className="flex flex-col">
			<script
				type="application/ld+json"
				// Admin-authored content (see the CMS gate in lib/require-admin.ts),
				// not public input — `<` is still escaped so a stray "</script>" in
				// a description can't break out of the tag.
				dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
			/>
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/"><WordMark>Atarasia</WordMark></Link>
					</PageHeader.Brand>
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
						<HeaderNav loggedIn={!!session} />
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
						{session && (
							<Button
								render={<Link href={`/you/session?technique=${technique.slug}`} />}
								nativeButton={false}
							>
								Start a session with this technique
							</Button>
						)}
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
				<div className="relative mx-auto max-w-4xl bg-accent/20 px-4 py-16 md:pl-32">
					{technique.benefitSummary && (
						<section className="my-8 flex flex-col gap-4 md:mr-52">
							<h2 className="text-2xl font-semibold">Why it works</h2>
							<p className="text-lg leading-relaxed text-muted-foreground">
								{technique.benefitSummary}
							</p>
						</section>
					)}

					{technique.variables.length > 0 && (
						<div className="mt-8 w-full shrink-0 self-start border-2 border-border bg-secondary p-6 pt-10 shadow-sm md:absolute md:right-0 md:top-1/2 md:mt-0 md:w-96 md:translate-x-1/2 md:-translate-y-1/2">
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
