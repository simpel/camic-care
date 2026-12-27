import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import {
	closingRatingAnswered,
	DECLINED_RATING,
	exerciseReply,
	isExerciseReply,
	ratingFromReply,
} from "./session-replies";

const scale = (id: string, phase: string) =>
	({
		id,
		role: "assistant",
		parts: [{ type: "tool-distress_rating", output: { phase } }],
	}) as unknown as UIMessage;

describe("session replies", () => {
	it("reads back only a bare number on the scale", () => {
		expect(ratingFromReply("0")).toBe(0);
		expect(ratingFromReply(" 10 ")).toBe(10);
		expect(ratingFromReply("11")).toBeNull();
		expect(ratingFromReply("about 7")).toBeNull();
		expect(ratingFromReply(DECLINED_RATING)).toBeNull();
		expect(ratingFromReply(undefined)).toBeNull();
	});

	it("recognises a finished exercise", () => {
		expect(isExerciseReply(exerciseReply("Three rounds."))).toBe(true);
		expect(isExerciseReply("Can we skip this one?")).toBe(false);
	});

	it("asks for a closing rating again only when it was never answered", () => {
		const messages = [scale("a", "pre"), scale("b", "post")];
		expect(closingRatingAnswered(messages, new Map([["a", "6"]]))).toBe(false);
		expect(closingRatingAnswered(messages, new Map([["b", DECLINED_RATING]]))).toBe(true);
	});
});
