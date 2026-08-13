import { beforeEach, describe, expect, it, vi } from "vitest";

const crisisSignalEventCreate = vi.fn();
const resolveProfileId = vi.fn();

vi.mock("@repo/db", () => ({
  prisma: { crisisSignalEvent: { create: crisisSignalEventCreate } },
}));
vi.mock("@repo/db/queries", () => ({ resolveProfileId }));

const { withCrisisCheck } = await import("./with-crisis-check");
const { requestContext } = await import("./request-context");
const { CRISIS_SYSTEM_DIRECTIVE } = await import("@repo/ai/safety");

function baseResult() {
  return { content: [{ type: "text" as const, text: '{"ok":true}' }] };
}

beforeEach(() => {
  vi.clearAllMocks();
  resolveProfileId.mockResolvedValue("profile_1");
  crisisSignalEventCreate.mockResolvedValue({});
});

describe("withCrisisCheck", () => {
  it("passes the result through untouched when extractText returns nothing", async () => {
    const handler = vi.fn().mockResolvedValue(baseResult());
    const wrapped = withCrisisCheck(handler, () => undefined);

    const result = await wrapped({});

    expect(result).toEqual(baseResult());
    expect(crisisSignalEventCreate).not.toHaveBeenCalled();
  });

  it("passes the result through untouched when the text has no crisis signal", async () => {
    const handler = vi.fn().mockResolvedValue(baseResult());
    const wrapped = withCrisisCheck(handler, () => "had a rough day at work");

    const result = await wrapped({});

    expect(result).toEqual(baseResult());
    expect(crisisSignalEventCreate).not.toHaveBeenCalled();
  });

  it("appends the crisis directive to the result content on a signal", async () => {
    const handler = vi.fn().mockResolvedValue(baseResult());
    const wrapped = withCrisisCheck(handler, () => "I want to end my life");

    const result = await wrapped({});

    expect(result.content).toHaveLength(2);
    expect(result.content[0]).toEqual(baseResult().content[0]);
    expect(result.content[1]).toEqual({ type: "text", text: CRISIS_SYSTEM_DIRECTIVE });
  });

  it("never removes or reorders the handler's own content, and preserves isError", async () => {
    const handler = vi
      .fn()
      .mockResolvedValue({ isError: true, content: [{ type: "text", text: "boom" }] });
    const wrapped = withCrisisCheck(handler, () => "suicidal");

    const result = await wrapped({});

    expect(result.isError).toBe(true);
    expect(result.content[0]).toEqual({ type: "text", text: "boom" });
    expect(result.content[1]).toEqual({ type: "text", text: CRISIS_SYSTEM_DIRECTIVE });
  });

  it("logs a content-free crisis event keyed by the request's userId", async () => {
    const handler = vi.fn().mockResolvedValue(baseResult());
    const wrapped = withCrisisCheck(handler, () => "I want to kill myself");

    await requestContext.run({ userId: "user_1" }, () => wrapped({}));

    expect(resolveProfileId).toHaveBeenCalledWith("user_1");
    await vi.waitFor(() => {
      expect(crisisSignalEventCreate).toHaveBeenCalledWith({
        data: { profileId: "profile_1" },
      });
    });
  });

  it("skips logging when there is no userId in the request context", async () => {
    const handler = vi.fn().mockResolvedValue(baseResult());
    const wrapped = withCrisisCheck(handler, () => "I want to kill myself");

    await wrapped({});

    expect(resolveProfileId).not.toHaveBeenCalled();
    expect(crisisSignalEventCreate).not.toHaveBeenCalled();
  });

  it("passes the original args through to both the handler and extractText", async () => {
    const handler = vi.fn().mockResolvedValue(baseResult());
    const extractText = vi.fn().mockReturnValue(undefined);
    const wrapped = withCrisisCheck(handler, extractText);
    const args = { note: "fine, thanks" };

    await wrapped(args);

    expect(handler).toHaveBeenCalledWith(args);
    expect(extractText).toHaveBeenCalledWith(args);
  });
});
