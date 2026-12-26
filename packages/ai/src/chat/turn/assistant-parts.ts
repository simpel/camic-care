import type { UIMessage } from "ai";
import { verifyCrisisReply } from "../../safety";

type Part = Record<string, unknown>;

/** The plain text of a live message, which carries typed `parts` rather than a
 * stored JSON blob. */
export function textFromUiMessage(message: UIMessage): string {
  return message.parts
    .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("");
}

/**
 * The stored form of an assistant turn, from `streamText`'s aggregated content,
 * which interleaves text with tool calls and their results across every step.
 */
export function buildAssistantParts(content: readonly { type: string; [key: string]: unknown }[]): Part[] {
  const parts: Part[] = [];
  const indexByCallId = new Map<string, number>();

  for (const item of content) {
    if (item.type === "text" && typeof item.text === "string") {
      parts.push({ type: "text", text: item.text });
      continue;
    }

    const toolCallId = item.toolCallId as string;
    const base = { type: `tool-${item.toolName as string}`, toolCallId, input: item.input };

    if (item.type === "tool-call") {
      indexByCallId.set(toolCallId, parts.push({ ...base, state: "input-available" }) - 1);
      continue;
    }

    if (item.type === "tool-result" || item.type === "tool-error") {
      const settled =
        item.type === "tool-result"
          ? { ...base, state: "output-available", output: item.output }
          : // A fixed marker, never the error itself: a stored part is shown on
            // screen and read back into the next turn, and the real error is in
            // the server logs.
            { ...base, state: "output-error", errorText: "tool_failed" };
      const index = indexByCallId.get(toolCallId);
      if (index === undefined) parts.push(settled);
      else parts[index] = settled;
    }
  }

  return parts;
}

/**
 * Makes sure a stored crisis turn carries the hotlines, whether or not the
 * stream transform (`createCrisisComplianceTransform`) already added them.
 * Independent of it on purpose: this checks what is about to be saved.
 *
 * Always a text part of its own. The reply may be a UI program, and text
 * appended to one would be lost inside it.
 *
 * Returns whether it had to add them, i.e. whether the model ignored the
 * crisis directive.
 */
export function ensureCrisisResources(parts: Part[]): boolean {
  const text = parts
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text as string)
    .join("")
    .trim();
  const checked = verifyCrisisReply(text);
  if (checked.compliant) return false;
  parts.push({ type: "text", text: checked.text.slice(text.length).trimStart() });
  return true;
}
