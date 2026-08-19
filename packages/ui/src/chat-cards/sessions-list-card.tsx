import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	relativeTime,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";

type SessionListItem = {
	id: string;
	title: string;
	createdAt: string;
	status: "in_progress" | "completed";
	technique: string | null;
	url: string;
};

/** Renders `sessions_list` — most-recent-first rows across both surfaces
 * (saved Claude conversations and in-app technique sessions), each linking
 * into `/sessions/{slug}`. That route always resolves to the same dialog
 * (`SessionDetailModal`) whether the click is intercepted as an overlay
 * over the current page or, on a hard load, dismisses back to `/you` — this
 * card never needs to know which. */
export function SessionsListCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<SessionListItem[]>(part);
	const tool = toolNameFromPart(part);
	const component = "SessionsListCard";

	if (failed) return null;
	if (pending) return <ChatCardPending label="Loading your sessions…" tool={tool} component={component} />;

	const sessions = output ?? [];

	const content =
		sessions.length === 0 ? (
			<ChatCard.Body tool={tool} component={component}>
				<ChatCard.Empty>No sessions yet.</ChatCard.Empty>
			</ChatCard.Body>
		) : (
			<ChatCard.Body tool={tool} component={component}>
				<div className="flex flex-col gap-1">
					{sessions.map((s) => (
						<Link
							key={s.id}
							href={s.url}
							className="group flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 -mx-2 hover:bg-accent/60"
						>
							<div className="flex min-w-0 flex-col gap-0.5">
								<span className="truncate text-sm font-medium text-foreground">{s.title}</span>
								<div className="flex items-center gap-2 text-xs text-muted-foreground">
									<CalendarClock className="size-3" />
									{relativeTime(s.createdAt)}
									{s.technique && <span>· {s.technique}</span>}
								</div>
							</div>
							{s.status === "in_progress" && (
								<Badge variant="secondary" className="shrink-0">
									In progress
								</Badge>
							)}
						</Link>
					))}
				</div>
			</ChatCard.Body>
		);

	if (mode === "content") return content;
	return <ChatCard tool={tool} component={component}>{content}</ChatCard>;
}
