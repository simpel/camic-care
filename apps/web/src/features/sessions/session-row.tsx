import Link from "next/link";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import type { UnifiedSessionListItem } from "@repo/db/queries";
import { relativeTime } from "@/lib/relative-time";

/** One row in `/sessions` — either surface (`UnifiedSessionListItem`), same
 * shape either way: title, optional technique, a relative timestamp, and a
 * status badge. Ongoing rows link into the live, continuable thread;
 * finished rows link to the same detail route, which renders read-only for
 * a completed session (`/sessions/[slug]`). */
export function SessionRow({ session }: { session: UnifiedSessionListItem }) {
	return (
		<Link
			href={`/sessions/${session.slug ?? session.id}`}
			className="group flex items-center justify-between gap-4 border-b border-border py-4 first:pt-0 last:border-b-0"
		>
			<div className="flex min-w-0 flex-col gap-1">
				{session.technique && (
					<span className="text-xs font-medium text-muted-foreground">{session.technique}</span>
				)}
				<span className="truncate font-medium group-hover:underline">{session.title}</span>
				{session.outcomeSummary && (
					<p className="line-clamp-1 text-sm text-muted-foreground text-balance">
						{session.outcomeSummary}
					</p>
				)}
			</div>
			<div className="flex shrink-0 flex-col items-end gap-1.5">
				<Badge variant={session.status === "completed" ? "secondary" : "default"}>
					{session.status === "completed" ? "Completed" : "In progress"}
				</Badge>
				<span className="text-xs text-muted-foreground">{relativeTime(session.date)}</span>
			</div>
		</Link>
	);
}
