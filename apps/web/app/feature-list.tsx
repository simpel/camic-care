import Link from "next/link";
import { Check } from "lucide-react";
import { learnUrl } from "@/lib/learn";
import { learnLinksFor, type PricingFeature } from "@/lib/pricing";

/**
 * Checkmark feature list used by both /pricing (Free vs Deep Analytics
 * comparison), the startpage plan teaser, and the /dashboard/billing upsell
 * card, so they all stay in sync off the same source data (lib/pricing.ts).
 * Rows that name a `learnSlugs` feature turn the feature label itself into a
 * link to the matching /learn article, instead of appending "Learn more".
 *
 * Pass `limit` (+ `moreHref`) to show only the top N rows with an
 * "…and more" link — the startpage teaser does this; /pricing omits `limit`
 * to list every row.
 */
export function FeatureList({
	features,
	className = "flex flex-col gap-3",
	limit,
	moreHref,
}: {
	features: PricingFeature[];
	className?: string;
	limit?: number;
	moreHref?: string;
}) {
	const shown = limit != null ? features.slice(0, limit) : features;
	const hasMore = limit != null && features.length > limit;

	return (
		<ul className={className}>
			{shown.map((feature) => {
				const primary = learnLinksFor(feature)[0];
				return (
					<li key={feature.label} className="flex items-start gap-3 text-sm">
						<Check className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden />
						<span className="text-balance">
							{primary ? (
								<Link
									href={learnUrl(primary.slug)}
									className="underline decoration-1 underline-offset-2 hover:decoration-2"
								>
									{feature.label}
								</Link>
							) : (
								feature.label
							)}
						</span>
					</li>
				);
			})}
			{hasMore && moreHref && (
				<li className="pl-7 text-sm">
					<Link
						href={moreHref}
						className="font-medium underline underline-offset-2 hover:decoration-2"
					>
						…and more
					</Link>
				</li>
			)}
		</ul>
	);
}
