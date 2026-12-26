import { renderToStaticMarkup } from "react-dom/server";
import { Renderer } from "@openuidev/react-lang";
import { describe, expect, it, vi } from "vitest";
import { REPLY_COMPONENTS, writeReply } from "@repo/ai/chat/openui";
import { ReplyProvider } from "./reply-context";
import { REPLY_RENDERERS, replyLibrary } from "./reply-library";

vi.mock("@/src/actions/goals", () => ({ deleteGoalAction: vi.fn() }));

function draw(program: string, reply?: string) {
	return renderToStaticMarkup(
		<ReplyProvider
			value={{ live: reply === undefined, reply, send: vi.fn(), startSession: vi.fn(), starting: null }}
		>
			<Renderer response={program} library={replyLibrary} />
		</ReplyProvider>
	);
}

describe("the reply library", () => {
	it("draws every component the assistant is told about", () => {
		expect(Object.keys(REPLY_RENDERERS).sort()).toEqual(Object.keys(REPLY_COMPONENTS).sort());
	});

	it("draws a reply in order", () => {
		const html = draw(
			writeReply([
				{ component: "Text", args: ["Rough week, then."] },
				{ component: "Choices", args: [["Yes", "Not really"]] },
			])
		);
		expect(html.indexOf("Rough week")).toBeGreaterThan(-1);
		expect(html.indexOf("Not really")).toBeGreaterThan(html.indexOf("Rough week"));
	});

	it("marks the answer that was picked", () => {
		const program = writeReply([
			{ component: "Text", args: ["Better?"] },
			{ component: "Choices", args: [["Yes", "Not really"]] },
		]);
		expect(draw(program, "Not really")).toContain('aria-pressed="true"');
		expect(draw(program, "Hard to say")).not.toContain('aria-pressed="true"');
	});

	it("reads a saved check-in back off the conversation", () => {
		const program = writeReply([{ component: "MoodCheckin", args: ["Where are you at?"] }]);
		expect(draw(program, "I'm at 6 out of 10.").match(/aria-pressed="true"/g)).toHaveLength(1);
	});

	it("draws a placeholder for data it has yet to load", () => {
		expect(draw(writeReply([{ component: "MoodTrend", args: [30] }]))).toContain("Loading");
	});
});
