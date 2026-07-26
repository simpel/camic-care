"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { annotateCheckin } from "../../checkin-actions";
import type { CheckinTagOption } from "../../checkin-tags";

/**
 * Note/tags form for the single check-in this confirm page is about —
 * reached via /you/checkin/[promptId] rather than the /you widget's "done"
 * state. Saves through the same `annotateCheckin` server action the widget
 * uses (checkin-actions.ts): there is deliberately only one write path for a
 * check-in's note/tags, already profile-scoped there via
 * `where: { id, profileId }`.
 *
 * `tagOptions` is passed in from the server (see ../../checkin-tags.ts)
 * rather than imported here, since `@repo/db/queries` (where CHECKIN_TAGS
 * lives) constructs a PrismaClient at module load and can't be imported
 * from a "use client" file.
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
	tagOptions,
}: {
	checkinId: string;
	initialNote: string;
	initialTags: string[];
	tagOptions: CheckinTagOption[];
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
				<h2 className="text-lg font-semibold">Add a note or tags</h2>
				{saved && !isPending && <span className="text-sm text-muted-foreground">Saved</span>}
			</div>

			<Textarea
				value={note}
				onChange={(e) => handleNoteChange(e.target.value)}
				placeholder="Anything you want to add? (optional)"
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
							aria-pressed={active}
							onClick={() => toggleTag(option.value)}
						>
							{option.label}
						</Button>
					);
				})}
			</div>

			<Button type="button" className="self-start" disabled={isPending} onClick={handleSave}>
				{isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
				{isPending ? "Saving…" : "Save"}
			</Button>
		</section>
	);
}
