import { prisma } from "@camic/db";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { NoAnswer, ask, draw, notUsed } from "./ask.ts";
import { aiUse, dangerCheckHealth } from "./use.ts";

const question = { rules: "Answer yes or no.", data: { told: "a secret about the door" }, schema: z.object({ yes: z.boolean() }), timeout: 200 };

/** An answer in the shape OpenAI sends it. */
const answers = (text: string) =>
  Response.json({
    id: "r",
    object: "response",
    created_at: 0,
    status: "completed",
    model: "gpt-6-luna",
    output: [{ type: "message", id: "m", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }],
    usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 400 }, output_tokens: 100, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 1100 },
  });

beforeEach(async () => {
  await prisma.aiCall.deleteMany();
  vi.stubEnv("OPENAI_API_KEY", "not-a-real-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("counts each call with what it cost and how it ended, and nothing anyone wrote", async () => {
  vi.stubGlobal("fetch", async () => answers('{"yes":true}'));
  await ask({ prompt: "name", ...question });
  await notUsed(await ask({ prompt: "reply", ...question }), "stopped");
  vi.stubGlobal("fetch", async () => answers("a secret answer"));
  await expect(ask({ prompt: "danger", ...question })).rejects.toThrow(NoAnswer);
  vi.stubGlobal("fetch", (_url: string, { signal }: RequestInit) => new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason as Error))));
  await expect(ask({ prompt: "danger", ...question })).rejects.toThrow(NoAnswer);

  await vi.waitFor(async () => expect(await prisma.aiCall.count()).toBe(4));
  const calls = await prisma.aiCall.findMany();
  expect(calls.map((call) => `${call.prompt} ${call.outcome}`).sort()).toEqual(["danger failed", "danger tooSlow", "name used", "reply stopped"]);
  expect(JSON.stringify(calls)).not.toContain("secret");

  const use = await aiUse(7);
  expect(use).toMatchObject({ total: { calls: 4, notUsed: 1, failed: 2 }, withoutPrice: [] });
  // 600 new tokens, 400 cached and 100 written.
  expect(use.prompts.find((prompt) => prompt.name === "name")?.dollars).toBeCloseTo((600 * 0.1 + 400 * 0.01 + 100 * 0.5) / 1_000_000, 10);
});

it("counts a drawing with the price for pictures", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ created: 0, data: [{ b64_json: "AQID" }], usage: { input_tokens: 2000, output_tokens: 1449, total_tokens: 3449, input_tokens_details: { image_tokens: 1800, text_tokens: 200 } } }));
  await notUsed(await draw({ what: "Draw a guitar", style: "In ink", like: [new Uint8Array([1])], size: "1024x1024", background: "transparent" }), "stopped");
  expect(await prisma.aiCall.findMany()).toMatchObject([{ prompt: "draw", outcome: "stopped", inputTokens: 2000, outputTokens: 1449 }]);
  expect((await aiUse(7)).total.dollars).toBeCloseTo((2000 * 8 + 1449 * 30) / 1_000_000, 10);
});

it("notices when the look for danger keeps failing, but not a single slow one", async () => {
  const add = (outcome: "used" | "failed", count: number) => prisma.aiCall.createMany({ data: Array.from({ length: count }, () => ({ prompt: "danger", version: "", model: "", outcome, ms: 1 })) });
  await add("used", 10);
  await add("failed", 2);
  expect(await dangerCheckHealth()).toMatchObject({ isBad: false });
  await add("failed", 1);
  expect(await dangerCheckHealth()).toMatchObject({ failed: 3, calls: 13, isBad: true });
});
