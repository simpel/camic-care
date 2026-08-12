"use client";

import { StatTile } from "@repo/ui/components/stat-tile";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { CheckCircle2, CircleDashed, TrendingUp } from "lucide-react";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
	type ChatCardProps,
} from "./chat-card";

type GoalRow = {
	id: string;
	label: string;
	status: "mentioned" | "progressing" | "achieved";
	lastMentioned: string;
	url?: string;
};

type GoalsListOutput = { goals?: GoalRow[] };

const STATUS_CONFIG: Record<
	GoalRow["status"],
	{ label: string; variantClass: string; icon: React.ReactNode }
> = {
	achieved: {
		label: "Achieved",
		variantClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
		icon: <CheckCircle2 className="size-3 shrink-0" />,
	},
	progressing: {
		label: "In progress",
		variantClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
		icon: <TrendingUp className="size-3 shrink-0" />,
	},
	mentioned: {
		label: "Mentioned",
		variantClass: "bg-muted text-muted-foreground border-border/50",
		icon: <CircleDashed className="size-3 shrink-0" />,
	},
};

/** Renders `goals_list` — features StatTiles per goal status (Achieved, In progress, Mentioned).
 */
export function GoalsCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<GoalsListOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your goals…" />;

	const goals = output?.goals ?? [];
	const achievedCount = goals.filter((g) => g.status === "achieved").length;
	const progressingCount = goals.filter((g) => g.status === "progressing").length;
	const mentionedCount = goals.filter((g) => g.status === "mentioned").length;

	const content = goals.length === 0 ? (
		<ChatCard.Empty>No goals saved yet.</ChatCard.Empty>
	) : (
		<ChatCard.Body>
			{/* StatTiles per goal status (Achieved last) */}
			<div className="grid grid-cols-3 gap-4 pb-2">
				<StatTile label="Mentioned" value={mentionedCount} />
				<StatTile label="In progress" value={progressingCount} />
				<StatTile label="Achieved" value={achievedCount} />
			</div>

			{/* List Items using spacing instead of divider lines */}
			<div className="flex flex-col gap-2 pt-1">
				{goals.map((goal) => {
					const config = STATUS_CONFIG[goal.status] ?? STATUS_CONFIG.mentioned;
					return (
						<div
							key={goal.id}
							className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5"
						>
							<span className="font-medium text-foreground text-xs sm:text-sm">{goal.label}</span>
							<div className="flex items-center gap-2 shrink-0">
								<span className="text-[11px] text-muted-foreground">
									{shortDate(goal.lastMentioned)}
								</span>
								<Badge
									variant="outline"
									className={`gap-1 text-[11px] font-normal py-0.5 px-2 ${config.variantClass}`}
								>
									{config.icon}
									{config.label}
								</Badge>
							</div>
						</div>
					);
				})}
			</div>
		</ChatCard.Body>
	);

	if (mode === "content") return content;
	return <ChatCard>{content}</ChatCard>;
}
