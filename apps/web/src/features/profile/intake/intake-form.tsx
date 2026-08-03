"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Input } from "@repo/ui/shadcn/components/ui/input";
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
import { Shimmer } from "@repo/ui/components/shimmer";
import { INTAKE_TOPICS } from "@repo/ai/chat/intake-topics";
import { saveIntakeFacts, saveIntakeNoteAction } from "./actions";
import {
	intakeFactsSchema,
	intakeNoteSchema,
	type IntakeFactsValues,
	type IntakeNoteValues,
} from "./schema";

/** Stable toast ids — see the save-state UI flow in apps/web/CLAUDE.md. One
 * per flow: the facts block saves as a unit, each note saves on its own. */
const FACTS_TOAST = "intake-facts";
const noteToast = (topic: string) => `intake-note-${topic}`;

const FACT_FIELDS: {
	name: keyof IntakeFactsValues;
	label: string;
	placeholder: string;
}[] = [
	{ name: "name", label: "Name", placeholder: "What you'd like to be called" },
	{ name: "birthYear", label: "Year of birth", placeholder: "e.g. 1991" },
	{ name: "pronouns", label: "Pronouns", placeholder: "e.g. she/her" },
	{
		name: "occupation",
		label: "What you do",
		placeholder: "Work, study, caring, looking",
	},
];

/**
 * The structured facts, saved as a block on blur.
 *
 * Save-on-blur with no Save button, per the repo's form convention — so blur
 * runs `handleSubmit`, which means the zod resolver gates the write and an
 * unparseable year lands as a message under its own field instead of a toast
 * saying something went wrong somewhere.
 *
 * `isDirty` is what stops a field you only tabbed through from saving; the
 * reset after a successful write is what makes the next blur quiet again.
 */
function FactsFields({ defaults }: { defaults: IntakeFactsValues }) {
	const form = useForm<IntakeFactsValues>({
		resolver: zodResolver(intakeFactsSchema),
		defaultValues: defaults,
	});

	const pending = form.formState.isSubmitting;

	async function onSubmit(values: IntakeFactsValues) {
		toast.loading("Saving…", { id: FACTS_TOAST });
		const result = await saveIntakeFacts(values);
		if (result.ok) {
			// Re-baselines "dirty" against what's now stored, so blurring the
			// same untouched field again doesn't re-save it.
			form.reset(values);
			toast.success("Saved", { id: FACTS_TOAST });
		} else {
			toast.error(result.error, { id: FACTS_TOAST });
		}
	}

	function commit() {
		if (!form.formState.isDirty || pending) return;
		void form.handleSubmit(onSubmit)();
	}

	return (
		<Form {...form}>
			{/* No submit button by design — blur is the trigger. onSubmit is still
			    wired so the browser's implicit Enter-to-submit does the same
			    thing rather than reloading the page. */}
			<form
				onSubmit={form.handleSubmit(onSubmit)}
				className="grid gap-4 sm:grid-cols-2"
			>
				{FACT_FIELDS.map(({ name, label, placeholder }) => (
					<FormField
						key={name}
						control={form.control}
						name={name}
						render={({ field }) => (
							<FormItem>
								<FormLabel>{label}</FormLabel>
								<FormControl>
									<Input
										placeholder={placeholder}
										disabled={pending}
										inputMode={name === "birthYear" ? "numeric" : undefined}
										{...field}
										onBlur={() => {
											field.onBlur();
											commit();
										}}
									/>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
				))}
			</form>
		</Form>
	);
}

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
	const form = useForm<IntakeNoteValues>({
		resolver: zodResolver(intakeNoteSchema),
		defaultValues: { topic, content: initial },
	});

	const pending = form.formState.isSubmitting;

	async function onSubmit(values: IntakeNoteValues) {
		toast.loading("Saving…", { id: noteToast(topic) });
		const result = await saveIntakeNoteAction(values);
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
				className="flex flex-col border-b border-border py-5 last:border-none"
			>
				<FormField
					control={form.control}
					name="content"
					render={({ field }) => (
						<FormItem>
							{/* No control to put a spinner in (blur is the trigger), so the
							    heading shimmers instead — rule 5 of the save-state flow. */}
							<FormLabel className="text-base">
								{pending ? <Shimmer>{label}</Shimmer> : label}
							</FormLabel>
							<FormDescription>{hint}</FormDescription>
							<FormControl>
								<Textarea
									rows={4}
									disabled={pending}
									placeholder="Nothing here yet — you can write it yourself, or it'll fill in as you talk."
									{...field}
									onBlur={() => {
										field.onBlur();
										commit();
									}}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
			</form>
		</Form>
	);
}

/**
 * The editable half of /profile/intake: everything the companion knows about
 * someone, in fields they can change.
 *
 * The page exists because the alternative — a model carrying a private
 * account of somebody they can't see — is the wrong shape for this. Editing
 * here is the correction path, and clearing a field genuinely removes what
 * was there rather than hiding it.
 */
export function IntakeForm({
	facts,
	notes,
}: {
	facts: IntakeFactsValues;
	notes: Record<string, string>;
}) {
	return (
		<div className="flex flex-col gap-8">
			<section className="flex flex-col gap-4">
				<h2 className="text-lg font-medium">About you</h2>
				<FactsFields defaults={facts} />
			</section>

			<section className="flex flex-col">
				<h2 className="text-lg font-medium">What you&rsquo;ve shared</h2>
				{INTAKE_TOPICS.map((topic) => (
					<NoteField
						key={topic.slug}
						topic={topic.slug}
						label={topic.label}
						hint={topic.hint}
						initial={notes[topic.slug] ?? ""}
					/>
				))}
			</section>
		</div>
	);
}
