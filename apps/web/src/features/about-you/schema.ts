import { z } from "zod";
import { INTAKE_TOPIC_SLUGS } from "@repo/ai/chat/intake-topics";

/**
 * One definition of what a valid note edit looks like, parsed on both sides:
 * the form resolves against it, and the server action re-parses it because a
 * server action is a public endpoint and the client's check is a
 * convenience, not a guarantee.
 *
 * Limits match the ones the chat tools enforce (packages/ai/src/chat/tools.ts)
 * so a note can't be longer for having been typed rather than said.
 */
export const noteSchema = z.object({
	topic: z.string().refine((slug) => INTAKE_TOPIC_SLUGS.includes(slug), "Unknown topic."),
	content: z
		.string()
		.trim()
		.max(1200, "This is longer than this field can hold — try trimming it."),
});

export type NoteValues = z.infer<typeof noteSchema>;
