"use client";

import { useState } from "react";
import { Loader2, SplitSquareVertical } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/** One id per flow, so repeating the action replaces its own toast instead of
 * stacking a column of them (apps/web/AGENTS.md's save-state rules). */
const NEW_TOPIC_TOAST = "new-topic";

/**
 * "Looks like a new subject — start a new topic?"
 *
 * A topic boundary is only ever created on purpose. `executeChatTurn`
 * classifies every main-thread user turn but never acts on the verdict: it
 * relays `x-topic-shift-proposed`, and this is where that becomes a question.
 * Declining writes nothing at all, which is the common case — the classifier
 * is asked on every turn, so it will be wrong sometimes and saying no has to
 * be free.
 *
 * Deliberately not a `present_choices` card: that's the model's tool, and
 * this is a server-side signal the model knows nothing about. It also must
 * not lock the composer the way a real question does — being asked about a
 * topic is never a reason to be unable to type.
 */
export function NewTopicPrompt({
	onConfirm,
	onDismiss,
}: {
	/** Commits the boundary (POST /api/chat/topic-shift). Resolves false when
	 * the write failed, so the prompt can stay put rather than silently
	 * vanishing as if it had worked. */
	onConfirm: () => Promise<boolean>;
	onDismiss: () => void;
}) {
	const [pending, setPending] = useState(false);

	async function confirm() {
		setPending(true);
		toast.loading("Starting a new topic…", { id: NEW_TOPIC_TOAST });
		try {
			const ok = await onConfirm();
			if (ok) {
				toast.success("New topic started", { id: NEW_TOPIC_TOAST });
			} else {
				toast.error("Couldn't start a new topic", { id: NEW_TOPIC_TOAST });
				setPending(false);
			}
		} catch {
			toast.error("Couldn't start a new topic", { id: NEW_TOPIC_TOAST });
			setPending(false);
		}
	}

	return (
		<div
			data-component="NewTopicPrompt"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary px-4 py-3 duration-300"
		>
			<p className="flex items-center gap-2 text-sm text-muted-foreground">
				<SplitSquareVertical className="size-4 shrink-0" aria-hidden />
				This looks like a new subject. Start a new topic?
			</p>
			<div className="flex items-center gap-2">
				<Button type="button" variant="ghost" size="sm" disabled={pending} onClick={onDismiss}>
					No, keep going
				</Button>
				<Button type="button" variant="outline" size="sm" disabled={pending} onClick={confirm}>
					{pending && <Loader2 className="animate-spin" />}
					Start a new topic
				</Button>
			</div>
		</div>
	);
}
