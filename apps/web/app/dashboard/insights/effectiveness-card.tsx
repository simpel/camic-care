"use client";

import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { GetInsightResult } from "@repo/ai/insights";
import { INSIGHT_LEARN_SLUGS } from "@repo/ai/insights/kinds";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";
import { InsightEmptyState, InsightUnavailable, LearnLinksFooter, StaleBadge } from "./insight-ui";

type EffectivenessCardProps = {
	result: GetInsightResult<"effectiveness"> | null;
};

/** Deltas smaller than this (in mood-rating points) are shown as "steady"
 * rather than a directional up/down badge — noise on a 1-5 scale. */
const STEADY_EPSILON = 0.15;

function DeltaBadge({ delta }: { delta: number | null }) {
	if (delta === null) {
		return <Badge variant="outline">Not enough data</Badge>;
	}
	if (delta > STEADY_EPSILON) {
		return (
			<Badge variant="secondary" className="gap-1 bg-success/15 text-success">
				<TrendingUp className="size-3" aria-hidden />+{delta.toFixed(1)}
			</Badge>
		);
	}
	if (delta < -STEADY_EPSILON) {
		return (
			<Badge variant="secondary" className="gap-1 bg-destructive/15 text-destructive">
				<TrendingDown className="size-3" aria-hidden />
				{delta.toFixed(1)}
			</Badge>
		);
	}
	return (
		<Badge variant="outline" className="gap-1">
			<Minus className="size-3" aria-hidden />
			Steady
		</Badge>
	);
}

export function EffectivenessCard({ result }: EffectivenessCardProps) {
	const payload = result?.payload;
	const hasTechniques = !!payload && payload.techniques.length > 0;

	return (
		<Card>
			<CardHeader>
				<div className="flex items-start justify-between gap-2">
					<CardDescription>Insight</CardDescription>
					<StaleBadge stale={result?.stale ?? false} />
				</div>
				<CardTitle className="text-xl">Technique effectiveness</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-6">
				{!result ? (
					<InsightUnavailable />
				) : !hasTechniques ? (
					<InsightEmptyState
						title="Not enough technique usage yet"
						hint="Once a technique's been used 3+ times — through Claude or the in-app chat — with mood check-ins around those conversations, its effect on your mood shows up here."
					/>
				) : (
					<>
						<ul className="flex flex-col gap-3">
							{payload.techniques.map((technique) => (
								<li key={technique.slug} className="flex items-center justify-between gap-4">
									<div className="flex flex-col gap-0.5">
										<span className="font-medium">{technique.name}</span>
										<span className="text-xs text-muted-foreground">
											{technique.school} &middot; used {technique.usageCount}x
											{technique.lowConfidence ? " · small sample" : ""}
										</span>
									</div>
									<DeltaBadge delta={technique.delta} />
								</li>
							))}
						</ul>
						{payload.recommendations.length > 0 && (
							<div className="flex flex-col gap-2 border-t border-border pt-4">
								<span className="text-xs font-medium text-muted-foreground">What this suggests</span>
								<ul className="flex flex-col gap-2">
									{payload.recommendations.map((line) => (
										<li key={line} className="text-sm text-balance">
											{line}
										</li>
									))}
								</ul>
							</div>
						)}
					</>
				)}
			</CardContent>
			<LearnLinksFooter slugs={INSIGHT_LEARN_SLUGS.effectiveness} />
		</Card>
	);
}
