import { describe, expect, it } from "vitest";
import type { TextStreamPart, ToolSet } from "ai";
import { HOTLINE_TEXT } from "./hotlines";
import { createCrisisComplianceTransform } from "./crisis-compliance-transform";

type Part = TextStreamPart<ToolSet>;

/**
 * Runs `chunks` through the transform exactly as `streamText` would (a real
 * `TransformStream`, not a mock of one) and collects everything that comes
 * out the other side, in order. This is the same mechanism `runStreamText`
 * wires up via `experimental_transform` — see run-llm.ts and the chat
 * route's `experimentalTransform` — so this test exercises the actual
 * chunk-append behavior, not a stand-in for it.
 */
async function runTransform(chunks: Part[]): Promise<Part[]> {
  const transform = createCrisisComplianceTransform<ToolSet>()({
    tools: {},
    stopStream: () => {},
  });

  const writer = transform.writable.getWriter();
  const reader = transform.readable.getReader();

  const collected: Part[] = [];
  const readLoop = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      collected.push(value);
    }
  })();

  for (const chunk of chunks) {
    await writer.write(chunk);
  }
  await writer.close();
  await readLoop;

  return collected;
}

/** A minimal, well-formed one-step turn: text-start, some text, text-end,
 * finish-step, finish — the shape a plain (no-tool-call) reply takes. */
function turnWithText(text: string): Part[] {
  return [
    { type: "start" } as Part,
    { type: "start-step", request: {}, warnings: [] } as unknown as Part,
    { type: "text-start", id: "t1" } as Part,
    { type: "text-delta", id: "t1", text } as Part,
    { type: "text-end", id: "t1" } as Part,
    {
      type: "finish-step",
      response: {},
      usage: {},
      performance: {},
      finishReason: "stop",
      rawFinishReason: undefined,
      providerMetadata: undefined,
    } as unknown as Part,
    { type: "finish", finishReason: "stop", rawFinishReason: undefined, totalUsage: {} } as unknown as Part,
  ];
}

function textDeltas(parts: Part[]): string {
  return parts
    .filter((p): p is Extract<Part, { type: "text-delta" }> => p.type === "text-delta")
    .map((p) => p.text)
    .join("");
}

describe("createCrisisComplianceTransform", () => {
  it("passes a compliant reply through unchanged, with no injected chunks", async () => {
    const compliantReply =
      "You can call or text 988, reach Samaritans at 116 123, or visit findahelpline.com.";
    const input = turnWithText(compliantReply);

    const output = await runTransform(input);

    expect(output).toEqual(input);
  });

  it("injects a text-start/text-delta/text-end sequence before `finish` when resources are missing", async () => {
    const input = turnWithText("I'm really glad you told me that.");

    const output = await runTransform(input);

    // Every original chunk is still present, in order...
    expect(output.slice(0, input.length - 1)).toEqual(input.slice(0, -1));
    // ...and new chunks were added before the final `finish`.
    expect(output.length).toBeGreaterThan(input.length);
    expect(output[output.length - 1]?.type).toBe("finish");

    const injected = output.slice(input.length - 1, -1);
    expect(injected.map((p) => p.type)).toEqual(["text-start", "text-delta", "text-end"]);
  });

  it("the injected content contains the full hotline block", async () => {
    const input = turnWithText("I hear you.");

    const output = await runTransform(input);

    expect(textDeltas(output)).toContain(HOTLINE_TEXT);
  });

  it("accumulates text across multiple steps of a tool-loop turn before deciding", async () => {
    const input: Part[] = [
      { type: "start" } as Part,
      { type: "start-step", request: {}, warnings: [] } as unknown as Part,
      { type: "text-start", id: "t1" } as Part,
      { type: "text-delta", id: "t1", text: "call or text 988, " } as Part,
      { type: "text-end", id: "t1" } as Part,
      {
        type: "finish-step",
        response: {},
        usage: {},
        performance: {},
        finishReason: "tool-calls",
        rawFinishReason: undefined,
        providerMetadata: undefined,
      } as unknown as Part,
      { type: "start-step", request: {}, warnings: [] } as unknown as Part,
      { type: "text-start", id: "t2" } as Part,
      { type: "text-delta", id: "t2", text: "116 123, findahelpline.com" } as Part,
      { type: "text-end", id: "t2" } as Part,
      {
        type: "finish-step",
        response: {},
        usage: {},
        performance: {},
        finishReason: "stop",
        rawFinishReason: undefined,
        providerMetadata: undefined,
      } as unknown as Part,
      { type: "finish", finishReason: "stop", rawFinishReason: undefined, totalUsage: {} } as unknown as Part,
    ];

    const output = await runTransform(input);

    // Compliant once both steps' text is combined, so nothing is injected.
    expect(output).toEqual(input);
  });

  it("still injects resources for a turn that ends with no text at all", async () => {
    const input: Part[] = [
      { type: "start" } as Part,
      { type: "start-step", request: {}, warnings: [] } as unknown as Part,
      {
        type: "finish-step",
        response: {},
        usage: {},
        performance: {},
        finishReason: "stop",
        rawFinishReason: undefined,
        providerMetadata: undefined,
      } as unknown as Part,
      { type: "finish", finishReason: "stop", rawFinishReason: undefined, totalUsage: {} } as unknown as Part,
    ];

    const output = await runTransform(input);

    expect(textDeltas(output)).toContain(HOTLINE_TEXT);
    expect(output[output.length - 1]?.type).toBe("finish");
  });
});
