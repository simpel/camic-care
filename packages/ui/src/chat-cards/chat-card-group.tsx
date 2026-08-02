"use client";

import { useState } from "react";
import type { UIMessage } from "ai";
import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { CHAT_CARDS } from "./card-registry";

/**
 * Per-tool tab label and "view full" CTA for the tabbed dashboard (#122).
 * Deliberately separate from each card's own `ChatCard.Header` title (which
 * carries dynamic counts/meta) — a tab label has to stay short and static
 * regardless of the result, and the CTA needs a plain string label rather
 * than the `ReactNode` children `ChatCard.Footer` otherwise takes.
 */
const CARD_META: Record<string, { tabLabel: string; ctaLabel: string; href: string }> = {
	"tool-checkins_trend": { tabLabel: "Mood", ctaLabel: "View full history", href: "/you/check-ins" },
	"tool-checkins_list": { tabLabel: "Check-ins", ctaLabel: "All check-ins", href: "/you/check-ins" },
	"tool-reports_list": { tabLabel: "Reports", ctaLabel: "All reports", href: "/you/insights" },
	"tool-insights_get": { tabLabel: "Insights", ctaLabel: "All insights", href: "/you/insights" },
	"tool-goals_list": { tabLabel: "Goals", ctaLabel: "All goals", href: "/you/goals" },
};

/**
 * Renders one turn's worth of data-tool calls (#122's dispatch-by-call-count
 * rule): a single call is drawn as-is via its own card's standalone panel
 * mode; more than one folds into a single tabbed mini-dashboard instead of
 * stacking N separate panels — matching prototype variant C
 * (`prototype/inline-card-variants`), with `variant-c.tsx`'s tab shell/CTA
 * lifted here and each tool's own tab body reusing its card component in
 * `mode="content"` rather than re-deriving the content per tool.
 */
export function ChatCardGroup({ parts }: { parts: UIMessage["parts"][number][] }) {
	const [active, setActive] = useState(0);

	if (parts.length === 0) return null;
	if (parts.length === 1) {
		const part = parts[0]!;
		const Card = CHAT_CARDS[part.type];
		return Card ? <Card part={part} /> : null;
	}

	const activePart = parts[active] ?? parts[0]!;
	const ActiveCard = CHAT_CARDS[activePart.type];
	const meta = CARD_META[activePart.type];

	return (
		<div className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col border-2 border-border bg-surface-raised duration-300">
			<div className="flex flex-wrap gap-1 border-b-2 border-border p-2">
				{parts.map((part, i) => {
					const tabMeta = CARD_META[part.type];
					return (
						<button
							key={`${part.type}-${i}`}
							type="button"
							onClick={() => setActive(i)}
							className={
								i === active
									? "border-2 border-foreground bg-foreground px-2.5 py-1 text-xs font-medium text-background"
									: "border-2 border-transparent px-2.5 py-1 text-xs font-medium text-muted-foreground hover:border-border"
							}
						>
							{tabMeta?.tabLabel ?? "Data"}
						</button>
					);
				})}
			</div>

			<div className="flex flex-col gap-1.5 p-4">
				{ActiveCard ? <ActiveCard part={activePart} mode="content" /> : null}
			</div>

			{meta ? (
				<div className="flex justify-end border-t-2 border-border p-2">
					<Button variant="outline" size="sm" render={<Link href={meta.href} />} nativeButton={false}>
						{meta.ctaLabel}
					</Button>
				</div>
			) : null}
		</div>
	);
}
