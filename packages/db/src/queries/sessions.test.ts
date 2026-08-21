import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Same mocking convention (and the same reason) as `techniques.test.ts`:
 * `sessions.ts` imports the real Prisma singleton and `resolveProfileId` at
 * module load, which would otherwise construct a `PrismaPg` adapter against
 * an unset `DATABASE_URL`. Most functions under test here are pure; the two
 * context-brief ones are asserted against the mocked client below, since
 * what matters about them is the *shape of the query* (the ownership and
 * set-if-null guards), not what a database would return.
 */
const prismaMock = {
  chatThread: {
    updateMany: vi.fn(),
    findFirst: vi.fn(),
  },
  chatMessage: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  profile: {
    findUnique: vi.fn(),
  },
};

vi.mock("../index", () => ({ prisma: prismaMock, Prisma: {} }));
vi.mock("./profile", () => ({ resolveProfileId: vi.fn() }));
vi.mock("./checkins", () => ({
  averageMoodRating: vi.fn(),
  deriveMoodTrend: vi.fn(),
}));

const { resolveProfileId } = await import("./profile");
const {
  genericSessionOpener,
  sessionStartPartId,
  attachSessionContextBrief,
  getMainThreadTopicWindow,
} = await import("./sessions");

const PROFILE_ID = "profile_1";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(resolveProfileId).mockResolvedValue(PROFILE_ID);
});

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

describe("attachSessionContextBrief", () => {
  const input = {
    threadId: "thread_abc",
    brief: "Working on: sleep.",
    origin: "conversation" as const,
    topicAt: new Date("2026-08-20T10:00:00Z"),
  };

  // The brief is a snapshot of what the main thread was about when the
  // session opened. A resumed session has to keep the one it opened with, and
  // two racing `after()` callbacks must not produce a last-writer-wins
  // overwrite — both of which are the `contextBrief: null` guard, not
  // application-side checking.
  it("only writes a brief onto this profile's session thread that has none", async () => {
    prismaMock.chatThread.updateMany.mockResolvedValue({ count: 1 });

    await expect(attachSessionContextBrief("user_1", input)).resolves.toBe(true);

    expect(prismaMock.chatThread.updateMany).toHaveBeenCalledWith({
      where: {
        id: "thread_abc",
        profileId: PROFILE_ID,
        kind: "session",
        contextBrief: null,
      },
      data: {
        contextBrief: "Working on: sleep.",
        contextBriefOrigin: "conversation",
        contextBriefTopicAt: input.topicAt,
      },
    });
  });

  // A brief that was already there, or a thread belonging to someone else,
  // both come back as zero rows updated — a normal outcome for a
  // fire-and-forget background write, not something to throw over.
  it("reports a no-op rather than throwing when nothing matched", async () => {
    prismaMock.chatThread.updateMany.mockResolvedValue({ count: 0 });
    await expect(attachSessionContextBrief("user_1", input)).resolves.toBe(false);
  });
});

describe("getMainThreadTopicWindow", () => {
  const THREAD = { id: "thread_main" };

  function messagesReturn(rows: { role: string; parts: unknown; createdAt: Date }[]) {
    // The read is `orderBy: createdAt desc`, so a stub has to hand rows back
    // newest-first for the reversal under test to mean anything.
    prismaMock.chatMessage.findMany.mockResolvedValue(rows);
  }

  it("scopes the window to the latest topic boundary and returns it oldest-first", async () => {
    prismaMock.profile.findUnique.mockResolvedValue({ mainThreadId: THREAD.id });
    prismaMock.chatThread.findFirst.mockResolvedValue(THREAD);
    const boundaryAt = new Date("2026-08-20T09:00:00Z");
    prismaMock.chatMessage.findFirst.mockResolvedValue({ id: "m_boundary", createdAt: boundaryAt });

    const newest = new Date("2026-08-20T11:00:00Z");
    const older = new Date("2026-08-20T10:00:00Z");
    messagesReturn([
      { role: "user", parts: [{ type: "text", text: "newest" }], createdAt: newest },
      { role: "assistant", parts: [{ type: "text", text: "older" }], createdAt: older },
    ]);

    const window = await getMainThreadTopicWindow("user_1");

    expect(prismaMock.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { threadId: THREAD.id, createdAt: { gte: boundaryAt } },
        orderBy: { createdAt: "desc" },
      }),
    );
    // Chronological for a transcript, and `topicAt` is the newest message —
    // the topic's age, which is what frames the brief later.
    expect(window?.messages.map((m) => m.createdAt)).toEqual([older, newest]);
    expect(window?.topicAt).toEqual(newest);
  });

  it("reads the whole thread when no boundary has been marked yet", async () => {
    prismaMock.profile.findUnique.mockResolvedValue({ mainThreadId: THREAD.id });
    prismaMock.chatThread.findFirst.mockResolvedValue(THREAD);
    prismaMock.chatMessage.findFirst.mockResolvedValue(null);
    messagesReturn([
      { role: "user", parts: [], createdAt: new Date("2026-08-20T11:00:00Z") },
    ]);

    await getMainThreadTopicWindow("user_1");

    expect(prismaMock.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { threadId: THREAD.id } }),
    );
  });

  // Both are the "nothing to carry over" case a brand-new account hits when
  // it clicks straight into a session. Null here is what stops a context
  // block being injected at all — an empty one would tell the model there's
  // background it can't see.
  it("returns null when the profile has no main thread", async () => {
    prismaMock.profile.findUnique.mockResolvedValue({ mainThreadId: null });
    prismaMock.chatThread.findFirst.mockResolvedValue(null);
    await expect(getMainThreadTopicWindow("user_1")).resolves.toBeNull();
  });

  it("returns null when the thread has no messages", async () => {
    prismaMock.profile.findUnique.mockResolvedValue({ mainThreadId: THREAD.id });
    prismaMock.chatThread.findFirst.mockResolvedValue(THREAD);
    prismaMock.chatMessage.findFirst.mockResolvedValue(null);
    messagesReturn([]);
    await expect(getMainThreadTopicWindow("user_1")).resolves.toBeNull();
  });
});
