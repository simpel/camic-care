"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Heading } from "@repo/ui/components/heading";
import { formatTagLabel } from "@repo/db/constants";
import { describeSavedCheckin } from "@/lib/checkin-summary";
import { annotateCheckin } from "../../you/checkin-actions";

/** Stable id so a second save replaces the first one's toast rather than
 * stacking (see the same idiom in app/you/checkin-widget.tsx). */
const SAVE_TOAST = "checkin-detail-save";

/**
 * Note/tags editor for the check-in this detail page is about
 * (/you/check-in/[id]). Saves through the same `annotateCheckin` server action
 * the /you widget uses (../../you/checkin-actions.ts): there is deliberately
 * only one write path for a check-in's note/tags, already profile-scoped
 * there via `where: { id, profileId }`.
 *
 * `tagVocabulary` is this user's own generated tag list, passed in from the
 * server (the page reads it via `getCheckinTagVocabulary`) — there is no
 * global tag set to import, and it's empty for free users, in which case the
 * tag row isn't rendered at all. The check-in's *own* saved tags are shown
 * separately, above this form, regardless of vocabulary — see page.tsx.
 *
 * Pending handling is the save-state UI flow from apps/web/CLAUDE.md, in the
 * same shape as CheckinWidget's "done" state
 * (apps/web/app/you/checkin-widget.tsx): a pending→success→error toast on one
 * stable id as the only thing that says what's happening, a
 * `Loader2`+`animate-spin` spinner inside the Save button, and the note and
 * tag controls disabled while the call is in flight. The saved sentence is
 * set from the server's own success, never optimistically — there's nothing
 * to show in the meantime.
 */
export function CheckinDetailForm({
	checkinId,
	initialNote,
	initialTags,
	tagVocabulary,
}: {
	checkinId: string;
	initialNote: string;
	initialTags: string[];
	tagVocabulary: string[];
}) {
	const [note, setNote] = useState(initialNote);
	const [tags, setTags] = useState<string[]>(initialTags);
	const [saved, setSaved] = useState(false);
	const [isPending, startTransition] = useTransition();

	function toggleTag(tag: string) {
		setSaved(false);
		setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
	}

	function handleNoteChange(value: string) {
		setSaved(false);
		setNote(value);
	}

	function handleSave() {
		if (isPending) return;
		startTransition(async () => {
			toast.loading("Saving…", { id: SAVE_TOAST });
			const result = await annotateCheckin(checkinId, { note, tags });
			if (result.ok) {
				setSaved(true);
				toast.success("Added to your check-in.", { id: SAVE_TOAST });
			} else {
				toast.error("Couldn't save that. Try again.", { id: SAVE_TOAST });
			}
		});
	}

	return (
		<section className="flex flex-col gap-4 border-2 border-border p-6">
			<Heading size="h4">Edit note or tags</Heading>

			{/* The result of the save, in the same words the /you widget uses.
			    Unlike that widget this form does *not* collapse into a saved
			    panel with a session button: SessionOfferCard sits directly
			    below it on this page and already carries that offer, so
			    collapsing would put two identical CTAs on top of each other. */}
			{saved && !isPending && (
				<p className="text-balance">{describeSavedCheckin({ note, tags })}</p>
			)}

			<Textarea
				value={note}
				onChange={(e) => handleNoteChange(e.target.value)}
				placeholder="Anything you want to add? (optional)"
				className="min-h-20"
				disabled={isPending}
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
								disabled={isPending}
								onClick={() => toggleTag(tag)}
							>
								{formatTagLabel(tag)}
							</Button>
						);
					})}
				</div>
			)}

			<Button type="button" className="self-start" disabled={isPending} onClick={handleSave}>
				{isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
				Save
			</Button>
		</section>
	);
}
