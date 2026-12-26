"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ChatCard } from "./chat-card";

export type TechniqueCardData = {
	slug: string;
	name: string;
	tagline?: string | null;
	description?: string | null;
	durationMinutesMin?: number;
	durationMinutesMax?: number;
	imageUrl?: string | null;
	/** An unfinished session for this technique, which starting would continue. */
	openSessionId?: string | null;
};

function duration({ durationMinutesMin: min, durationMinutesMax: max }: TechniqueCardData) {
	if (min === undefined || max === undefined) return null;
	return min === max ? `About ${min} minutes` : `${min}–${max} minutes`;
}

/**
 * One technique and a button that starts a session on it. In the chat, tapping
 * that button is the only thing that ever starts one.
 *
 * The same card for a suggestion someone asked for and for an offer nobody did.
 * The difference is `onDismiss`: "not for me" only means something as an answer
 * to being offered it.
 */
export function TechniqueCard({
	technique,
	reason,
	onStart,
	starting = false,
	disabled = false,
	onDismiss,
}: {
	technique: TechniqueCardData;
	/** Why this one, in a sentence. */
	reason?: string | null;
	/** Left out in an old message, which draws no start button. */
	onStart?: () => void;
	starting?: boolean;
	disabled?: boolean;
	onDismiss?: () => void;
}) {
	const time = duration(technique);
	const summary = technique.tagline || technique.description;

	return (
		<ChatCard component="TechniqueCard">
			<ChatCard.Body>
				<div className="flex items-start gap-3">
					{technique.imageUrl && (
						<img
							src={technique.imageUrl}
							alt=""
							className="size-16 shrink-0 rounded-lg border-2 border-border object-cover"
						/>
					)}
					<div className="flex min-w-0 flex-col gap-1">
						<h4 className="font-semibold">{technique.name}</h4>
						{summary && <p className="text-muted-foreground">{summary}</p>}
						{time && <p className="text-xs text-muted-foreground">{time}</p>}
					</div>
				</div>
				{reason && <p>{reason}</p>}
				<div className="flex flex-wrap items-center gap-2 pt-1">
					{onStart && (
						<Button type="button" size="sm" disabled={disabled || starting} onClick={onStart}>
							{starting && <Loader2 className="animate-spin" />}
							{technique.openSessionId ? "Continue session" : "Start session"}
						</Button>
					)}
					<Button
						variant="outline"
						size="sm"
						render={<Link href={`/techniques/${technique.slug}`} />}
						nativeButton={false}
					>
						Read more
					</Button>
					{onDismiss && (
						<Button type="button" variant="ghost" size="sm" disabled={starting} onClick={onDismiss}>
							Not for me
						</Button>
					)}
				</div>
			</ChatCard.Body>
		</ChatCard>
	);
}
