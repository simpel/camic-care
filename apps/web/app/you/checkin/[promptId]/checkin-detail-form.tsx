"use client";

import { useState, useTransition } from "react";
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
 * Same optimistic-update-with-rollback idiom as CheckinWidget's "done" state
 * (apps/web/app/you/checkin-widget.tsx): note/tags are free-form input, not
 * a fixed set of states, so there's no previous value to roll back to in
 * that sense — rollback applies to the "Saved" confirmation flag instead,
 * alongside a toast.error(...) on failure.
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
		if (isPending) return;
		setSaved(false);
		setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
	}

	function handleNoteChange(value: string) {
		setSaved(false);
		setNote(value);
	}

	function handleSave() {
		if (isPending) return;
		const wasSaved = saved;
		setSaved(true);
		startTransition(async () => {
			const result = await annotateCheckin(checkinId, { note, tags });
			if (!result.ok) {
				setSaved(wasSaved);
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
