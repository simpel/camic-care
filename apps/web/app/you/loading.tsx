import { Shimmer } from "@repo/ui/components/shimmer";

/**
 * Shown the instant the `/` → `/you` transition starts, while the server
 * component below resolves (the access gate + main-thread fetch on the
 * critical path — see `page.tsx`). Without this, Next leaves `/`'s last
 * paint on screen until the whole page resolves, which reads as a hang: a
 * message was just sent, so the same "waiting for a reply" bubble style as
 * `ThinkingIndicator` (`src/features/chat/message-row.tsx`) carries over
 * here rather than a generic spinner.
 */
export default function YouLoading() {
	return (
		<div className="mx-auto flex h-svh w-full flex-col items-center justify-center overflow-hidden">
			<div className="flex items-center gap-2 rounded-2xl bg-secondary px-4 py-3">
				<div className="flex items-center gap-1">
					<span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50 [animation-delay:-0.3s]" />
					<span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50 [animation-delay:-0.15s]" />
					<span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50" />
				</div>
				<Shimmer as="span" className="text-sm">
					Loading…
				</Shimmer>
			</div>
		</div>
	);
}
