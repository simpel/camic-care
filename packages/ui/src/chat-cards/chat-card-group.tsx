"use client";

import { useState } from "react";
import type { UIMessage } from "ai";
import {
	Activity,
	BookOpen,
	Calendar,
	CreditCard,
	FileText,
	Sparkles,
	Target,
	TrendingUp,
} from "lucide-react";
import { Card as UiCard } from "../shadcn/components/ui/card";
import { CHAT_CARDS, cardIdForPart } from "./card-registry";
import type { ChatCardProps } from "./chat-card";

/**
 * Per-card tab label and icon for the tabbed dashboard (#122). Keyed on card
 * id, like `CHAT_CARDS` itself. Deliberately separate from each card's own
 * `ChatCard.Header` title (which carries dynamic counts/meta) — a tab label
 * has to stay short and static regardless of the result.
 */
const CARD_META: Record<string, { tabLabel: string; icon: React.ReactNode }> = {
	"checkins-trend": { tabLabel: "Mood", icon: <TrendingUp className="size-3.5" /> },
	"checkins-list": { tabLabel: "Check-ins", icon: <Calendar className="size-3.5" /> },
	reports: { tabLabel: "Reports", icon: <FileText className="size-3.5" /> },
	insights: { tabLabel: "Insights", icon: <Sparkles className="size-3.5" /> },
	goals: { tabLabel: "Goals", icon: <Target className="size-3.5" /> },
	technique: { tabLabel: "Techniques", icon: <BookOpen className="size-3.5" /> },
	billing: { tabLabel: "Billing", icon: <CreditCard className="size-3.5" /> },
	sessions: { tabLabel: "Sessions", icon: <Activity className="size-3.5" /> },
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
export function ChatCardGroup({
	parts,
	onAction,
	onDirectMessage,
	onStartSession,
	sessionStartPending,
	onDismissOffer,
	onDeleteGoal,
}: {
	parts: UIMessage["parts"][number][];
	onAction?: (action: string) => void;
	onDirectMessage?: (text: string) => void;
	onStartSession?: ChatCardProps["onStartSession"];
	sessionStartPending?: boolean;
	onDismissOffer?: ChatCardProps["onDismissOffer"];
	onDeleteGoal?: ChatCardProps["onDeleteGoal"];
}) {
	const [active, setActive] = useState(0);

	if (parts.length === 0) return null;
	if (parts.length === 1) {
		const part = parts[0]!;
		const id = cardIdForPart(part);
		const Card = id ? CHAT_CARDS[id] : undefined;
		return Card ? (
			<Card
				part={part}
				onAction={onAction}
				onDirectMessage={onDirectMessage}
				onStartSession={onStartSession}
				sessionStartPending={sessionStartPending}
				onDismissOffer={onDismissOffer}
				onDeleteGoal={onDeleteGoal}
			/>
		) : null;
	}

	const activePart = parts[active] ?? parts[0]!;
	const activeId = cardIdForPart(activePart);
	const ActiveCard = activeId ? CHAT_CARDS[activeId] : undefined;

	return (
		<UiCard
			data-component="ChatCardGroup"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 gap-3.5 p-4 transition-all duration-300"
		>
			<div className="flex flex-wrap gap-1.5 border-b border-border/50 pb-2.5">
				{parts.map((part, i) => {
					const tabMeta = CARD_META[cardIdForPart(part) ?? ""];
					const isActive = i === active;

					return (
						<button
							key={`${part.type}-${i}`}
							type="button"
							onClick={() => setActive(i)}
							className={
								isActive
									? "inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-muted/60 px-3 py-1.5 text-xs font-semibold text-foreground transition-all"
									: "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground"
							}
						>
							{tabMeta?.icon ?? <Activity className="size-3.5" />}
							<span>{tabMeta?.tabLabel ?? "Data"}</span>
						</button>
					);
				})}
			</div>

			<div className="flex flex-col gap-2 pt-1">
				{ActiveCard ? (
					<ActiveCard
						part={activePart}
						mode="content"
						onAction={onAction}
						onDirectMessage={onDirectMessage}
						onStartSession={onStartSession}
						sessionStartPending={sessionStartPending}
						onDismissOffer={onDismissOffer}
						onDeleteGoal={onDeleteGoal}
					/>
				) : null}
			</div>
		</UiCard>
	);
}
