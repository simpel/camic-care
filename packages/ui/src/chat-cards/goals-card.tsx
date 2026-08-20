"use client";

import { useState } from "react";
import { toast } from "sonner";
import { StatTile } from "@repo/ui/components/stat-tile";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@repo/ui/shadcn/components/ui/alert-dialog";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/shadcn/components/ui/toggle-group";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@repo/ui/shadcn/components/ui/tooltip";
import { CheckCircle2, CircleDashed, Plus, TrendingUp, Trash2 } from "lucide-react";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";

type GoalStatus = "mentioned" | "progressing" | "achieved";

type GoalRow = {
	id: string;
	label: string;
	status: GoalStatus;
	lastMentioned: string;
	url?: string;
};

type GoalsListOutput = { goals?: GoalRow[] };

const STATUS_CONFIG: Record<
	GoalStatus,
	{ label: string; iconClass: string; icon: React.ReactNode }
> = {
	mentioned: {
		label: "Mentioned",
		iconClass: "text-muted-foreground",
		icon: <CircleDashed className="size-3.5" />,
	},
	progressing: {
		label: "In progress",
		iconClass: "text-amber-600 dark:text-amber-400",
		icon: <TrendingUp className="size-3.5" />,
	},
	achieved: {
		label: "Achieved",
		iconClass: "text-emerald-600 dark:text-emerald-400",
		icon: <CheckCircle2 className="size-3.5" />,
	},
};

const STATUS_ORDER: GoalStatus[] = ["mentioned", "progressing", "achieved"];

/** Renders `goals_list` — features StatTiles per goal status (Achieved, In progress, Mentioned),
 * plus "Add goal" and a per-row delete action. Delete goes through `onAction` (a synthetic chat
 * message, same as `TechniqueCard`'s "Start session") so the model can resolve the request
 * against `goals_manage({action: "delete"})` itself. "Add goal" goes through `onDirectMessage` instead — it needs
 * open-ended input the model can't resolve from a canned phrase, so rather than faking a user
 * turn ("I'd like to set a new goal.") and waiting on the model to ask the obvious follow-up, it
 * drops the assistant's question straight into the thread. The status ToggleGroup is different
 * again: it's a plain save-on-blur-style write (`PATCH /api/goals/[id]/status`, toasted,
 * optimistic), not a chat action — there's nothing for the model to interpret in a status click.
 */
export function GoalsCard({ part, mode = "panel", onAction, onDirectMessage }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<GoalsListOutput>(part);
	const [statusOverrides, setStatusOverrides] = useState<Record<string, GoalStatus>>({});
	const tool = toolNameFromPart(part);
	const component = "GoalsCard";

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your goals…" tool={tool} component={component} />;

	const goals = (output?.goals ?? []).map((g) => ({
		...g,
		status: statusOverrides[g.id] ?? g.status,
	}));
	const achievedCount = goals.filter((g) => g.status === "achieved").length;
	const progressingCount = goals.filter((g) => g.status === "progressing").length;
	const mentionedCount = goals.filter((g) => g.status === "mentioned").length;

	async function handleStatusChange(goal: GoalRow, status: GoalStatus) {
		const previous = goal.status;
		setStatusOverrides((current) => ({ ...current, [goal.id]: status }));
		toast.loading("Saving…", { id: `goal-status-${goal.id}` });
		try {
			const res = await fetch(`/api/goals/${goal.id}/status`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ status }),
			});
			if (!res.ok) throw new Error("request failed");
			toast.success("Saved", { id: `goal-status-${goal.id}` });
		} catch {
			setStatusOverrides((current) => ({ ...current, [goal.id]: previous }));
			toast.error("Failed to save", { id: `goal-status-${goal.id}` });
		}
	}

	const addButton = (
		<Button
			variant="default"
			size="sm"
			className="text-xs"
			onClick={() => onDirectMessage?.("What goal would you like to set?")}
		>
			<Plus className="size-3.5" />
			Add goal
		</Button>
	);

	const content = goals.length === 0 ? (
		<ChatCard.Body tool={tool} component={component}>
			<div className="flex items-center justify-between gap-3">
				<ChatCard.Empty>No goals saved yet.</ChatCard.Empty>
				{addButton}
			</div>
		</ChatCard.Body>
	) : (
		<ChatCard.Body tool={tool} component={component}>
			{/* StatTiles per goal status (Achieved last), Add goal to the right */}
			<div className="flex items-center justify-between gap-4 pb-2">
				<div className="grid grid-cols-3 gap-4 flex-1">
					<StatTile label="Mentioned" value={mentionedCount} />
					<StatTile label="In progress" value={progressingCount} />
					<StatTile label="Achieved" value={achievedCount} />
				</div>
				{addButton}
			</div>

			{/* List Items using spacing instead of divider lines */}
			<TooltipProvider>
				<div className="flex flex-col gap-2 pt-1">
					{goals.map((goal) => (
						<div
							key={goal.id}
							className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5"
						>
							<span className="font-medium text-foreground text-xs sm:text-sm">{goal.label}</span>
							<div className="flex items-center gap-2 shrink-0">
								<ToggleGroup
									variant="outline"
									size="sm"
									spacing={0}
									value={[goal.status]}
									onValueChange={(next) => {
										const status = next[0] as GoalStatus | undefined;
										if (status && status !== goal.status) {
											handleStatusChange(goal, status);
										}
									}}
									aria-label={`Status for ${goal.label}`}
								>
									{STATUS_ORDER.map((status) => {
										const config = STATUS_CONFIG[status];
										return (
											<Tooltip key={status}>
												<TooltipTrigger
													render={
														<ToggleGroupItem
															value={status}
															aria-label={config.label}
															className={goal.status === status ? config.iconClass : undefined}
														/>
													}
												>
													{config.icon}
												</TooltipTrigger>
												<TooltipContent>{config.label}</TooltipContent>
											</Tooltip>
										);
									})}
								</ToggleGroup>
								<AlertDialog>
									<Tooltip>
										<TooltipTrigger
											render={
												<AlertDialogTrigger
													render={
														<Button
															variant="ghost"
															size="icon"
															className="size-7 text-muted-foreground hover:text-destructive"
															aria-label={`Delete goal: ${goal.label}`}
														/>
													}
												/>
											}
										>
											<Trash2 className="size-3.5" />
										</TooltipTrigger>
										<TooltipContent>Delete</TooltipContent>
									</Tooltip>
									<AlertDialogContent>
										<AlertDialogHeader>
											<AlertDialogTitle>Delete this goal?</AlertDialogTitle>
											<AlertDialogDescription>
												This removes &ldquo;{goal.label}&rdquo; from your saved goals. This can&rsquo;t be
												undone.
											</AlertDialogDescription>
										</AlertDialogHeader>
										<AlertDialogFooter>
											<AlertDialogCancel>Cancel</AlertDialogCancel>
											<AlertDialogAction
												variant="destructive"
												onClick={() => onAction?.(`Delete the "${goal.label}" goal.`)}
											>
												Delete
											</AlertDialogAction>
										</AlertDialogFooter>
									</AlertDialogContent>
								</AlertDialog>
							</div>
						</div>
					))}
				</div>
			</TooltipProvider>
		</ChatCard.Body>
	);

	if (mode === "content") return content;
	return <ChatCard tool={tool} component={component}>{content}</ChatCard>;
}
