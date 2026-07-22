import Link from "next/link";
import { Check } from "lucide-react";
import { learnUrl } from "@/lib/learn";
import { learnLinksFor, type PricingFeature } from "@/lib/pricing";

/**
 * Checkmark feature list used by both /pricing (Free vs Deep Analytics
 * comparison) and the /dashboard/billing upsell card, so the two stay
 * visually and textually in sync. Rows that name a `learnSlugs` feature
 * (see lib/pricing.ts) turn the feature label itself into a link to the
 * matching /learn article, instead of appending a separate "Learn more".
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
		</ul>
	);
}
