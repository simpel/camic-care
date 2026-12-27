"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { MAX_DISTRESS, MIN_DISTRESS } from "@repo/db/constants";
import { RatingScale } from "@repo/ui/chat-cards";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";

const END_TOAST = "end-session";

/** Ending a session by hand, with the closing reading if it hasn't been given. */
export function EndSessionDialog({
	sessionId,
	askRating,
	disabled,
	onEnded,
}: {
	sessionId: string;
	askRating: boolean;
	disabled: boolean;
	onEnded: () => void;
}) {
	const [open, setOpen] = useState(false);
	const [rating, setRating] = useState<number | null>(null);
	const [pending, setPending] = useState(false);

	async function end() {
		setPending(true);
		toast.loading("Ending your session…", { id: END_TOAST });
		try {
			const res = await fetch(`/api/sessions/${sessionId}/end`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(askRating ? { distress: rating } : {}),
			});
			if (!res.ok) throw new Error(`end failed: ${res.status}`);
			toast.success("Session ended", { id: END_TOAST });
			setOpen(false);
			onEnded();
		} catch (err) {
			console.error("[sessions] failed to end", err);
			toast.error("Couldn't end the session. Try again.", { id: END_TOAST });
		} finally {
			setPending(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
			<DialogTrigger render={<Button type="button" variant="outline" size="sm" disabled={disabled} />}>
				End session
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>End this session?</DialogTitle>
					<DialogDescription>
						{askRating
							? "How strong is the feeling now? You can leave this empty."
							: "You'll get a short summary of what you worked on."}
					</DialogDescription>
				</DialogHeader>
				{askRating && (
					<RatingScale
						min={MIN_DISTRESS}
						max={MAX_DISTRESS}
						lowLabel="none at all"
						highLabel="as strong as it gets"
						selected={rating}
						disabled={pending}
						onSelect={(value) => setRating(value === rating ? null : value)}
					/>
				)}
				<DialogFooter>
					<Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
						Keep going
					</Button>
					<Button type="button" disabled={pending} onClick={end}>
						{pending && <Loader2 className="animate-spin" />}
						End session
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
