import { forwardRef, type ReactNode } from "react";
import { Compass, SmilePlus, Sparkles, Target, type LucideIcon } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** A quick action that skips the model entirely: `POST /api/chat/actions`
 * answers it from the database, records it in the main thread, and
 * ChatClient renders the result as this tool's own card — instead of
 * sending `message` through the model and waiting for it to reach for the
 * matching tool itself.
 *
 * The tool type is the whole action now; the per-action `endpoint` it used
 * to carry is gone, since one route resolves all of them (and a card is no
 * longer allowed to name the URL its own data comes from). */
export type DirectQuickAction =
	| { toolType: "tool-request_mood_rating" }
	| { toolType: "tool-goals_list" }
	| { toolType: "tool-insights_get" }
	| { toolType: "tool-sessions_history" };

/** The quick-start feature cards row, shown on the signed-in home screen.
 * For a signed-in visitor each one sends its message so the model reaches for the
 * matching tool on the very first turn. */
export const QUICK_ACTIONS: {
	label: string;
	description: string;
	message: string;
	icon: LucideIcon;
	direct?: DirectQuickAction;
}[] = [
	{
		label: "Check in",
		description: "Log how you're feeling right now",
		message: "Log how I'm feeling",
		icon: SmilePlus,
		direct: { toolType: "tool-request_mood_rating" },
	},
	{
		label: "Gain insights",
		description: "See patterns and themes from your check-ins and sessions",
		message: "Show me my insights",
		icon: Sparkles,
		direct: { toolType: "tool-insights_get" },
	},

	{
		label: "Goals",
		description: "Review the goals you're working on",
		message: "Show my goals",
		icon: Target,
		direct: { toolType: "tool-goals_list" },
	},
];

export interface QuickActionCardsProps {
	disabled?: boolean;
	/** Fires with the full action — the caller decides how to handle
	 * `direct` (a live thread renders its card straight away; the homepage,
	 * with no thread yet, stashes it for `/you` to pick up instead) versus
	 * falling back to `message`. */
	onAction: (action: (typeof QUICK_ACTIONS)[number]) => void;
	/** An extra card slotted in ahead of the fixed set — the signed-in home
	 * screen's resume-session offer. */
	leading?: ReactNode;
	className?: string;
}

export const QuickActionCards = forwardRef<HTMLDivElement, QuickActionCardsProps>(
	function QuickActionCards({ disabled, onAction, leading, className }, ref) {
		return (
			<div
				ref={ref}
				className={cn(
					"grid grid-cols-1 gap-2.5 sm:grid-cols-1 sm:gap-3 lg:grid-cols-3 my-2",
					className
				)}
			>
				{leading}
				{QUICK_ACTIONS.map((action) => (
					<button
						key={action.label}
						type="button"
						disabled={disabled}
						onClick={() => onAction(action)}
						className="group flex flex-col items-start gap-2 rounded-xl border border-border/50 bg-secondary/60 p-4 text-left transition-all duration-200 hover:border-border hover:bg-accent/80 cursor-pointer disabled:pointer-events-none disabled:opacity-50"
					>
						<div className="flex items-center gap-2">
							<action.icon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground sm:size-5" />
							<span className="text-sm font-semibold tracking-tight text-foreground">{action.label}</span>
						</div>
						<p className="text-xs text-muted-foreground leading-relaxed">{action.description}</p>
					</button>
				))}
			</div>
		);
	}
);

QuickActionCards.displayName = "QuickActionCards";
