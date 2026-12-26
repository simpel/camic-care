import { beforeEach, describe, expect, it, vi } from "vitest";

/** Same mocking convention, and reason, as `sessions.test.ts`. What matters
 * here is the control flow around the database's own guards. */
class KnownRequestError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
const prismaMock = {
  practiceSession: { findFirst: vi.fn(), updateMany: vi.fn() },
  $transaction: vi.fn(),
};
vi.mock("../index", () => ({
  prisma: prismaMock,
  Prisma: { PrismaClientKnownRequestError: KnownRequestError },
}));
vi.mock("./profile", () => ({ resolveProfileId: vi.fn().mockResolvedValue("profile_1") }));
const recordTechniquePractice = vi.fn();
vi.mock("./techniques", () => ({
  recordTechniquePractice,
  SESSION_TECHNIQUE_SUMMARY_SELECT: {},
  toSessionTechniqueSummary: vi.fn(),
}));

const { startPracticeSession, summarizePractice } = await import("./practice-sessions");

const INPUT = {
  techniqueId: "tech_1",
  techniqueName: "Box breathing",
  origin: "main_chat" as const,
  opener: "Let's begin.",
};
const CREATED = { id: "session_1", threadId: "thread_1" };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.practiceSession.findFirst.mockResolvedValue(null);
  prismaMock.$transaction.mockResolvedValue(CREATED);
  recordTechniquePractice.mockResolvedValue(undefined);
});

describe("startPracticeSession", () => {
  it("resumes the unfinished session and does not count it as new practice", async () => {
    prismaMock.practiceSession.findFirst.mockResolvedValue(CREATED);
    await expect(startPracticeSession("user_1", INPUT)).resolves.toEqual({
      ...CREATED,
      resumed: true,
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(recordTechniquePractice).not.toHaveBeenCalled();
  });

  it("joins the other tap's session when it loses the race", async () => {
    prismaMock.$transaction.mockRejectedValue(new KnownRequestError("P2002"));
    prismaMock.practiceSession.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(CREATED);
    await expect(startPracticeSession("user_1", INPUT)).resolves.toMatchObject({ resumed: true });
    expect(recordTechniquePractice).not.toHaveBeenCalled();
  });

  it("still opens the session when recording the practice fails", async () => {
    recordTechniquePractice.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(startPracticeSession("user_1", INPUT)).resolves.toEqual({
      ...CREATED,
      resumed: false,
    });
  });
});

describe("summarizePractice", () => {
  const reading = (distress: number | null) => ({ distress, skipped: distress === null });

  it("averages only sessions with a reading at both ends", () => {
    expect(
      summarizePractice([
        { status: "completed", pre: reading(8), post: reading(4) },
        { status: "completed", pre: reading(6), post: reading(6) },
        { status: "completed", pre: reading(9), post: reading(null) },
        { status: "in_progress", pre: reading(7), post: null },
      ]),
    ).toMatchObject({ completed: 3, rated: 2, averageBefore: 7, averageAfter: 5 });
  });

  it("reports nothing rather than zero when nothing was rated", () => {
    expect(summarizePractice([])).toEqual({
      completed: 0,
      rated: 0,
      averageBefore: null,
      averageAfter: null,
      averageRelief: null,
    });
  });
});
