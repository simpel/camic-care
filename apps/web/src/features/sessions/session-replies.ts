import type { UIMessage } from "ai";

/** What a tap sends as the person's next message. Read back from the stored
 * conversation to draw what was answered, so the words are fixed here. */
export const DECLINED_RATING = "I'd rather not put a number on it.";
const FINISHED_EXERCISE = "I've finished the exercise.";

export function exerciseReply(summary: string): string {
	return `${FINISHED_EXERCISE} ${summary}`;
}

export function isExerciseReply(text: string | undefined): boolean {
	return text?.startsWith(FINISHED_EXERCISE) ?? false;
}

/** The 0-10 someone tapped, or null for anything else they said. */
export function ratingFromReply(text: string | undefined): number | null {
	const match = /^(\d{1,2})$/.exec(text?.trim() ?? "");
	const value = match ? Number(match[1]) : null;
	return value !== null && value <= 10 ? value : null;
}

/** The distress scale a message shows, if it shows one. */
export function ratingPhaseIn(message: UIMessage): "pre" | "post" | null {
	for (const part of message.parts) {
		if (part.type !== "tool-distress_rating") continue;
		const output = (part as { output?: { phase?: unknown } }).output;
		if (output?.phase === "pre" || output?.phase === "post") return output.phase;
	}
	return null;
}

/** Whether the closing scale has been put to them and they have replied to it
 * in any way, so ending the session shouldn't ask again. */
export function closingRatingAnswered(
	messages: UIMessage[],
	replies: ReadonlyMap<string, string>
): boolean {
	return messages.some((m) => ratingPhaseIn(m) === "post" && replies.has(m.id));
}
