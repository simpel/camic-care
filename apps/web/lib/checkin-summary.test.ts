import { describe, expect, it } from "vitest";
import { describeSavedCheckin } from "./checkin-summary";

describe("describeSavedCheckin", () => {
	it("names both the note and the tags when both are present", () => {
		expect(describeSavedCheckin({ note: "long day", tags: ["sleep_troubles", "travel_stress"] })).toBe(
			"Saved — with your note, tagged sleep troubles and travel stress.",
		);
	});

	it("de-slugs tags, since they are stored exactly as generated", () => {
		expect(describeSavedCheckin({ note: "", tags: ["family_dynamics"] })).toBe(
			"Saved — tagged family dynamics.",
		);
	});

	it("treats a whitespace-only note as no note", () => {
		expect(describeSavedCheckin({ note: "   \n ", tags: [] })).toBe(
			"Saved — just the score, nothing else added.",
		);
	});

	it("mentions only the note when there are no tags", () => {
		expect(describeSavedCheckin({ note: "long day", tags: [] })).toBe("Saved — with your note.");
	});
});
