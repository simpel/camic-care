import { MessageCircle, Sparkles } from "lucide-react";
import type { SessionSource } from "@repo/db/queries";

/**
 * A small pill marking where a session came from — a Claude conversation
 * (saved summary) or an in-app chat — so the source-agnostic session list
 * still tells you which surface produced each entry at a glance.
 */
export function SessionSourceBadge({ source }: { source: SessionSource }) {
	const isApp = source === "app";
	const Icon = isApp ? MessageCircle : Sparkles;
	return (
		<span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
			<Icon className="size-3.5 shrink-0" aria-hidden />
			{isApp ? "In-app chat" : "Claude"}
		</span>
	);
}
