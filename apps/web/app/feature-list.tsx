import Link from "next/link";
import { Check } from "lucide-react";
import { learnUrl } from "@/lib/learn";
import { learnLinksFor, type PricingFeature } from "@/lib/pricing";

/**
 * Checkmark feature list used by both /pricing (Free vs Deep Analytics
 * comparison) and the /dashboard/billing upsell card, so the two stay
 * visually and textually in sync. Rows that name a `learnSlugs` feature
 * (see lib/pricing.ts) get an inline "Learn more" link to the matching
 * /learn article.
 */
export function FeatureList({
	features,
	className = "flex flex-col gap-3",
}: {
	features: PricingFeature[];
	className?: string;
}) {
	return (
		<ul className={className}>
			{features.map((feature) => {
				const links = learnLinksFor(feature);
				return (
					<li key={feature.label} className="flex items-start gap-3 text-sm">
						<Check className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden />
						<span className="text-balance">
							{feature.label}
							{links.map((link) => (
								<Link
									key={link.slug}
									href={learnUrl(link.slug)}
									className="ml-2 text-muted-foreground underline hover:text-foreground"
								>
									Learn more
								</Link>
							))}
						</span>
					</li>
				);
			})}
		</ul>
	);
}
