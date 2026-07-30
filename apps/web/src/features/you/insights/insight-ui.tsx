import Link from "next/link";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { CardFooter } from "@repo/ui/shadcn/components/ui/card";
import { ARTICLES, learnUrl } from "@/lib/learn";

/**
 * Small pieces shared by the three insight cards (themes-card.tsx,
 * effectiveness-card.tsx, patterns-card.tsx): a "still catching up" badge
 * for stale cached payloads, the "How this works" footer linking out to
 * /learn, and the two empty-state variants ("not enough data yet" vs.
 * "couldn't compute this right now"). No hooks/state here, so this file
 * has no "use client" of its own — it's fine either inside the client
 * card components that use it or, in principle, a server component.
 */

export function StaleBadge({ stale }: { stale: boolean }) {
	if (!stale) return null;
	return (
		<Badge variant="outline" className="shrink-0 text-muted-foreground">
			Still catching up
		</Badge>
	);
}

/** "How this works" links for a card, resolved from /learn slugs (see
 * packages/ai/src/insights/kinds.ts INSIGHT_LEARN_SLUGS) to article titles
 * via apps/web/lib/learn.ts's ARTICLES so the link text stays meaningful
 * even when a kind has more than one linked article. */
export function LearnLinksFooter({ slugs }: { slugs: string[] }) {
	return (
		<CardFooter className="flex flex-wrap items-center gap-x-4 gap-y-1">
			<span className="text-xs text-muted-foreground">How this works:</span>
			{slugs.map((slug) => {
				const article = ARTICLES.find((a) => a.slug === slug);
				return (
					<Link
						key={slug}
						href={learnUrl(slug)}
						className="text-xs text-muted-foreground underline hover:text-foreground"
					>
						{article?.title ?? slug}
					</Link>
				);
			})}
		</CardFooter>
	);
}

export function InsightEmptyState({ title, hint }: { title: string; hint: string }) {
	return (
		<div className="flex flex-col items-start gap-2 border-2 border-dashed border-border p-4">
			<p className="text-sm font-medium">{title}</p>
			<p className="text-sm text-muted-foreground text-balance">{hint}</p>
		</div>
	);
}

/** Shown when getInsight returned null: the user is paid but there's no
 * cached payload yet and they currently can't trigger a recompute (most
 * likely out of included AI usage for this period, with overage off). */
export function InsightUnavailable() {
	return (
		<InsightEmptyState
			title="Not available right now"
			hint="This can happen right after upgrading, or if this billing period's included AI usage has run out. Check Billing, or check back shortly."
		/>
	);
}
