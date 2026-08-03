"use client";

import type { ReactNode } from "react";
import { Compass, SmilePlus, Sparkles, Target, type LucideIcon } from "lucide-react";

/** The fixed quick-start row (#118's card-based redesign), shared by the
 * signed-in main thread's fresh-visit home screen and the logged-out
 * homepage composer — the same four actions either way, since the point is
 * to advertise what the app does before there's anything to react to yet.
 * For a signed-in visitor each one sends its message exactly like a
 * present_choices button tap, so the model reaches for the matching tool on
 * the very first turn; for a logged-out one, `onAction` gates into sign-in
 * instead (see HomepageComposer). */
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

export function QuickActionCards({
	disabled,
	onAction,
	leading,
}: {
	disabled?: boolean;
	onAction: (message: string) => void;
	/** An extra card slotted in ahead of the fixed set — the signed-in home
	 * screen's resume-session offer, which isn't one of `QUICK_ACTIONS` since
	 * it doesn't send a chat message at all. */
	leading?: ReactNode;
}) {
	return (
		<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
			{leading}
			{QUICK_ACTIONS.map(({ label, description, message, icon: Icon }) => (
				<button
					key={label}
					type="button"
					disabled={disabled}
					onClick={() => onAction(message)}
					className="flex flex-row items-center gap-2 border-2 border-border bg-secondary p-3 text-left transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50 sm:flex-col sm:items-start sm:gap-2 sm:p-4"
				>
					<Icon className="size-4 shrink-0 sm:size-5" />
					<span className="text-sm font-medium">{label}</span>
					<span className="hidden text-xs text-muted-foreground sm:block">{description}</span>
				</button>
			))}
		</div>
	);
}
