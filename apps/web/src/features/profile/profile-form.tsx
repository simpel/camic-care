"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import { Section } from "@repo/ui/components/section";
import { saveProfileFactsAction } from "./actions";
import { profileFactsSchema, type ProfileFactsValues } from "./schema";

/** Stable toast id — see the save-state UI flow in apps/web/CLAUDE.md. The
 * facts save as one block, so they share a single toast. */
const FACTS_TOAST = "profile-facts";

const FACT_FIELDS: {
	name: keyof ProfileFactsValues;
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
 * The editable half of /profile: name, year of birth, pronouns, and
 * occupation, saved as a block on blur.
 *
 * Save-on-blur with no Save button, per the repo's form convention — so blur
 * runs `handleSubmit`, which means the zod resolver gates the write and an
 * unparseable year lands as a message under its own field instead of a toast
 * saying something went wrong somewhere.
 *
 * `isDirty` is what stops a field you only tabbed through from saving; the
 * reset after a successful write is what makes the next blur quiet again.
 */
export function ProfileForm({
	facts,
	email,
}: {
	facts: ProfileFactsValues;
	email: string;
}) {
	const form = useForm<ProfileFactsValues>({
		resolver: zodResolver(profileFactsSchema),
		defaultValues: facts,
	});

	const pending = form.formState.isSubmitting;

	async function onSubmit(values: ProfileFactsValues) {
		toast.loading("Saving…", { id: FACTS_TOAST });
		const result = await saveProfileFactsAction(values);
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
		<Section>
			<Section.Heading>Basics</Section.Heading>
			<Section.Content>
				<Form {...form}>
					{/* No submit button by design — blur is the trigger. onSubmit is
					    still wired so the browser's implicit Enter-to-submit does the
					    same thing rather than reloading the page. */}
					<form
						onSubmit={form.handleSubmit(onSubmit)}
						className="grid gap-4 sm:grid-cols-2 max-w-prose"
					>
						<div className="flex flex-col gap-2 max-w-prose">
							<label className="text-sm font-medium max-w-prose" htmlFor="profile-email">
								Email
							</label>
							{/* Read-only: it's the sign-in identity, not something this
							    page edits. */}
							<Input id="profile-email" value={email} disabled readOnly className="max-w-prose" />
						</div>
						{FACT_FIELDS.map(({ name, label, placeholder }) => (
							<FormField
								key={name}
								control={form.control}
								name={name}
								render={({ field }) => (
									<FormItem className="max-w-prose">
										<FormLabel className="max-w-prose">{label}</FormLabel>
										<FormControl>
											<Input
												placeholder={placeholder}
												disabled={pending}
												inputMode={name === "birthYear" ? "numeric" : undefined}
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
						))}
					</form>
				</Form>
			</Section.Content>
		</Section>
	);
}
