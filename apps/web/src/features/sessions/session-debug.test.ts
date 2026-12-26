import { describe, it, expect, vi, beforeEach } from "vitest";
import {
	formatSessionDebugData,
	copySessionDebugToClipboard,
	SESSION_DEBUG_TOAST_ID,
	type SessionDebugData,
} from "./session-debug";
import { toast } from "sonner";

vi.mock("sonner", () => ({
	toast: {
		success: vi.fn(),
		error: vi.fn(),
	},
}));

describe("session-debug", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("formats basic session debug data with thread ID at the top", () => {
		const data: SessionDebugData = {
			threadId: "test-thread-123",
			status: "ready",
			messages: [],
		};

		const formatted = formatSessionDebugData(data);
		expect(formatted).toContain("# Session Debug Data");
		expect(formatted).toContain("- **Thread ID**: test-thread-123");
		expect(formatted).toContain("- **Chat Status**: ready");
		expect(formatted).toContain("*(No messages in transcript)*");
		expect(formatted).toContain("## Raw Session Data (JSON)");

		// Verify JSON block is parseable
		const jsonMatch = formatted.match(/```json\n([\s\S]*?)\n```/);
		expect(jsonMatch).not.toBeNull();
		const jsonString = jsonMatch?.[1] ?? "{}";
		const parsed = JSON.parse(jsonString);
		expect(parsed.threadId).toBe("test-thread-123");
	});

	it("formats messages including text, reasoning, and tool calls with arguments and results", () => {
		const data: SessionDebugData = {
			threadId: "thread-xyz",
			status: "streaming",
			isBusy: true,
			awaitingChoice: false,
			technique: {
				slug: "box-breathing",
				name: "Box Breathing",
				school: "CBT",
				area: "Anxiety",
			},
			outcome: {
				techniqueName: "Box Breathing",
				outcomeSummary: "Helped reduce stress",
			},
			messages: [
				{
					id: "msg-1",
					role: "assistant",
					parts: [
						{ type: "reasoning", text: "Evaluating user stress level." },
						{ type: "text", text: "Welcome to box breathing." },
					],
				},
				{
					id: "msg-2",
					role: "user",
					parts: [{ type: "text", text: "I'm feeling anxious." }],
				},
				{
					id: "msg-3",
					role: "assistant",
					parts: [
						{
							type: "tool-distress_rating",
							toolName: "distress_rating",
							toolCallId: "call_abc123",
							state: "output-available",
							input: { rating: 7 },
							output: { recorded: true },
						},
					],
				},
			],
		};

		const formatted = formatSessionDebugData(data);
		expect(formatted).toContain("- **Thread ID**: thread-xyz");
		expect(formatted).toContain("- **Technique**: Box Breathing (slug: box-breathing, school: CBT, area: Anxiety)");
		expect(formatted).toContain("- **Outcome**: Completed: Helped reduce stress");
		expect(formatted).toContain("### 1. ASSISTANT [id: msg-1]");
		expect(formatted).toContain("[Reasoning: Evaluating user stress level.]");
		expect(formatted).toContain("Welcome to box breathing.");
		expect(formatted).toContain("### 2. USER [id: msg-2]");
		expect(formatted).toContain("I'm feeling anxious.");
		expect(formatted).toContain("### 3. ASSISTANT [id: msg-3]");
		expect(formatted).toContain("[Tool: distress_rating (call_abc123) [output-available]]");
		expect(formatted).toContain('Input: {\n  "rating": 7\n}');
		expect(formatted).toContain('Output: {\n  "recorded": true\n}');
	});

	it("formats tool error state when present", () => {
		const data: SessionDebugData = {
			threadId: "thread-err",
			messages: [
				{
					id: "msg-err",
					role: "assistant",
					parts: [
						{
							type: "dynamic-tool",
							toolName: "exercise_step",
							toolCallId: "call_err",
							state: "output-error",
							input: { step: 2 },
							errorText: "Failed to fetch exercise instructions",
						},
					],
				},
			],
		};

		const formatted = formatSessionDebugData(data);
		expect(formatted).toContain("[Tool: exercise_step (call_err) [output-error]]");
		expect(formatted).toContain("Error: Failed to fetch exercise instructions");
	});

	it("copies to clipboard and fires a toast notification", async () => {
		const writeTextMock = vi.fn().mockResolvedValue(undefined);
		Object.assign(navigator, {
			clipboard: {
				writeText: writeTextMock,
			},
		});

		const data: SessionDebugData = {
			threadId: "thread-clipboard-test",
			messages: [],
		};

		const success = await copySessionDebugToClipboard(data);
		expect(success).toBe(true);
		expect(writeTextMock).toHaveBeenCalledOnce();
		expect(String(writeTextMock.mock.calls[0]?.[0])).toContain("thread-clipboard-test");
		expect(toast.success).toHaveBeenCalledWith(
			"Session debug data copied to clipboard",
			{ id: SESSION_DEBUG_TOAST_ID }
		);
	});

	it("handles clipboard failure with error toast", async () => {
		const writeTextMock = vi.fn().mockRejectedValue(new Error("Permission denied"));
		Object.assign(navigator, {
			clipboard: {
				writeText: writeTextMock,
			},
		});

		const data: SessionDebugData = {
			threadId: "thread-err",
			messages: [],
		};

		const success = await copySessionDebugToClipboard(data);
		expect(success).toBe(false);
		expect(toast.error).toHaveBeenCalledWith(
			"Failed to copy debug data",
			{ id: SESSION_DEBUG_TOAST_ID }
		);
	});
});
