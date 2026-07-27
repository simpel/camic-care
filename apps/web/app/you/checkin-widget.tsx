"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Shimmer } from "@repo/ui/components/shimmer";
import { MAX_MOOD_RATING, MIN_MOOD_RATING, formatTagLabel } from "@repo/db/constants";
import { annotateCheckin, submitCheckin } from "./checkin-actions";

/** Today's check-in as the server sees it — `null` until one is logged. */
type TodaysCheckin = {
	id: string;
	rating: number;
	note: string;
	tags: string[];
};

const RATINGS = Array.from(
	{ length: MAX_MOOD_RATING - MIN_MOOD_RATING + 1 },
	(_, i) => MIN_MOOD_RATING + i,
);

/**
 * The primary in-app check-in action for /you — a free habit loop, unlike the
 * paid sessions/chat/insights around it.
 *
 * State is **server-derived**: `todaysCheckin` comes from `getTodaysCheckin`
 * (see page.tsx), so which state this renders survives a reload, a second
 * tab, and a check-in logged from Claude over MCP. `submitCheckin` and
 * `annotateCheckin` both `revalidatePath("/you")`, so the saved value comes
 * back as a prop and the optimistic state below settles onto it — nothing
 * here depends on the user refreshing to see the truth.
 *
 * Pending states use the two house idioms rather than only disabling things:
 * `Loader2`+`animate-spin` inside the control being acted on (as in
 * admin/users-table.tsx) and `Shimmer` for the in-progress status line (as in
 * chat-client.tsx, which is what @repo/ui's Shimmer is documented for).
 *
 * Two deliberate choices about *not* blocking input while a save is in
 * flight: the note `Textarea` is never disabled (disabling a focused input
 * mid-edit drops keystrokes and the caret), and toggling a tag during a save
 * is queued as ordinary React state rather than dropped. Only the rating grid
 * locks, because a second rating would mean a second check-in rather than an
 * edit to this one.
 */
export function CheckinWidget({
	todaysCheckin,
	tags: tagVocabulary,
}: {
	todaysCheckin: TodaysCheckin | null;
	/** This user's generated tag vocabulary. Empty for free users, and for
	 * paid users whose history hasn't produced one yet — either way the tag
	 * row simply isn't rendered. */
	tags: string[];
}) {
	// Optimistic rating: applied the instant a number is tapped, then dropped
	// automatically once the revalidated `todaysCheckin` prop arrives.
	const [optimisticCheckin, applyOptimisticRating] = useOptimistic<TodaysCheckin | null, number>(
		todaysCheckin,
		(_current, rating) => ({ id: "", rating, note: "", tags: [] }),
	);

	const [isRating, startRating] = useTransition();

	function handleRate(rating: number) {
		startRating(async () => {
			applyOptimisticRating(rating);
			const result = await submitCheckin({ rating });
			if (!result.ok) {
				toast.error("Couldn't save your check-in. Try again.");
			}
		});
	}

	if (!optimisticCheckin) {
		return (
			<section className="flex flex-col gap-4 border-2 border-border p-6">
				<div className="flex flex-col gap-1">
					<h2 className="text-xl font-semibold">How are you doing right now?</h2>
					<p className="text-sm text-muted-foreground text-balance">
						A quick check-in — pick a number, add details after if you want.
					</p>
				</div>

				<div
					className="grid grid-cols-5 gap-2"
					role="group"
					aria-label={`Mood rating, ${MIN_MOOD_RATING} to ${MAX_MOOD_RATING}`}
					aria-busy={isRating}
				>
					{RATINGS.map((rating) => (
						<Button
							key={rating}
							type="button"
							variant="ghost"
							className="rounded-none border-2 border-border"
							disabled={isRating}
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
		// Keyed on the check-in's identity so the note/tags state inside is
		// re-seeded if the underlying check-in ever changes (e.g. the
		// optimistic placeholder resolving into the real saved row).
		<CheckedInPanel
			key={optimisticCheckin.id}
			checkin={optimisticCheckin}
			tags={tagVocabulary}
			isRating={isRating}
		/>
	);
}

/**
 * The post-check-in state: the recorded rating, plus an optional note and
 * tags saved through `annotateCheckin`. Split out from CheckinWidget so its
 * note/tags `useState` is seeded from a concrete check-in and re-seeded via
 * `key` rather than going stale when the prop changes underneath it.
 */
function CheckedInPanel({
	checkin,
	tags: tagVocabulary,
	isRating,
}: {
	checkin: TodaysCheckin;
	/** This user's generated tag vocabulary. Empty for free users, and for
	 * paid users whose history hasn't produced one yet — either way the tag
	 * row simply isn't rendered. */
	tags: string[];
	isRating: boolean;
}) {
	const [note, setNote] = useState(checkin.note);
	const [tags, setTags] = useState<string[]>(checkin.tags);
	const [saved, setSaved] = useState(false);
	const [isSaving, startSaving] = useTransition();

	// An optimistic rating has no real row id yet, so its note/tags can't be
	// saved until the server round-trip completes and the real id arrives.
	const canSave = checkin.id.length > 0;

	function toggleTag(tag: string) {
		setSaved(false);
		setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
	}

	function handleSave() {
		if (!canSave || isSaving) return;
		startSaving(async () => {
			const result = await annotateCheckin(checkin.id, { note, tags });
			if (result.ok) {
				setSaved(true);
			} else {
				toast.error("Couldn't save that. Try again.");
			}
		});
	}

	return (
		<section className="flex flex-col gap-4 border-2 border-border p-6" aria-busy={isRating}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-xl font-semibold">
					Checked in — {checkin.rating}/{MAX_MOOD_RATING}
				</h2>
				{isRating ? (
					<Shimmer as="span" className="text-sm italic" duration={1.2}>
						Saving your check-in…
					</Shimmer>
				) : (
					saved && !isSaving && <span className="text-sm text-muted-foreground">Saved</span>
				)}
			</div>

			<Textarea
				value={note}
				onChange={(e) => {
					setSaved(false);
					setNote(e.target.value);
				}}
				placeholder="Anything you want to add? (optional)"
				className="min-h-20"
			/>

			{tagVocabulary.length > 0 && (
				<div className="flex flex-wrap gap-2" role="group" aria-label="Check-in tags">
					{tagVocabulary.map((tag) => {
						const active = tags.includes(tag);
						return (
							<Button
								key={tag}
								type="button"
								variant={active ? "default" : "ghost"}
								className="rounded-none border-2 border-border"
								aria-pressed={active}
								onClick={() => toggleTag(tag)}
							>
								{formatTagLabel(tag)}
							</Button>
						);
					})}
				</div>
			)}

			<Button type="button" className="self-start" disabled={!canSave || isSaving} onClick={handleSave}>
				{isSaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
				{isSaving ? "Saving…" : "Save"}
			</Button>
		</section>
	);
}
