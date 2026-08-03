import { z } from "zod";
import { INTAKE_TOPIC_SLUGS } from "@repo/ai/chat/intake-topics";

/**
 * One definition of what a valid intake edit looks like, parsed on both
 * sides: the form resolves against it so a bad year is caught under the field
 * that caused it, and the server action re-parses it because a server action
 * is a public endpoint and the client's check is a convenience, not a
 * guarantee.
 *
 * Deliberately non-transforming — every field stays the string the input
 * holds. A transforming schema (`""` → null, year → number) makes react-hook-
 * form's input and output types diverge, which infects every generic in the
 * component for no gain; `normalizeFacts` below does that conversion once, in
 * the action, after parsing.
 *
 * Limits match the ones the chat tools enforce (packages/ai/src/chat/tools.ts)
 * so a fact can't be longer for having been typed rather than said.
 */

const MIN_BIRTH_YEAR = 1900;

export const intakeFactsSchema = z.object({
	name: z.string().trim().max(100, "That's longer than a name field can hold."),
	// Held as a string rather than a number: an empty number input is awkward
	// to model, and this way "that isn't a year" lands under the field instead
	// of in a toast.
	birthYear: z
		.string()
		.trim()
		.refine(
			(value) =>
				value === "" ||
				(/^\d{4}$/.test(value) &&
					Number(value) >= MIN_BIRTH_YEAR &&
					Number(value) <= new Date().getFullYear()),
			"Enter a four-digit year of birth.",
		),
	pronouns: z.string().trim().max(40, "That's longer than this field can hold."),
	occupation: z.string().trim().max(120, "That's longer than this field can hold."),
});

export type IntakeFactsValues = z.infer<typeof intakeFactsSchema>;

export const intakeNoteSchema = z.object({
	topic: z.string().refine((slug) => INTAKE_TOPIC_SLUGS.includes(slug), "Unknown topic."),
	content: z
		.string()
		.trim()
		.max(1200, "This is longer than this field can hold — try trimming it."),
});

export type IntakeNoteValues = z.infer<typeof intakeNoteSchema>;

/**
 * The parsed strings as the query layer wants them. An emptied field becomes
 * `null` rather than `""` — clearing something on this page has to actually
 * remove it, since this is the page people come to in order to take
 * information back out.
 */
export function normalizeFacts(values: IntakeFactsValues): {
	name: string | null;
	birthYear: number | null;
	pronouns: string | null;
	occupation: string | null;
} {
	const orNull = (value: string) => (value === "" ? null : value);
	return {
		name: orNull(values.name),
		birthYear: values.birthYear === "" ? null : Number(values.birthYear),
		pronouns: orNull(values.pronouns),
		occupation: orNull(values.occupation),
	};
}
