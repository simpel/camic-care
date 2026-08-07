"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import { Section } from "@repo/ui/components/section";
import { Shimmer } from "@repo/ui/components/shimmer";
import { INTAKE_TOPICS } from "@repo/ai/chat/intake-topics";
import { saveNoteAction } from "./actions";
import { noteSchema, type NoteValues } from "./schema";

/** Stable toast id per topic — see the save-state UI flow in
 * apps/web/CLAUDE.md. Each note saves independently, so each gets its own
 * toast id. */
const noteToast = (topic: string) => `about-you-note-${topic}`;

/**
 * One topic note, its own form. Each saves independently because each is
 * written independently — someone correcting what they said about sleep
 * shouldn't have their answer about family re-saved alongside it, and a note
 * too long to store shouldn't block the others from saving.
 */
function NoteField({
	topic,
	label,
	hint,
	initial,
}: {
	topic: string;
	label: string;
	hint: string;
	initial: string;
}) {
	const form = useForm<NoteValues>({
		resolver: zodResolver(noteSchema),
		defaultValues: { topic, content: initial },
	});

	const pending = form.formState.isSubmitting;

	async function onSubmit(values: NoteValues) {
		toast.loading("Saving…", { id: noteToast(topic) });
		const result = await saveNoteAction(values);
		if (result.ok) {
			form.reset(values);
			toast.success("Saved", { id: noteToast(topic) });
		} else {
			toast.error(result.error, { id: noteToast(topic) });
		}
	}

	function commit() {
		if (!form.formState.isDirty || pending) return;
		void form.handleSubmit(onSubmit)();
	}

	return (
		<Form {...form}>
			<form
				onSubmit={form.handleSubmit(onSubmit)}
				className="flex flex-col py-6 max-w-prose"
			>
				<FormField
					control={form.control}
					name="content"
					render={({ field }) => (
						<FormItem className="max-w-prose">
							{/* No control to put a spinner in (blur is the trigger), so the
							    heading shimmers instead — rule 5 of the save-state flow. */}
							<FormLabel className="text-base max-w-prose">
								{pending ? <Shimmer>{label}</Shimmer> : label}
							</FormLabel>
							<FormDescription className="max-w-prose">{hint}</FormDescription>
							<FormControl>
								<Textarea
									rows={4}
									disabled={pending}
									placeholder="Nothing here yet — you can write it yourself, or it'll fill in as you talk."
									className="max-w-prose"
									{...field}
									onBlur={() => {
										field.onBlur();
										commit();
									}}
								/>
							</FormControl>
							<FormMessage className="max-w-prose" />
						</FormItem>
					)}
				/>
			</form>
		</Form>
	);
}

/**
 * The editable half of /about-you: everything the companion knows
 * about someone from talking with them, in fields they can change.
 *
 * The page exists because the alternative — a model carrying a private
 * account of somebody they can't see — is the wrong shape for this. Editing
 * here is the correction path, and clearing a field genuinely removes what
 * was there rather than hiding it.
 */
export function NotesForm({ notes }: { notes: Record<string, string> }) {
	return (
		<Section>
			<Section.Heading>What you&rsquo;ve shared</Section.Heading>
			<Section.Content>
				{INTAKE_TOPICS.map((topic) => (
					<NoteField
						key={topic.slug}
						topic={topic.slug}
						label={topic.label}
						hint={topic.hint}
						initial={notes[topic.slug] ?? ""}
					/>
				))}
			</Section.Content>
		</Section>
	);
}
