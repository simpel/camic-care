"use client";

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

const STATUS_LABEL: Record<GoalRow["status"], string> = {
	mentioned: "Mentioned",
	progressing: "In progress",
	achieved: "Achieved",
};

/** Renders `goals_list` (packages/ai/src/chat/tools.ts). Goals reuse the
 * existing tool as-is — no new one was added for the card (#116). `mode`
 * picks the shell (#122): see `ChatCardProps`. */
export function GoalsCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<GoalsListOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your goals…" />;

	const goals = output?.goals ?? [];

	const content = (
		<>
			<ChatCard.Header title="Your goals" meta={goals.length > 0 ? `${goals.length}` : undefined} />
			{goals.length === 0 ? (
				<ChatCard.Empty>No goals saved yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					{goals.map((goal) => (
						<div key={goal.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
							<span>{goal.label}</span>
							<span className="text-xs text-muted-foreground">
								{STATUS_LABEL[goal.status] ?? goal.status} · {shortDate(goal.lastMentioned)}
							</span>
						</div>
					))}
				</ChatCard.Body>
			)}
		</>
	);

	if (mode === "content") return content;
	return (
		<ChatCard>
			{content}
			<ChatCard.Footer href="/you/goals">All goals</ChatCard.Footer>
		</ChatCard>
	);
}
