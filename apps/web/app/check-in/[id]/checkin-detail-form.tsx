"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { formatTagLabel } from "@repo/db/constants";
import { annotateCheckin } from "../../you/checkin-actions";

/**
 * Note/tags editor for the check-in this detail page is about
 * (/check-in/[id]). Saves through the same `annotateCheckin` server action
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
 * Pending handling matches CheckinWidget's "done" state
 * (apps/web/app/you/checkin-widget.tsx): a `Loader2`+`animate-spin` spinner
 * inside the Save button rather than only a disabled attribute, the "Saved"
 * confirmation set from the server's own success (never optimistically, since
 * there's nothing to show in the meantime), and `toast.error(...)` on failure.
 * The `Textarea` is deliberately never disabled while saving — disabling a
 * focused input mid-edit drops keystrokes and the caret — and toggling a tag
 * during a save is queued as ordinary state rather than dropped.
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
			const result = await annotateCheckin(checkinId, { note, tags });
			if (result.ok) {
				setSaved(true);
			} else {
				toast.error("Couldn't save that. Try again.");
			}
		});
	}

	return (
		<section className="flex flex-col gap-4 border-2 border-border p-6">
			<div className="flex items-center justify-between gap-2">
				<h2 className="text-lg font-semibold">Edit note or tags</h2>
				{saved && !isPending && <span className="text-sm text-muted-foreground">Saved</span>}
			</div>

			<Textarea
				value={note}
				onChange={(e) => handleNoteChange(e.target.value)}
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

			<Button type="button" className="self-start" disabled={isPending} onClick={handleSave}>
				{isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
				{isPending ? "Saving…" : "Save"}
			</Button>
		</section>
	);
}
