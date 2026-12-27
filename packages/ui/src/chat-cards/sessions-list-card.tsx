import Link from "next/link";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { ChatCard } from "./chat-card";
import { relativeTime } from "./format";

export type SessionListItem = {
	id: string;
	title: string;
	createdAt: string;
	status: "in_progress" | "completed";
	technique: string | null;
	/** Null when there is nothing to open, such as an exercise done on its own. */
	url: string | null;
};

const ROW = "-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-1.5";

/** Practice sessions and saved conversations, newest first. */
export function SessionsListCard({ sessions }: { sessions: SessionListItem[] }) {
	return (
		<ChatCard component="SessionsListCard">
			<ChatCard.Header title="Your sessions" />
			{sessions.length === 0 ? (
				<ChatCard.Empty>No sessions yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					<div className="flex flex-col gap-1">
						{sessions.map((session) => {
							const row = <SessionRow session={session} />;
							return session.url ? (
								<Link key={session.id} href={session.url} className={`${ROW} hover:bg-accent/60`}>
									{row}
								</Link>
							) : (
								<div key={session.id} className={ROW}>
									{row}
								</div>
							);
						})}
					</div>
				</ChatCard.Body>
			)}
		</ChatCard>
	);
}

function SessionRow({ session }: { session: SessionListItem }) {
	const when = relativeTime(session.createdAt);
	const named = session.technique && session.technique !== session.title;
	return (
		<>
			<div className="flex min-w-0 flex-col gap-0.5">
				<span className="truncate font-medium">{session.title}</span>
				<span className="text-xs text-muted-foreground">
					{named ? `${when} · ${session.technique}` : when}
				</span>
			</div>
			{session.status === "in_progress" && <Badge variant="secondary">In progress</Badge>}
		</>
	);
}
