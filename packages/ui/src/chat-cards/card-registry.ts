import type { ComponentType } from "react";
import type { ChatCardProps } from "./chat-card";
import { BillingStatusCard } from "./billing-status-card";
import { CheckinsListCard } from "./checkins-list-card";
import { CheckinsTrendCard } from "./checkins-trend-card";
import { GoalsCard } from "./goals-card";
import { InsightsCard } from "./insights-card";
import { ReportsListCard } from "./reports-list-card";
import { SessionCompleteCard } from "./session-complete-card";
import { SessionsListCard } from "./sessions-list-card";
import { TechniqueCard } from "./technique-card";

/**
 * Tool-part type → the card that renders it (#116).
 *
 * The whole contract lives here: a read-only data tool draws itself from its
 * own output, keyed by name, with **no paired UI-only render tool** and no
 * more than one component per name. Adding a card means adding the tool in
 * `packages/ai/src/chat/tools.ts` and one entry here — nothing else in
 * `chat-client.tsx` changes. A tool absent from this map keeps the default
 * behaviour (folded into the muted "used a tool" status line).
 *
 * Split out from `./index.ts` (re-exported there) so `./chat-card-group.tsx`
 * (#122's tabbed-dashboard shell) can import this map without a cycle
 * through the barrel file.
 */
export const CHAT_CARDS: Record<string, ComponentType<ChatCardProps>> = {
	"tool-goals_list": GoalsCard,
	"tool-checkins_trend": CheckinsTrendCard,
	"tool-checkins_list": CheckinsListCard,
	"tool-reports_list": ReportsListCard,
	"tool-insights_get": InsightsCard,
	"tool-techniques_search": TechniqueCard,
	"tool-techniques_get": TechniqueCard,
	"tool-billing_status": BillingStatusCard,
	"tool-sessions_list": SessionsListCard,
	// Not read-only, unlike the five above: session_complete writes the
	// session's end state (#117). It's dispatched here anyway because the
	// contract is the same one — one tool, one card, rendered straight off
	// the tool's own output.
	"tool-session_complete": SessionCompleteCard,
	// `"tool-upgrade_required"` is deliberately absent here: it's a synthetic,
	// display-only part chat-client.tsx appends locally the moment a turn
	// 402s with `usage_limit`, but its card lives app-side
	// (apps/web/src/features/chat/upgrade-required-card.tsx) instead of here
	// — its CTA is a dialog that calls app-only `/api/billing/*` routes, which
	// this package has no business knowing about. `message-row.tsx` merges it
	// into its own copy of this map rather than importing it from here.
};

/** The subset of `CHAT_CARDS` that #122's call-count dispatch groups: the
 * read-only data tools a "give me the full picture" turn can call several of
 * at once. `session_complete` is deliberately excluded — it ends a session
 * on its own turn, never alongside a data pull, so it keeps rendering as its
 * own standalone card regardless of this rule. */
export const DATA_CARD_TOOL_TYPES = new Set<string>([
	"tool-goals_list",
	"tool-checkins_trend",
	"tool-checkins_list",
	"tool-reports_list",
	"tool-insights_get",
	"tool-techniques_search",
	"tool-techniques_get",
	"tool-billing_status",
	"tool-sessions_list",
]);
