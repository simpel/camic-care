"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Shimmer } from "@repo/ui/components/shimmer";
import { MAX_MOOD_RATING, MIN_MOOD_RATING, formatTagLabel } from "@repo/db/constants";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { describeSavedCheckin } from "@/lib/checkin-summary";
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

/** Stable toast ids, so a second save replaces the first one's toast instead
 * of stacking a column of them (same idiom as admin/users-table.tsx, which
 * keys its row toasts by userId). The two flows get separate ids because
 * they can legitimately overlap: the rating's round-trip may still be in
 * flight when the note below it is saved. */
const RATING_TOAST = "checkin-rating";
const ANNOTATION_TOAST = "checkin-annotation";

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
 * Pending states use the three house idioms rather than only disabling
 * things: a `toast.loading` resolved into a `toast.success`/`toast.error` on
 * one stable id (as in admin/users-table.tsx), `Loader2`+`animate-spin`
 * inside the control being acted on (same file), and `Shimmer` for the
 * in-progress status line (as in chat-client.tsx, which is what @repo/ui's
 * Shimmer is documented for). The toast is what carries the outcome once the
 * user has scrolled past this card — which is most of the time, since the
 * rating grid is at the top of a long page.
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
	paid,
}: {
	todaysCheckin: TodaysCheckin | null;
	/** This user's generated tag vocabulary. Empty for free users, and for
	 * paid users whose history hasn't produced one yet — either way the tag
	 * row simply isn't rendered. */
	tags: string[];
	/** Only decides which offer the saved state closes on (a session, or the
	 * upgrade that unlocks them) — every part of checking in is free. */
	paid: boolean;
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
			toast.loading("Saving your check-in…", { id: RATING_TOAST });
			const result = await submitCheckin({ rating });
			if (result.ok) {
				toast.success(`Checked in — ${rating}/${MAX_MOOD_RATING}.`, { id: RATING_TOAST });
			} else {
				toast.error("Couldn't save your check-in. Try again.", { id: RATING_TOAST });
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
			paid={paid}
		/>
	);
}

/**
 * The post-check-in state: the recorded rating, plus an optional note and
 * tags saved through `annotateCheckin`. Split out from CheckinWidget so its
 * note/tags `useState` is seeded from a concrete check-in and re-seeded via
 * `key` rather than going stale when the prop changes underneath it.
 *
 * Once the note/tags save succeeds this collapses into `SavedPanel` below —
 * a check-in is terminal by design, so the end of one should read as a
 * finished thing rather than as a form still waiting on input.
 */
function CheckedInPanel({
	checkin,
	tags: tagVocabulary,
	isRating,
	paid,
}: {
	checkin: TodaysCheckin;
	/** This user's generated tag vocabulary. Empty for free users, and for
	 * paid users whose history hasn't produced one yet — either way the tag
	 * row simply isn't rendered. */
	tags: string[];
	isRating: boolean;
	paid: boolean;
}) {
	const [note, setNote] = useState(checkin.note);
	const [tags, setTags] = useState<string[]>(checkin.tags);
	const [saved, setSaved] = useState(false);
	const [isSaving, startSaving] = useTransition();

	// An optimistic rating has no real row id yet, so its note/tags can't be
	// saved until the server round-trip completes and the real id arrives.
	const canSave = checkin.id.length > 0;

	// No need to clear `saved` here or in the note field: this form only
	// renders while `saved` is false — a successful save swaps it for
	// SavedPanel, and the way back is that panel's Edit button.
	function toggleTag(tag: string) {
		setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
	}

	function handleSave() {
		if (!canSave || isSaving) return;
		startSaving(async () => {
			toast.loading("Saving…", { id: ANNOTATION_TOAST });
			const result = await annotateCheckin(checkin.id, { note, tags });
			if (result.ok) {
				setSaved(true);
				toast.success("Added to your check-in.", { id: ANNOTATION_TOAST });
			} else {
				toast.error("Couldn't save that. Try again.", { id: ANNOTATION_TOAST });
			}
		});
	}

	if (saved) {
		return (
			<SavedPanel
				rating={checkin.rating}
				note={note}
				tags={tags}
				paid={paid}
				onEdit={() => setSaved(false)}
			/>
		);
	}

	return (
		<section className="flex flex-col gap-4 border-2 border-border p-6" aria-busy={isRating}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-xl font-semibold">
					Checked in — {checkin.rating}/{MAX_MOOD_RATING}
				</h2>
				{isRating && (
					<Shimmer as="span" className="text-sm italic" duration={1.2}>
						Saving your check-in…
					</Shimmer>
				)}
			</div>

			<Textarea
				value={note}
				onChange={(e) => setNote(e.target.value)}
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

/**
 * What a completed check-in looks like: the result sentence
 * (`describeSavedCheckin`), then the one thing there is to do next if the
 * person wants it.
 *
 * The session offer here is the same shape as
 * app/check-in/[id]/session-offer-card.tsx and follows the same rule — a
 * session is *offered*, never entered (docs/decisions/checkin-vs-session.md).
 * The button is a plain link to /you/session; nothing on this path creates a
 * thread or spends a token. Free users get the upgrade pitch instead, since
 * sessions are what they'd be upgrading for.
 *
 * `onEdit` exists so this isn't a dead end: the note and tags are still in
 * state, so going back to the form restores exactly what was saved rather
 * than an empty one.
 */
function SavedPanel({
	rating,
	note,
	tags,
	paid,
	onEdit,
}: {
	rating: number;
	note: string;
	tags: string[];
	paid: boolean;
	onEdit: () => void;
}) {
	return (
		<section className="flex flex-col gap-4 border-2 border-border p-6">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-xl font-semibold">
					Checked in — {rating}/{MAX_MOOD_RATING}
				</h2>
				<Button type="button" variant="ghost" className="rounded-none" onClick={onEdit}>
					Edit
				</Button>
			</div>

			<p className="text-balance">{describeSavedCheckin({ note, tags })}</p>

			<p className="text-sm text-muted-foreground text-balance">
				{paid
					? "That's the whole check-in — there's nothing else to do here. If there's more on your mind, a session is one place to bring it, whenever you want."
					: `That's the whole check-in — there's nothing else to do here. If you ever want to talk something through, ${PAID_PLAN_NAME} adds real sessions and in-app chat.`}
			</p>

			{paid ? (
				<Button render={<Link href="/you/session" />} nativeButton={false} className="self-start">
					<MessageCircle /> Start a session
				</Button>
			) : (
				<Button render={<Link href="/pricing" />} nativeButton={false} className="self-start">
					Upgrade — {PAID_PLAN_NAME}
				</Button>
			)}
		</section>
	);
}
