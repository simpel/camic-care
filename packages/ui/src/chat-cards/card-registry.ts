import type { ComponentType } from "react";
import type { UIMessage } from "ai";
import type { ChatCardProps } from "./chat-card";
import { BillingStatusCard } from "./billing-status-card";
import { CheckinsListCard } from "./checkins-list-card";
import { GoalsCard } from "./goals-card";
import { InsightsCard } from "./insights-card";
import { ReportsListCard } from "./reports-list-card";
import { SessionCompleteCard } from "./session-complete-card";
import { SessionsListCard } from "./sessions-list-card";
import { SkillCompletedCard } from "./skill-completed-card";
import { TechniqueCard } from "./technique-card";

/**
 * Card id → the component that draws it (#116).
 *
 * **The contract.** A card is chosen by *what the data is*, not by which tool
 * produced it. A read-only data tool draws itself from its own output, and
 * `cardIdForPart` below is the one place that decides which card a given tool
 * part maps to. One card id owns one component; a tool may map to more than
 * one card id, and more than one tool may map to the same card id (a
 * technique lookup renders identically whichever way it was found).
 *
 * This used to be keyed on the tool part's `type` directly, one component per
 * tool name. That made the tool surface un-mergeable: two tools that differ
 * only in the shape they return — a mood *trend* against a mood *list* — could
 * not become one tool with a view parameter, because the second view had
 * nowhere to dispatch from. Naming the card separately from the tool removes
 * that coupling in the direction that was blocking; it costs nothing when a
 * tool has exactly one view.
 *
 * Adding a card means adding the tool in `packages/ai/src/chat/tools.ts`, one
 * entry here, and — only if the tool has several views — a line in
 * `cardIdForPart`. A part that resolves to no card id keeps the default
 * behaviour (folded into the muted "used a tool" status line).
 *
 * Split out from `./index.ts` (re-exported there) so `./chat-card-group.tsx`
 * (#122's tabbed-dashboard shell) can import this map without a cycle
 * through the barrel file.
 */
export const CHAT_CARDS: Record<string, ComponentType<ChatCardProps>> = {
	goals: GoalsCard,
	// Both views of `checkins_review` draw through the same component — it reads
	// whichever shape the output carries. They stay separate ids because the
	// grouped view labels them differently ("Mood" against "Check-ins"), which
	// is the one place the distinction is visible.
	"checkins-trend": CheckinsListCard,
	"checkins-list": CheckinsListCard,
	reports: ReportsListCard,
	insights: InsightsCard,
	technique: TechniqueCard,
	billing: BillingStatusCard,
	sessions: SessionsListCard,
	// Not read-only, unlike the rest: session_complete writes the session's
	// end state (#117). It's dispatched here anyway because the contract is the
	// same one — one card, rendered straight off the tool's own output.
	"session-complete": SessionCompleteCard,
	"skill-completed": SkillCompletedCard,
	// `"upgrade-required"` is deliberately absent: it's a synthetic,
	// display-only part chat-client.tsx appends locally the moment a turn 402s
	// with `usage_limit`, but its card lives app-side
	// (apps/web/src/features/chat/upgrade-required-card.tsx) instead of here —
	// its CTA is a dialog that calls app-only `/api/billing/*` routes, which
	// this package has no business knowing about. `message-row.tsx` merges it
	// into its own copy of this map rather than importing it from here.
};

/** The subset of `CHAT_CARDS` that #122's call-count dispatch groups: the
 * read-only data cards a "give me the full picture" turn can produce several
 * of at once. `session-complete` is deliberately excluded — it ends a session
 * on its own turn, never alongside a data pull, so it keeps rendering as its
 * own standalone card regardless of this rule. */
export const DATA_CARD_IDS = new Set<string>([
	"goals",
	"checkins-trend",
	"checkins-list",
	"reports",
	"insights",
	"technique",
	"billing",
	"sessions",
]);

/** Tools whose single card needs no discrimination. */
const CARD_BY_TOOL: Record<string, string> = {
	// Not a tool. The server writes this one straight into the stream (see
	// apps/web/app/api/chat/route.ts), because whether a chosen offer reaches
	// the person had to stop being a model behaviour. It draws the same card as
	// a search: a card is chosen by what the data is, not by what produced it,
	// which is exactly the contract this map already documents.
	"data-offer": "technique",
	"tool-goals_list": "goals",
	"tool-reports_list": "reports",
	"tool-insights_get": "insights",
	"tool-techniques_search": "technique",
	"tool-techniques_get": "technique",
	"tool-billing_status": "billing",
	"tool-session_complete": "session-complete",
	"tool-skill_complete": "skill-completed",
};

/**
 * Which card, if any, draws this tool part.
 *
 * Multi-view tools discriminate on their **input**, never their output, and
 * that is load-bearing: a card is mounted as soon as the tool call appears so
 * it can show its own skeleton, which is well before any output exists. The
 * input is streaming by then, so a view that hasn't arrived yet falls back to
 * the tool's default view rather than rendering nothing and popping the card
 * in late.
 */
export function cardIdForPart(part: UIMessage["parts"][number]): string | null {
	const byName = CARD_BY_TOOL[part.type];
	if (byName) return byName;

	// `checkins_review` returns either a trend or a flat list. Both draw through
	// the same component; the id is what distinguishes them in the grouped
	// view's tab strip.
	if (part.type === "tool-checkins_review") {
		const view = (part as { input?: { view?: unknown } }).input?.view;
		return view === "list" ? "checkins-list" : "checkins-trend";
	}

	// `sessions_history` lists sessions, or fetches one by id. Only the list has
	// a card; a single session's detail is prose the model speaks to.
	//
	// Unlike `checkins_review`, guessing wrong here doesn't pick the wrong card,
	// it picks *a* card where there should be none — which would draw a skeleton
	// and then tear it down once the `id` arrived. So this one waits for the
	// input rather than defaulting: a card that appears a beat late is better
	// than one that appears and vanishes.
	if (part.type === "tool-sessions_history") {
		if (part.state === "input-streaming") return null;
		const id = (part as { input?: { id?: unknown } }).input?.id;
		return typeof id === "string" && id.length > 0 ? null : "sessions";
	}

	return null;
}
