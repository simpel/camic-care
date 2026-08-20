import { describe, expect, it, vi } from "vitest";

/**
 * Same mocking convention (and the same reason) as `techniques.test.ts`:
 * `sessions.ts` imports the real Prisma singleton and `resolveProfileId` at
 * module load, which would otherwise construct a `PrismaPg` adapter against
 * an unset `DATABASE_URL`. The two functions under test here are pure.
 */
vi.mock("../index", () => ({ prisma: {}, Prisma: {} }));
vi.mock("./profile", () => ({ resolveProfileId: vi.fn() }));
vi.mock("./checkins", () => ({
  averageMoodRating: vi.fn(),
  deriveMoodTrend: vi.fn(),
}));

const { genericSessionOpener, sessionStartPartId } = await import("./sessions");

describe("genericSessionOpener", () => {
  it("opens on the title alone when there's no context to bridge from", () => {
    expect(genericSessionOpener("Sleep grounding practice")).toBe(
      "Let's begin: Sleep grounding practice.",
    );
  });

  it("appends the caller's context as its own sentence", () => {
    expect(
      genericSessionOpener("Sleep grounding practice", "You've been waking at 3am most nights."),
    ).toBe("Let's begin: Sleep grounding practice. You've been waking at 3am most nights.");
  });

  // A session thread sees nothing of the parent conversation, so the opener is
  // the whole bridge — an empty or whitespace-only context has to degrade to
  // the no-context line rather than leaving a dangling space.
  it.each([undefined, null, "", "   "])("ignores an empty context (%j)", (context) => {
    expect(genericSessionOpener("Practice session", context)).toBe("Let's begin: Practice session.");
  });
});

describe("sessionStartPartId", () => {
  // The route persists the main-thread record under this id and returns it to
  // the client, which appends the same part optimistically — so a reload has
  // to land on one row rather than two. That only holds while the id is
  // derived from the session thread, never random.
  it("is stable for a given session thread", () => {
    expect(sessionStartPartId("thread_abc")).toBe(sessionStartPartId("thread_abc"));
  });

  it("distinguishes two sessions", () => {
    expect(sessionStartPartId("thread_abc")).not.toBe(sessionStartPartId("thread_def"));
  });
});
