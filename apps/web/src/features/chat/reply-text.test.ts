import { describe, expect, it } from "vitest";
import { replyToDraw } from "./reply-text";

describe("replyToDraw", () => {
	it("holds back the start of a program while it streams", () => {
		expect(replyToDraw("root = Re", true)).toEqual({ prose: "", program: null });
		expect(replyToDraw("```openui", true)).toEqual({ prose: "", program: null });
		expect(replyToDraw("One moment.\nroot", true)).toEqual({ prose: "One moment.", program: null });
	});

	it("shows ordinary prose as it arrives", () => {
		expect(replyToDraw("Rough week, then.", true).prose).toBe("Rough week, then.");
	});

	it("hands a program to the renderer", () => {
		const program = 'root = Reply([Text("Hi.")])';
		expect(replyToDraw(program, false)).toEqual({ prose: "", program });
	});

	it("falls back to the words when a finished program can't be drawn", () => {
		const { prose, program } = replyToDraw('root = Reply([Txt("Still here.")])', false);
		expect(program).toBeNull();
		expect(prose).toContain("Still here.");
	});
});
