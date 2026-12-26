import { CheckCircle2 } from "lucide-react";
import { StatTile } from "@repo/ui/components/stat-tile";
import { Shimmer } from "@repo/ui/components/shimmer";
import { ChatCard } from "./chat-card";

/** How a finished session ended: at the bottom of the session itself, and as
 * the note it leaves in the main chat. */
export function SessionWrapUp({
	techniqueName,
	outcomeSummary,
	summaryPending = false,
	before = null,
	after = null,
	link,
}: {
	techniqueName?: string | null;
	outcomeSummary?: string | null;
	/** Ended by hand a moment ago, and the summary is still being written. */
	summaryPending?: boolean;
	/** Distress readings, 0-10. Shown as a pair or not at all. */
	before?: number | null;
	after?: number | null;
	link?: { href: string; label: string } | null;
}) {
	return (
		<ChatCard component="SessionWrapUp">
			<ChatCard.Header
				icon={<CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />}
				title={techniqueName ? `${techniqueName}: session finished` : "Session finished"}
			/>
			<ChatCard.Body>
				{outcomeSummary ? (
					<p className="leading-relaxed">{outcomeSummary}</p>
				) : summaryPending ? (
					<Shimmer as="p" className="text-sm">
						Writing a short summary…
					</Shimmer>
				) : null}
				{before !== null && after !== null && (
					<div className="flex gap-8 pt-1">
						<StatTile size="sm" label="Before" value={before} />
						<StatTile size="sm" label="After" value={after} />
					</div>
				)}
			</ChatCard.Body>
			{link && <ChatCard.Footer href={link.href}>{link.label}</ChatCard.Footer>}
		</ChatCard>
	);
}
