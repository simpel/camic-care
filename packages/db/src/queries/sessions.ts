import { prisma } from "../index";

export const DEFAULT_SESSIONS_LIST_LIMIT = 20;
export const MAX_SESSIONS_LIST_LIMIT = 50;

export type SessionListItem = {
  id: string;
  title: string;
  createdAt: Date;
};

/**
 * Lightweight index of a user's saved sessions (title + date only, no
 * summary text) so browsing many of them stays cheap. Call getSession
 * with an id for the full summary.
 */
export async function listSessions(
  userId: string,
  limit: number = DEFAULT_SESSIONS_LIST_LIMIT,
): Promise<SessionListItem[]> {
  return prisma.conversationSummary.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SESSIONS_LIST_LIMIT),
    select: { id: true, title: true, createdAt: true },
  });
}

export type SessionDetail = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
};

export type GetSessionResult =
  | { status: "not_found" }
  | { status: "ok"; session: SessionDetail };

/**
 * Full detail for one saved session, scoped to the requesting user so an
 * id can't be used to read another user's summary.
 */
export async function getSession(
  userId: string,
  id: string,
): Promise<GetSessionResult> {
  const session = await prisma.conversationSummary.findFirst({
    where: { id, userId },
    select: { id: true, title: true, summary: true, createdAt: true },
  });
  if (!session) return { status: "not_found" };

  return { status: "ok", session };
}

export const DEFAULT_SUMMARY_LIMIT = 5;
export const MAX_SUMMARY_LIMIT = 20;

export type ConversationSummaryListItem = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
};

export async function listConversationSummaries(
  userId: string,
  limit: number = DEFAULT_SUMMARY_LIMIT,
): Promise<ConversationSummaryListItem[]> {
  return prisma.conversationSummary.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SUMMARY_LIMIT),
    select: { id: true, title: true, summary: true, createdAt: true },
  });
}

export type SaveConversationSummaryInput = {
  title: string;
  summary: string;
};

export type SavedConversationSummary = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
};

export async function saveConversationSummary(
  userId: string,
  { title, summary }: SaveConversationSummaryInput,
): Promise<SavedConversationSummary> {
  return prisma.conversationSummary.create({
    data: { userId, title, summary },
    select: { id: true, title: true, summary: true, createdAt: true },
  });
}

export const DEFAULT_ANALYSIS_WINDOW_DAYS = 90;

export type SchoolBreakdown = {
  school: string;
  techniqueCount: number;
  share: number;
};

export type MoodStats = {
  checkinCount: number;
  averageRating: number | null;
  priorAverageRating: number | null;
  delta: number | null;
  trend: "up" | "down" | "steady" | "new";
};

export type SessionsAnalysis = {
  windowDays: number;
  totalConversationSummaries: number;
  totalTechniqueUsages: number;
  schoolBreakdown: SchoolBreakdown[];
  mostUsedSchool: string | null;
  trend: "up" | "down" | "steady" | "new";
  mood: MoodStats;
};

// Ignores trivial wobble on a 1-5 self-report scale when deciding "up"/"down".
const MOOD_TREND_EPSILON = 0.25;

function averageRating(checkins: { rating: number }[]): number | null {
  if (checkins.length === 0) return null;
  const sum = checkins.reduce((total, c) => total + c.rating, 0);
  return Math.round((sum / checkins.length) * 10) / 10;
}

/**
 * Pattern-level view across a user's history, grounded in TechniqueUsage
 * (which technique -> school was invoked, and when) rather than the
 * freeform summary text saved by save_conversation_summary — conversation
 * summaries have no structural link to a school, so classifying them
 * would mean guessing from prose. Technique usage does, and is exactly
 * what the dashboard's "favorite school" stat already uses.
 */
export async function analyzeSessions(
  userId: string,
  windowDays: number = DEFAULT_ANALYSIS_WINDOW_DAYS,
): Promise<SessionsAnalysis> {
  const now = Date.now();
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const since = new Date(now - windowMs);
  const priorSince = new Date(now - 2 * windowMs);

  const [
    usages,
    priorUsageCount,
    summaryCount,
    moodCheckins,
    priorMoodCheckins,
  ] = await Promise.all([
    prisma.techniqueUsage.findMany({
      where: { userId, createdAt: { gte: since } },
      include: { technique: { include: { school: true } } },
    }),
    prisma.techniqueUsage.count({
      where: { userId, createdAt: { gte: priorSince, lt: since } },
    }),
    prisma.conversationSummary.count({
      where: { userId, createdAt: { gte: since } },
    }),
    prisma.moodCheckin.findMany({
      where: { userId, createdAt: { gte: since } },
      select: { rating: true },
    }),
    prisma.moodCheckin.findMany({
      where: { userId, createdAt: { gte: priorSince, lt: since } },
      select: { rating: true },
    }),
  ]);

  const countsBySchool = new Map<string, number>();
  for (const usage of usages) {
    const name = usage.technique.school.name;
    countsBySchool.set(name, (countsBySchool.get(name) ?? 0) + 1);
  }

  const schoolBreakdown: SchoolBreakdown[] = [...countsBySchool.entries()]
    .map(([school, techniqueCount]) => ({
      school,
      techniqueCount,
      share: techniqueCount / usages.length,
    }))
    .sort((a, b) => b.techniqueCount - a.techniqueCount);

  let trend: SessionsAnalysis["trend"] = "new";
  if (priorUsageCount > 0 || usages.length > 0) {
    if (priorUsageCount === 0) trend = "up";
    else if (usages.length > priorUsageCount) trend = "up";
    else if (usages.length < priorUsageCount) trend = "down";
    else trend = "steady";
  }

  const currentMoodAvg = averageRating(moodCheckins);
  const priorMoodAvg = averageRating(priorMoodCheckins);

  let moodDelta: number | null = null;
  let moodTrend: MoodStats["trend"] = "new";
  if (currentMoodAvg !== null && priorMoodAvg !== null) {
    moodDelta = Math.round((currentMoodAvg - priorMoodAvg) * 10) / 10;
    if (moodDelta > MOOD_TREND_EPSILON) moodTrend = "up";
    else if (moodDelta < -MOOD_TREND_EPSILON) moodTrend = "down";
    else moodTrend = "steady";
  }

  return {
    windowDays,
    totalConversationSummaries: summaryCount,
    totalTechniqueUsages: usages.length,
    schoolBreakdown,
    mostUsedSchool: schoolBreakdown[0]?.school ?? null,
    trend,
    mood: {
      checkinCount: moodCheckins.length,
      averageRating: currentMoodAvg,
      priorAverageRating: priorMoodAvg,
      delta: moodDelta,
      trend: moodTrend,
    },
  };
}
