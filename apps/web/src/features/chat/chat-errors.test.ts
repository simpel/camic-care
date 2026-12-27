import { describe, expect, it } from "vitest";
import {
  CHAT_ERROR_CODES,
  chatError,
  parseChatErrorBody,
  type ChatErrorCode,
} from "./chat-errors";

/**
 * The rule under test is a containment one, not a formatting one: nothing the
 * server (or a proxy, or a gateway timeout page) writes into a response body
 * may reach the screen. `useChat` hands that body over as `error.message`, so
 * the only defence is that the banner resolves copy from the table here and
 * treats an unrecognized code as no code at all.
 *
 * The regression that prompted this: a broken stream rendered the AI SDK's
 * default `onError` string, "An error occurred." — a sentence that names
 * nothing and offers no next step.
 */
describe("chatError", () => {
  it("gives every code a sentence, not a code", () => {
    for (const code of CHAT_ERROR_CODES) {
      const { message } = chatError(code);
      expect(message).not.toContain(code);
      expect(message).toMatch(/[.!?]$/);
      expect(message).not.toBe("An error occurred.");
    }
  });

  it("only offers a retry where resending can work", () => {
    // The signed-out and already-sent cases each tell the user to refresh
    // instead; a "Try again" button beside that copy contradicts it.
    expect(chatError("server_error").retryable).toBe(true);
    expect(chatError("turn_failed").retryable).toBe(true);
    expect(chatError("unauthorized").retryable).toBe(false);
    expect(chatError("duplicate").retryable).toBe(false);
    expect(chatError("not_found").retryable).toBe(false);
    expect(chatError("bad_request").retryable).toBe(false);
  });

  it("falls back rather than echoing anything it does not recognize", () => {
    const fallback = chatError(undefined);
    expect(fallback.retryable).toBe(true);

    for (const leak of [
      "Invalid `prisma.chatMessage.create()` invocation at /var/task/…",
      "connect ECONNREFUSED 10.0.0.4:5432",
      "AI_APICallError: 401 from camic.openai.azure.com",
      "<html><head><title>504 Gateway Time-out</title>",
      "",
    ]) {
      expect(chatError(leak)).toEqual(fallback);
    }
  });
});

describe("parseChatErrorBody", () => {
  it("reads the code out of an /api/chat failure body", () => {
    expect(parseChatErrorBody(JSON.stringify({ error: "unauthorized" })).code).toBe("unauthorized");
  });

  it("keeps the body so the 402's upgrade card can read its fields", () => {
    const { code, body } = parseChatErrorBody(
      JSON.stringify({ error: "usage_limit", periodEnd: "2026-09-01", currentPlanCredits: 500 }),
    );
    expect(code).toBe("usage_limit");
    expect(body).toMatchObject({ periodEnd: "2026-09-01", currentPlanCredits: 500 });
  });

  it("reports no code for anything that is not a JSON object", () => {
    // A dropped connection, a proxy's error page, a plain-text 500 — each
    // arrives here as `error.message` and must not be mistaken for a code.
    for (const raw of ["Failed to fetch", "", "[1,2,3]", '"unauthorized"', "{oops"]) {
      expect(parseChatErrorBody(raw).code).toBeUndefined();
    }
  });

  it("ignores a non-string error field", () => {
    expect(parseChatErrorBody(JSON.stringify({ error: { code: "unauthorized" } })).code).toBeUndefined();
  });
});

describe("the route's masked stream error", () => {
  it("round-trips the code /api/chat's onError sends for a broken stream", () => {
    // `toUIMessageStreamResponse({ onError })` in app/api/chat/route.ts is the
    // only thing standing between a raw provider error and the banner, and it
    // ships a code rather than a sentence. This is the seam where the two
    // halves have to agree.
    const onWire = JSON.stringify({ error: "turn_failed" satisfies ChatErrorCode });
    const { code } = parseChatErrorBody(onWire);
    expect(chatError(code)).toEqual(chatError("turn_failed"));
    expect(chatError(code).message).not.toBe(chatError(undefined).message);
  });
});
