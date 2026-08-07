"use client";

import NumberFlow from "@number-flow/react";
import { formatTagLabel } from "@repo/db/constants";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
	type ChatCardProps,
} from "./chat-card";

type CheckinRow = {
	id: string;
	rating: number;
	note: string | null;
	tags: string[];
	createdAt: string;
	url?: string;
};

type CheckinsListOutput = { checkins?: CheckinRow[] };

/** Renders `checkins_list` — the individual entries, newest first. Tags are
 * stored raw (possibly slug-shaped) and must go through `formatTagLabel`
 * on every surface that shows one. `mode` picks the shell (#122): see
 * `ChatCardProps`. */
export function CheckinsListCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<CheckinsListOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your check-ins…" />;

	const checkins = output?.checkins ?? [];

	const content = (
		<>
			<ChatCard.Header
				title="Your check-ins"
				meta={checkins.length > 0 ? `${checkins.length}` : undefined}
			/>
			{checkins.length === 0 ? (
				<ChatCard.Empty>No check-ins logged yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					{checkins.map((checkin) => (
						<div
							key={checkin.id}
							className="group flex flex-col gap-0.5 rounded-lg border border-transparent bg-transparent p-2 transition-colors duration-300 hover:border-border/50 hover:bg-background/50"
						>
							<div className="flex items-baseline justify-between gap-3">
								<span className="tabular-nums">
									<NumberFlow value={checkin.rating} />
								</span>
								<span className="text-xs text-muted-foreground">
									{shortDate(checkin.createdAt)}
								</span>
							</div>
							{checkin.note ? <p className="text-xs text-muted-foreground">{checkin.note}</p> : null}
							{checkin.tags.length > 0 ? (
								<p className="text-xs text-muted-foreground">
									{checkin.tags.map(formatTagLabel).join(" · ")}
								</p>
							) : null}
						</div>
					))}
				</ChatCard.Body>
			)}
		</>
	);

	if (mode === "content") return content;
	return <ChatCard>{content}</ChatCard>;
}
