import { forwardRef, type ReactNode } from "react";
import { Compass, SmilePlus, Sparkles, Target, type LucideIcon } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** The quick-start feature cards row, shown on the signed-in home screen.
 * For a signed-in visitor each one sends its message so the model reaches for the
 * matching tool on the very first turn. */
export const QUICK_ACTIONS: { label: string; description: string; message: string; icon: LucideIcon }[] = [
	{
		label: "Check in",
		description: "Log how you're feeling right now",
		message: "Log how I'm feeling",
		icon: SmilePlus,
	},
	{
		label: "Gain insights",
		description: "See patterns and themes from your check-ins and sessions",
		message: "Show me my insights",
		icon: Sparkles,
	},
	{
		label: "Suggest a technique",
		description: "Get a technique recommendation for how you're doing",
		message: "Suggest a technique",
		icon: Compass,
	},
	{
		label: "Goals",
		description: "Review the goals you're working on",
		message: "Show my goals",
		icon: Target,
	},
];

export interface QuickActionCardsProps {
	disabled?: boolean;
	onAction: (message: string) => void;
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
					"grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4 my-2",
					className
				)}
			>
				{leading}
				{QUICK_ACTIONS.map(({ label, description, message, icon: Icon }) => (
					<button
						key={label}
						type="button"
						disabled={disabled}
						onClick={() => onAction(message)}
						className="group flex flex-col items-start gap-2 rounded-xl border border-border/50 bg-secondary/60 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-accent/80 cursor-pointer disabled:pointer-events-none disabled:opacity-50"
					>
						<div className="flex items-center gap-2">
							<Icon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground sm:size-5" />
							<span className="text-sm font-semibold tracking-tight text-foreground">{label}</span>
						</div>
						<p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
					</button>
				))}
			</div>
		);
	}
);

QuickActionCards.displayName = "QuickActionCards";
