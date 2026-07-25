"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { MAX_MOOD_RATING, MIN_MOOD_RATING } from "@repo/db/constants";
import { annotateCheckin, submitCheckin } from "./checkin-actions";

export type CheckinTagOption = { value: string; label: string };

const RATINGS = Array.from(
	{ length: MAX_MOOD_RATING - MIN_MOOD_RATING + 1 },
	(_, i) => MIN_MOOD_RATING + i,
);

/**
 * The primary in-app check-in action for /you — a free habit loop, unlike
 * the paid sessions/chat/insights around it. Two states:
 *  - prompt: a 1-10 rating grid; picking one calls submitCheckin.
 *  - done: the recorded rating plus an optional note + tags, saved via
 *    annotateCheckin.
 * `tagOptions` is passed in from the server (see page.tsx) rather than
 * imported here, since `@repo/db/queries` (where CHECKIN_TAGS lives)
 * constructs a PrismaClient at module load and can't be imported from a
 * "use client" file.
 *
 * Same optimistic-update-with-rollback idiom as CheckinEmailPicker
 * (apps/web/app/you/settings/checkin-email-picker.tsx): the rating grid
 * optimistically highlights the clicked rating and reverts it on failure;
 * the Save button optimistically shows "Saved" and reverts that on
 * failure. There's no `previous` note/tags to roll back to in the same
 * sense — the note/tags are free-form input, not a fixed set of states —
 * so rollback here applies to the confirmation flag instead.
 */
export function CheckinWidget({ tagOptions }: { tagOptions: CheckinTagOption[] }) {
	const [checkin, setCheckin] = useState<{ id: string; rating: number } | null>(null);
	const [selectedRating, setSelectedRating] = useState<number | null>(null);
	const [note, setNote] = useState("");
	const [tags, setTags] = useState<string[]>([]);
	const [saved, setSaved] = useState(false);
	const [isPending, startTransition] = useTransition();

	function handleRate(rating: number) {
		if (isPending || checkin) return;
		setSelectedRating(rating);
		startTransition(async () => {
			const result = await submitCheckin({ rating });
			if (!result.ok) {
				setSelectedRating(null);
				toast.error("Couldn't save your check-in. Try again.");
				return;
			}
			setCheckin({ id: result.id, rating });
		});
	}

	function toggleTag(tag: string) {
		if (isPending) return;
		setSaved(false);
		setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
	}

	function handleNoteChange(value: string) {
		setSaved(false);
		setNote(value);
	}

	function handleSave() {
		if (!checkin || isPending) return;
		const wasSaved = saved;
		setSaved(true);
		startTransition(async () => {
			const result = await annotateCheckin(checkin.id, { note, tags });
			if (!result.ok) {
				setSaved(wasSaved);
				toast.error("Couldn't save that. Try again.");
			}
		});
	}

	if (!checkin) {
		return (
			<section className="flex flex-col gap-4 border-2 border-border p-6">
				<div className="flex flex-col gap-1">
					<h2 className="text-xl font-semibold">How are you doing right now?</h2>
					<p className="text-sm text-muted-foreground text-balance">
						A quick check-in — pick a number, add details after if you want.
					</p>
				</div>

				<div className="grid grid-cols-5 gap-2" role="group" aria-label="Mood rating, 1 to 10">
					{RATINGS.map((rating) => (
						<Button
							key={rating}
							type="button"
							variant={selectedRating === rating ? "default" : "ghost"}
							className="rounded-none border-2 border-border"
							disabled={isPending}
							aria-pressed={selectedRating === rating}
							onClick={() => handleRate(rating)}
						>
							{rating}
						</Button>
					))}
				</div>

				<div className="flex justify-between text-xs text-muted-foreground">
					<span>{MIN_MOOD_RATING} · very low</span>
					<span>{MAX_MOOD_RATING} · very good</span>
				</div>
			</section>
		);
	}

	return (
		<section className="flex flex-col gap-4 border-2 border-border p-6">
			<div className="flex items-center justify-between gap-2">
				<h2 className="text-xl font-semibold">
					Checked in — {checkin.rating}/{MAX_MOOD_RATING}
				</h2>
				{saved && !isPending && <span className="text-sm text-muted-foreground">Saved</span>}
			</div>

			<Textarea
				value={note}
				onChange={(e) => handleNoteChange(e.target.value)}
				placeholder="Anything you want to add? (optional)"
				disabled={isPending}
				className="min-h-20"
			/>

			<div className="flex flex-wrap gap-2" role="group" aria-label="Check-in tags">
				{tagOptions.map((option) => {
					const active = tags.includes(option.value);
					return (
						<Button
							key={option.value}
							type="button"
							variant={active ? "default" : "ghost"}
							className="rounded-none border-2 border-border"
							disabled={isPending}
							aria-pressed={active}
							onClick={() => toggleTag(option.value)}
						>
							{option.label}
						</Button>
					);
				})}
			</div>

			<Button type="button" className="self-start" disabled={isPending} onClick={handleSave}>
				Save
			</Button>
		</section>
	);
}
