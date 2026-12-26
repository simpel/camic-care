import { componentsIn, replyToPlainText, splitReply } from "@repo/ai/chat/openui";

const PROGRAM_OPENING = "root = Reply([";

/**
 * What to draw for a text part: words, a program for the renderer, or both.
 *
 * While it streams, the first characters of a program look like prose, so a
 * last line that could still become one is held back. Once finished, a program
 * the renderer would draw nothing from falls back to its words.
 */
export function replyToDraw(
	text: string,
	streaming: boolean
): { prose: string; program: string | null } {
	const { prose, program } = splitReply(text);
	if (program !== null) {
		return streaming || componentsIn(text).length > 1
			? { prose, program }
			: { prose: replyToPlainText(text), program: null };
	}
	if (!streaming) return { prose, program };
	const lineStart = prose.lastIndexOf("\n") + 1;
	const lastLine = prose.slice(lineStart).trim();
	const mayBecomeProgram = PROGRAM_OPENING.startsWith(lastLine) || lastLine.startsWith("```");
	return { prose: mayBecomeProgram ? prose.slice(0, lineStart).trimEnd() : prose, program };
}
