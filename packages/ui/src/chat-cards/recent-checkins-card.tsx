"use client";

import { formatTagLabel, MAX_MOOD_RATING } from "@repo/db/constants";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { ChatCard } from "./chat-card";
import { shortDate } from "./format";

export type CheckinRow = {
	id: string;
	rating: number;
	note: string | null;
	tags: string[];
	createdAt: string;
};

/** The latest check-ins one by one, in the words they were saved with. */
export function RecentCheckinsCard({ checkins }: { checkins: CheckinRow[] }) {
	return (
		<ChatCard component="RecentCheckinsCard">
			<ChatCard.Header title="Your latest check-ins" />
			{checkins.length === 0 ? (
				<ChatCard.Empty>No check-ins yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					<ul className="flex flex-col gap-3">
						{checkins.map((checkin) => (
							<li key={checkin.id} className="flex items-start gap-3">
								<span className="w-12 shrink-0 font-semibold tabular-nums">
									{checkin.rating}
									<span className="text-xs font-normal text-muted-foreground">
										/{MAX_MOOD_RATING}
									</span>
								</span>
								<div className="flex min-w-0 flex-col gap-1">
									<span className="text-xs text-muted-foreground">{shortDate(checkin.createdAt)}</span>
									{checkin.note && <p className="break-words">{checkin.note}</p>}
									{checkin.tags.length > 0 && (
										<div className="flex flex-wrap gap-1">
											{checkin.tags.map((tag) => (
												<Badge key={tag} variant="secondary">
													{formatTagLabel(tag)}
												</Badge>
											))}
										</div>
									)}
								</div>
							</li>
						))}
					</ul>
				</ChatCard.Body>
			)}
		</ChatCard>
	);
}
