import type { UIMessage } from "ai";
import type { SessionTechniqueSummary } from "@repo/db/queries";
import { toast } from "sonner";
import type { SessionOutcome } from "./message-row";

export const SESSION_DEBUG_TOAST_ID = "session-debug-copy";

export type SessionDebugData = {
	threadId?: string | null;
	status?: string;
	isBusy?: boolean;
	awaitingChoice?: boolean;
	pickedChoices?: Map<string, string> | Record<string, string>;
	lastResponseId?: string | null;
	error?: string | null;
	outcome?: SessionOutcome | { techniqueName?: string; outcomeSummary?: string | null } | null;
	technique?:
		| SessionTechniqueSummary
		| {
				slug?: string;
				name?: string;
				school?: string;
				area?: string;
				durationMinutesMin?: number;
				durationMinutesMax?: number;
				effort?: string;
				modality?: string;
		  }
		| null;
	messages: Array<
		UIMessage | { id: string; role: string; parts?: unknown; content?: string; createdAt?: Date | string }
	>;
	url?: string;
	timestamp?: string;
	userAgent?: string;
};

function formatPart(part: unknown): string {
	if (!part || typeof part !== "object") {
		return typeof part === "string" ? part : "";
	}
	const p = part as Record<string, unknown>;
	if (p.type === "text" && typeof p.text === "string") {
		return p.text.trim();
	}
	if (p.type === "reasoning") {
		const reasoningText =
			typeof p.text === "string"
				? p.text
				: typeof p.reasoning === "string"
					? p.reasoning
					: "";
		return reasoningText ? `[Reasoning: ${reasoningText.trim()}]` : "";
	}

	const isTool =
		p.type === "tool-invocation" ||
		p.type === "dynamic-tool" ||
		(typeof p.type === "string" && p.type.startsWith("tool-"));

	if (isTool) {
		const inv =
			p.toolInvocation && typeof p.toolInvocation === "object"
				? (p.toolInvocation as Record<string, unknown>)
				: null;
		const rawName =
			typeof p.toolName === "string"
				? p.toolName
				: typeof inv?.toolName === "string"
					? inv.toolName
					: typeof p.type === "string" && p.type.startsWith("tool-")
						? p.type.slice("tool-".length)
						: "tool";

		const callId =
			typeof p.toolCallId === "string"
				? p.toolCallId
				: typeof inv?.toolCallId === "string"
					? inv.toolCallId
					: typeof p.id === "string"
						? p.id
						: "";

		const state =
			typeof p.state === "string"
				? p.state
				: typeof inv?.state === "string"
					? inv.state
					: "";

		const args =
			p.input !== undefined
				? p.input
				: p.args !== undefined
					? p.args
					: inv?.args;

		const result =
			p.output !== undefined
				? p.output
				: p.result !== undefined
					? p.result
					: inv?.result;

		const error =
			p.errorText !== undefined
				? p.errorText
				: p.error !== undefined
					? p.error
					: inv?.error;

		const lines: string[] = [
			`[Tool: ${rawName}${callId ? ` (${callId})` : ""}${state ? ` [${state}]` : ""}]`,
		];
		if (args !== undefined && args !== null) {
			lines.push(`Input: ${typeof args === "string" ? args : JSON.stringify(args, null, 2)}`);
		}
		if (error !== undefined && error !== null) {
			lines.push(`Error: ${typeof error === "string" ? error : JSON.stringify(error, null, 2)}`);
		} else if (result !== undefined && result !== null) {
			lines.push(`Output: ${typeof result === "string" ? result : JSON.stringify(result, null, 2)}`);
		}
		return lines.join("\n");
	}

	if (typeof p.type === "string" && p.type.startsWith("data-")) {
		return `[Data: ${p.type}]\n${JSON.stringify(p.data ?? p, null, 2)}`;
	}

	return JSON.stringify(p, null, 2);
}

export function formatSessionDebugData(data: SessionDebugData): string {
	const lines: string[] = [];

	lines.push("# Session Debug Data");
	lines.push(`- **Thread ID**: ${data.threadId ?? "None"}`);
	if (data.timestamp) {
		lines.push(`- **Timestamp**: ${data.timestamp}`);
	}
	if (data.url) {
		lines.push(`- **URL**: ${data.url}`);
	}
	if (data.status) {
		const flags: string[] = [];
		if (data.isBusy !== undefined) flags.push(`busy: ${data.isBusy}`);
		if (data.awaitingChoice !== undefined) flags.push(`awaitingChoice: ${data.awaitingChoice}`);
		const flagStr = flags.length > 0 ? ` (${flags.join(", ")})` : "";
		lines.push(`- **Chat Status**: ${data.status}${flagStr}`);
	}
	if (data.technique) {
		const t = data.technique;
		const details: string[] = [];
		if (t.slug) details.push(`slug: ${t.slug}`);
		if (t.school) details.push(`school: ${t.school}`);
		if (t.area) details.push(`area: ${t.area}`);
		const detailStr = details.length > 0 ? ` (${details.join(", ")})` : "";
		lines.push(`- **Technique**: ${t.name ?? t.slug ?? "Unnamed"}${detailStr}`);
	}
	if (data.outcome) {
		const out = data.outcome;
		const summary = "outcomeSummary" in out && out.outcomeSummary ? `: ${out.outcomeSummary}` : "";
		lines.push(`- **Outcome**: Completed${summary}`);
	}
	if (data.error) {
		lines.push(`- **Error**: ${data.error}`);
	}
	if (data.lastResponseId) {
		lines.push(`- **Last Response ID**: ${data.lastResponseId}`);
	}
	lines.push(`- **Total Messages**: ${data.messages.length}`);

	lines.push("\n## Messages Transcript\n");

	if (data.messages.length === 0) {
		lines.push("*(No messages in transcript)*");
	} else {
		data.messages.forEach((msg, idx) => {
			const role = (msg.role ?? "unknown").toUpperCase();
			const id = msg.id ? ` [id: ${msg.id}]` : "";
			lines.push(`### ${idx + 1}. ${role}${id}`);

			let formattedContent = "";
			if ("parts" in msg && Array.isArray(msg.parts)) {
				formattedContent = msg.parts.map(formatPart).filter(Boolean).join("\n\n");
			} else if ("content" in msg && typeof msg.content === "string") {
				formattedContent = msg.content;
			}
			lines.push(formattedContent || "*(empty)*");
			lines.push("");
		});
	}

	lines.push("\n---\n");
	lines.push("## Raw Session Data (JSON)\n");
	lines.push("```json");
	const serializableData = {
		...data,
		pickedChoices:
			data.pickedChoices instanceof Map
				? Object.fromEntries(data.pickedChoices)
				: data.pickedChoices,
	};
	lines.push(JSON.stringify(serializableData, null, 2));
	lines.push("```");

	return lines.join("\n");
}

export async function copySessionDebugToClipboard(data: SessionDebugData): Promise<boolean> {
	try {
		const text = formatSessionDebugData(data);
		if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
			toast.success("Session debug data copied to clipboard", { id: SESSION_DEBUG_TOAST_ID });
			return true;
		}
		throw new Error("Clipboard API unavailable");
	} catch (err) {
		console.error("Failed to copy session debug data:", err);
		toast.error("Failed to copy debug data", { id: SESSION_DEBUG_TOAST_ID });
		return false;
	}
}
