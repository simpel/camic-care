import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { prisma } from "@repo/db";
import { getArticleImagesBySlug, getArticles, getTechniqueImagesBySlug } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ArticleThumbnail } from "@/src/features/articles/article-thumbnail";
import { TechniqueThumbnail } from "@/src/features/techniques/technique-thumbnail";
import { JoinWaitlistForm } from "@/src/features/waitlist/join-waitlist-form";

// Small preview beside a homepage leadin row's title/hook text — distinct
// from the full-width card thumbnail on the /library/articles and
// /library/techniques index pages, which stack the image above the text
// instead.
const LEADIN_THUMBNAIL_CLASSNAME = "aspect-square w-20 shrink-0 rounded-md sm:w-24";
const FEATURED_TECHNIQUE_COUNT = 3;

// Below-the-fold only (#118 kept the composer the sole above-the-fold
// surface) — a big, visual pass over the same feature set lib/pricing.ts
// lists in detail, not a duplicate of that copy.
const FEATURES = [
	{
		title: "Guided techniques",
		description:
			"The full library of CBT, ACT, DBT and more, walked through step by step, in conversation.",
	},
	{
		title: "AI insights",
		description:
			"Themes, patterns and emotional trajectory, surfaced automatically from what you talk about.",
	},
	{
		title: "Persistent memory",
		description:
			"The assistant recalls your past sessions, so every conversation picks up where the last one left off.",
	},
	{
		title: "Progress reports",
		description:
			"Weekly and monthly reports, delivered straight to your inbox, no dashboard required.",
	},
] as const;

export async function HomepageFeatures() {
	const [areas, articles, articleImagesBySlug, featuredTechniques, techniqueImagesBySlug] =
		await Promise.all([
			prisma.area.findMany({ orderBy: { name: "asc" } }),
			getArticles(),
			getArticleImagesBySlug(),
			prisma.technique.findMany({
				// Name as a tiebreaker, not decoration: on a freshly seeded production
			// database every `usageCount` is 0 (it accumulates from real traffic —
			// the seed no longer invents popularity numbers), so without this the
			// order is whatever Postgres happens to return and can change between
			// requests.
			orderBy: [{ usageCount: "desc" }, { name: "asc" }],
				take: FEATURED_TECHNIQUE_COUNT,
			}),
			getTechniqueImagesBySlug(),
		]);
	const guides = articles.filter((a) => a.category === "Guide");

	return (
		<>
			<section className="relative px-4 py-20 sm:py-28">
				<div className="mx-auto flex w-full container-standard flex-col gap-16">
					<h2 className="container-standard text-4xl font-medium text-balance text-foreground sm:text-5xl">
						Everything you need, in one conversation.
					</h2>

					<div className="grid grid-cols-1 gap-x-8 gap-y-16 sm:grid-cols-2 sm:gap-y-12">
						{FEATURES.map(({ title, description }) => (
							<div key={title} className="flex flex-col gap-3">
								<h3 className="text-xl font-medium text-foreground">{title}</h3>
								<p className="text-base text-muted-foreground text-balance">
									{description}
								</p>
							</div>
						))}
					</div>
				</div>
			</section>

			<section className="relative px-4 py-20 sm:py-28">
				<div className="mx-auto flex w-full container-standard flex-col gap-16">
					<div className="flex flex-col gap-4">
						<h2 className="container-standard text-4xl font-medium text-balance text-foreground sm:text-5xl">
							Not sure where to start?
						</h2>
						<p className="container-standard text-lg text-balance text-muted-foreground">
							Short, practical reads on what you might be going through, each
							one opens straight into a technique you can talk through.
						</p>
					</div>

					<div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
						{guides.map(({ slug, title, hook }) => (
							<Link
								key={slug}
								href={`/library/articles/${slug}`}
								className="group flex items-center gap-4"
							>
								<ArticleThumbnail
									title={title}
									image={articleImagesBySlug.get(slug)}
									className={LEADIN_THUMBNAIL_CLASSNAME}
								/>
								<div className="flex flex-col gap-1">
									<div className="flex items-center justify-between gap-2">
										<h3 className="text-xl font-medium text-foreground underline-offset-4 group-hover:underline">
											{title}
										</h3>
										<ArrowRight className="size-5 shrink-0 text-muted-foreground" />
									</div>
									<p className="text-base text-muted-foreground text-balance">
										{hook}
									</p>
								</div>
							</Link>
						))}
					</div>

					<div>
						<Button variant="outline" render={<Link href="/library/articles" />} nativeButton={false}>
							Read all guides
						</Button>
					</div>
				</div>
			</section>

			<section className="relative px-4 py-20 sm:py-28">
				<div className="mx-auto flex w-full container-standard flex-col gap-16">
					<div className="flex flex-col gap-4">
						<h2 className="container-standard text-4xl font-medium text-balance text-foreground sm:text-5xl">
							A few to try first.
						</h2>
						<p className="container-standard text-lg text-balance text-muted-foreground">
							The most-used techniques in the library, each one opens
							straight into a guided conversation.
						</p>
					</div>

					<div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
						{featuredTechniques.map(({ id, slug, name, tagline, description }) => (
							<Link
								key={id}
								href={`/library/techniques/${slug}`}
								className="group flex items-center gap-4"
							>
								<TechniqueThumbnail
									title={name}
									image={techniqueImagesBySlug.get(slug)}
									className={LEADIN_THUMBNAIL_CLASSNAME}
								/>
								<div className="flex flex-col gap-1">
									<div className="flex items-center justify-between gap-2">
										<h3 className="text-xl font-medium text-foreground underline-offset-4 group-hover:underline">
											{name}
										</h3>
										<ArrowRight className="size-5 shrink-0 text-muted-foreground" />
									</div>
									<p className="text-base text-muted-foreground text-balance">
										{tagline ?? description}
									</p>
								</div>
							</Link>
						))}
					</div>
				</div>
			</section>

			<section className="relative px-4 py-20 sm:py-28">
				<div className="mx-auto flex w-full container-standard flex-col gap-16">
					<div className="flex flex-col gap-4">
						<h2 className="container-standard text-4xl font-medium text-balance text-foreground sm:text-5xl">
							A technique for every moment.
						</h2>
						<p className="container-standard text-lg text-balance text-muted-foreground">
							{areas.length} areas of evidence-based therapy, each one guiding
							a real conversation instead of a worksheet.
						</p>
					</div>

					<div className="grid grid-cols-1 gap-x-8 gap-y-14 sm:grid-cols-2 sm:gap-y-10 lg:grid-cols-3">
						{areas.map(({ id, slug, name, description }) => (
							<Link
								key={id}
								href={`/areas/${slug}`}
								className="group flex flex-col gap-2"
							>
								<div className="flex items-center justify-between gap-2">
									<h3 className="text-xl font-medium text-foreground underline-offset-4 group-hover:underline">
										{name}
									</h3>
									<ArrowRight className="size-5 shrink-0 text-muted-foreground" />
								</div>
								<p className="text-base text-muted-foreground text-balance">
									{description}
								</p>
							</Link>
						))}
					</div>

					<div>
						<Button variant="outline" render={<Link href="/library/techniques" />} nativeButton={false}>
							Browse all techniques
						</Button>
					</div>
				</div>
			</section>

			<section className="relative px-4 py-20 sm:py-28 border-t border-border/40">
				<div className="mx-auto flex w-full container-standard flex-col items-center gap-8 text-center">
					<div className="flex flex-col items-center gap-3">
						<h2 className="container-standard text-3xl font-medium text-balance text-foreground sm:text-4xl">
							Get early access
						</h2>
						<p className="text-lg text-muted-foreground text-balance max-w-prose">
							We&apos;re onboarding gradually. Leave your email and we&apos;ll send you an
							invite.
						</p>
					</div>
					<div className="flex w-full justify-center">
						<JoinWaitlistForm variant="inline" size="xl" />
					</div>
				</div>
			</section>
		</>
	);
}
