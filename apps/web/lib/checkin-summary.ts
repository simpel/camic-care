import { formatTagPhrase } from "@repo/db/constants";

const LIST = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/**
 * One sentence describing what a check-in now holds, shown as the result of
 * a save on both check-in surfaces (the /you widget and the /you/check-in/[id]
 * form) in place of a bare "Saved" label.
 *
 * Deliberately a templated string builder and not generated copy: nothing on
 * the check-in path calls a model, and that is a rule rather than an
 * optimization — see docs/decisions/checkin-vs-session.md. It names the tags
 * rather than counting them, since "tagged sleep troubles and travel stress"
 * is the confirmation someone actually wants to read back.
 *
 * The score is deliberately left out: both callers render it immediately
 * above this sentence, so repeating it here would only make the line longer.
 */
export function describeSavedCheckin({ note, tags }: { note: string; tags: string[] }): string {
	const extras: string[] = [];
	if (note.trim().length > 0) extras.push("with your note");
	if (tags.length > 0) extras.push(`tagged ${LIST.format(tags.map(formatTagPhrase))}`);
	if (extras.length === 0) extras.push("just the score, nothing else added");

	return `Saved — ${extras.join(", ")}.`;
}
