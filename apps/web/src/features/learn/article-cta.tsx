import Link from "next/link";
import { Sparkles } from "lucide-react";
import { searchTechniques } from "@repo/db/queries";
import { Heading } from "@repo/ui/components/heading";
import { buttonVariants } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { APP_NAME } from "@/lib/app-name";

/**
 * End-of-article conversion block, rendered on every /learn page just above
 * the crisis <Disclaimer />. Reading a /learn article is always open (these
 * are public, indexable pages — no waitlist gate on the content itself); this
 * is the one place that invites the reader to act on what they just read.
 *
 * Two shapes, driven by whether `relatedQuery` is passed:
 *  - A "how the insights work" article (no query) shows a single primary CTA
 *    into the start-a-visit composer at `/`.
 *  - A problem-first guide (`relatedQuery` set) additionally surfaces up to
 *    three matching techniques from the catalog — the same pg_trgm search the
 *    chat uses (`searchTechniques`, non-mutating, no usage logged) — as
 *    internal links into the technique pages, which each carry their own
 *    "start a session" CTA. This is the top-of-funnel → catalog → composer
 *    path, and it keeps /learn structurally linked to the technique library
 *    that gives it SEO weight.
 */
export async function ArticleCta({
	headline,
	body,
	relatedQuery,
	primaryLabel = "Start a session",
	primaryTechnique,
}: {
	headline?: string;
	body?: string;
	/** Fuzzy phrase matched against the technique catalog for related cards. */
	relatedQuery?: string;
	primaryLabel?: string;
	/** When set, the primary CTA prefills the composer with this technique. */
	primaryTechnique?: string;
}) {
	const related = relatedQuery
		? (await searchTechniques({ query: relatedQuery })).slice(0, 3)
		: [];

	const primaryHref = primaryTechnique
		? `/?technique=${encodeURIComponent(primaryTechnique)}`
		: "/";

	return (
		<section
			aria-labelledby="article-cta-heading"
			className="mt-4 flex flex-col gap-6 border-2 border-border bg-accent/20 p-6 shadow-sm sm:p-8"
		>
			<div className="flex flex-col gap-2">
				<Heading as="h2" size="h4" id="article-cta-heading">
					{headline ?? `Try it in your own words`}
				</Heading>
				<p className="text-muted-foreground text-balance">
					{body ??
						`${APP_NAME} walks you through evidence-based techniques in a real conversation — and turns what you share into the insights described above. Start whenever you're ready.`}
				</p>
			</div>

			{related.length > 0 && (
				<ul className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
					{related.map((t) => (
						<li key={t.slug} className="flex flex-col gap-3">
							<Link
								href={`/techniques/${t.slug}`}
								className="group flex flex-col gap-1"
							>
								<span className="font-heading text-xs font-normal text-muted-foreground">
									{t.school}
								</span>
								<span className="font-medium group-hover:underline">
									{t.name}
								</span>
								<span className="text-sm text-muted-foreground text-balance">
									{t.description}
								</span>
							</Link>
							<Link
								href={`/?technique=${encodeURIComponent(t.slug)}`}
								className={cn(
									buttonVariants({ variant: "outline", size: "sm" }),
									"self-start",
								)}
							>
								Try in a session
							</Link>
						</li>
					))}
				</ul>
			)}

			<div className="flex flex-wrap items-center gap-4">
				<Link href={primaryHref} className={cn(buttonVariants({ size: "lg" }))}>
					{primaryLabel}
					<Sparkles />
				</Link>
				<Link
					href="/techniques"
					className={cn(
						buttonVariants({ variant: "ghost", size: "lg" }),
						"text-muted-foreground",
					)}
				>
					Browse all techniques
				</Link>
			</div>
		</section>
	);
}
