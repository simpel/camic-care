import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { SESSION_KICKOFF_MESSAGE, isSessionKickoff } from "./session-kickoff";

/**
 * The kickoff turn is the one message in a session nobody wrote, and the only
 * thing keeping it off screen after a reload is this text match (metadata
 * isn't persisted — see the module's doc comment). A drift between what's
 * sent and what's matched shows up as a user bubble in every session that was
 * ever opened, so it's worth pinning down.
 */
function userMessage(text: string): UIMessage {
	return { id: "m1", role: "user", parts: [{ type: "text", text }] };
}

describe("isSessionKickoff", () => {
	it("matches the message the app actually sends", () => {
		expect(isSessionKickoff(userMessage(SESSION_KICKOFF_MESSAGE))).toBe(true);
	});

	it("matches it through the whitespace a transport round trip can add", () => {
		expect(isSessionKickoff(userMessage(`  ${SESSION_KICKOFF_MESSAGE}\n`))).toBe(true);
	});

	it("leaves anything the user might actually have typed alone", () => {
		expect(isSessionKickoff(userMessage("Let's begin with the thing at work."))).toBe(false);
		expect(isSessionKickoff(userMessage(""))).toBe(false);
	});

	it("never hides an assistant turn, whatever it says", () => {
		expect(
			isSessionKickoff({
				id: "m2",
				role: "assistant",
				parts: [{ type: "text", text: SESSION_KICKOFF_MESSAGE }],
			}),
		).toBe(false);
	});

	it("leaves a multi-part message alone — the kickoff is one text part and nothing else", () => {
		expect(
			isSessionKickoff({
				id: "m3",
				role: "user",
				parts: [
					{ type: "text", text: SESSION_KICKOFF_MESSAGE },
					{ type: "text", text: "and here's what happened" },
				],
			}),
		).toBe(false);
	});
});
