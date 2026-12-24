import { APP_NAME } from "@/lib/app-name";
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
import { Heading } from "@repo/ui/components/heading";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { publicPageMetadata } from "@/lib/metadata";
import { auth } from "@/lib/auth";
import { TechniqueCta } from "@/src/features/techniques/technique-cta";
import { TechniqueThumbnail } from "@/src/features/techniques/technique-thumbnail";
import { getTechniqueExplainer } from "@/src/features/techniques/explainers";
import { getTechniqueImage } from "@repo/db/queries";
import {
	Card,
	CardContent,
	CardHeader,
} from "@repo/ui/shadcn/components/ui/card";

const getTechnique = cache(async (slug: string) => {
	return prisma.technique.findUnique({
		where: { slug },
		include: {
			area: true,
			variables: { orderBy: { order: "asc" } },
			// The "Sound like you?" cards, which used to read the
			// `triggerExamples` string array. Only `utterance` cues: the somatic,
			// behaviour and situation ones are written to be *matched* against, not
			// read — "been in bed since Thursday" is a good retrieval cue and a
			// strange thing to show someone as a quote about themselves.
			cues: {
				where: { kind: "utterance" },
				orderBy: { createdAt: "asc" },
				select: { id: true, text: true },
			},
		},
	});
});

export async function generateMetadata({
	params,
}: {
	params: Promise<{ slug: string }>;
}): Promise<Metadata> {
	const { slug } = await params;
	const [technique, ogImage] = await Promise.all([getTechnique(slug), getTechniqueImage(slug)]);
	if (!technique) return {};

	return publicPageMetadata({
		title: technique.name,
		description: technique.tagline ?? technique.description,
		path: `/library/techniques/${technique.slug}`,
		image: ogImage && { url: ogImage.url, alt: technique.name },
	});
}

export default async function TechniqueDetailPage({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;

	const [technique, session, heroImage] = await Promise.all([
		getTechnique(slug),
		auth.api.getSession({ headers: await headers() }),
		getTechniqueImage(slug),
	]);

	if (!technique) {
		notFound();
	}

	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "DefinedTerm",
		name: technique.name,
		description: technique.description,
		...(heroImage ? { image: new URL(heroImage.url, process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").href } : {}),
		inDefinedTermSet: {
			"@type": "DefinedTermSet",
			name: `${APP_NAME} techniques`,
			url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030"}/library/techniques`,
		},
	};

	const ExplainerComponent = getTechniqueExplainer(slug);

	return (
		<div className="flex flex-col">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{
					__html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
				}}
			/>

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
								render={<Link href="/library" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Library
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbLink
								render={<Link href="/library/techniques" />}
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
			</BreadcrumbPortal>

			{/* Hero Header */}
			<div className="mx-auto flex w-full max-w-prose flex-col items-start gap-4 px-4 pt-20 pb-8">
				<Link
					href={`/areas/${technique.area.slug}`}
					className="font-heading text-lg font-normal text-muted-foreground hover:underline"
				>
					{technique.area.name}
				</Link>
				<Heading as="h1" size="h2">
					{technique.name}
				</Heading>
				<p className="text-xl text-muted-foreground text-balance">
					{technique.tagline ?? technique.description}
				</p>
				<TechniqueCta techniqueSlug={technique.slug} loggedIn={Boolean(session)} />
			</div>

			{heroImage && (
				<div className="mx-auto w-full max-w-2xl px-4 pb-8">
					<TechniqueThumbnail title={technique.name} image={heroImage} />
				</div>
			)}

			{/* Render MDX Explainer if registered */}
			{ExplainerComponent ? (
				<>
					{/* `prose prose-lg` matches the /library/articles and
					    /privacy wrappers so an explainer reads identically to an
					    article. No `max-w-prose` (prose caps itself at 65ch) and no
					    `dark:prose-invert` (globals.css maps `--tw-prose-*` onto
					    tokens that already flip under `.dark`). The interactive
					    widgets these explainers embed opt out via `not-prose`. */}
					<div className="prose prose-lg mx-auto w-full px-4 pb-12">
						<ExplainerComponent />
					</div>
					{technique.evidenceSource && (
						<div className="mx-auto flex w-full max-w-prose flex-col gap-3 border-t border-border px-4 pt-8 pb-28">
							<Heading>Sources</Heading>
							<p className="font-mono text-sm leading-relaxed text-muted-foreground">
								{technique.evidenceSource}
							</p>
						</div>
					)}
				</>
			) : (
				<>
					{/* Fallback DB cards layout for non-MDX entries */}
					{technique.cues.length > 0 && (
						<div className="mx-auto flex w-full container-standard flex-col items-center gap-4 px-4 pb-8 text-center">
							<Heading as="h2" size="h4">Sound like you?</Heading>
							<ul className="flex flex-wrap justify-center gap-4">
								{technique.cues.map((cue) => (
									<li key={cue.id} className="w-full max-w-xs sm:w-[calc(50%-0.5rem)] lg:w-[calc(25%-0.75rem)]">
										<Card className="p-6">&ldquo;{cue.text}&rdquo;</Card>
									</li>
								))}
							</ul>
						</div>
					)}

					<div className="mx-auto flex w-full max-w-prose flex-col gap-16 px-4 pb-16">
						{technique.indications && (
							<section className="flex flex-col gap-4">
								<Heading>When it helps most</Heading>
								<p className="text-lg leading-relaxed text-muted-foreground">
									{technique.indications}
								</p>
							</section>
						)}
					</div>

					{(technique.benefitSummary || technique.variables.length > 0) && (
						<Card className="mx-auto flex border-none shadow-none container-standard flex-col gap-8 mb-16 bg-accent/20 p-8 md:flex-row md:gap-16">
							{technique.benefitSummary && (
								<section className="flex flex-1 flex-col gap-4">
									<Heading as="h2">Why it works</Heading>
									<p className="max-w-prose text-lg leading-relaxed text-muted-foreground">
										{technique.benefitSummary}
									</p>
								</section>
							)}

							{technique.variables.length > 0 && (
								<Card className="w-full shrink-0 self-start md:w-96">
									<CardHeader>
										<Heading size="h3" as="h3">What you&rsquo;ll bring</Heading>
									</CardHeader>
									<CardContent>
										<ol>
											{technique.variables.map((variable, index) => (
												<li key={variable.id} className="mb-4 last:mb-0">
													<span className="text-sm text-primary">
														{String(index + 1).padStart(2, "0")}{" "}
													</span>
													<span className="font-medium">{variable.label}</span>{" "}
													<span className="text-muted-foreground">
														{variable.placeholder ?? variable.description}
													</span>
												</li>
											))}
										</ol>
									</CardContent>
								</Card>
							)}
						</Card>
					)}

					<div className="mx-auto flex w-full max-w-prose flex-col gap-16 px-4 pb-28">
						{technique.bestForSummary && (
							<section className="flex flex-col gap-4">
								<Heading>Good for</Heading>
								<p className="text-lg leading-relaxed text-muted-foreground">
									{technique.bestForSummary}
								</p>
							</section>
						)}

						{technique.safetyNote && (
							<section className="flex flex-col gap-4">
								<Heading>Not the right fit if&hellip;</Heading>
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
								<Heading>Sources</Heading>
								<p className="font-mono text-sm leading-relaxed text-muted-foreground">
									{technique.evidenceSource}
								</p>
							</section>
						)}
					</div>
				</>
			)}
		</div>
	);
}
