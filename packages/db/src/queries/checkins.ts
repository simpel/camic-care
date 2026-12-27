import { prisma } from "../index";
import { resolveProfileId } from "./profile";

// Re-exported from ../constants (not redefined here) so the client-side
// chart component can import the same values without pulling in this
// module's top-level `prisma` import.
export { MIN_MOOD_RATING, MAX_MOOD_RATING } from "../constants";


/** Which way a windowed mood average has moved against the window before
 * it. "new" means there's no comparable prior window to move against. */
export type MoodTrend = "up" | "down" | "steady" | "new";

/** Ignores trivial wobble on a 1-10 self-report scale when deciding
 * "up"/"down". */
export const MOOD_TREND_EPSILON = 0.5;

/** Mean rating rounded to one decimal, or null for an empty window. */
export function averageMoodRating(checkins: { rating: number }[]): number | null {
  if (checkins.length === 0) return null;
  const sum = checkins.reduce((total, c) => total + c.rating, 0);
  return Math.round((sum / checkins.length) * 10) / 10;
}

/**
 * The one place a windowed mood average is turned into a direction, shared
 * by `analyzeSessions` (./sessions) and `getCheckinTrend` below so the
 * dashboard, the chat's trend card, and the insights engine never disagree
 * about whether a user is "trending up".
 */
export function deriveMoodTrend(
  current: number | null,
  prior: number | null,
): { delta: number | null; trend: MoodTrend } {
  if (current === null || prior === null) return { delta: null, trend: "new" };
  const delta = Math.round((current - prior) * 10) / 10;
  if (delta > MOOD_TREND_EPSILON) return { delta, trend: "up" };
  if (delta < -MOOD_TREND_EPSILON) return { delta, trend: "down" };
  return { delta, trend: "steady" };
}

export type MoodCheckinSource = "app" | "mcp";

export type SaveMoodCheckinInput = {
  rating: number;
  note?: string;
  tags?: string[];
  source?: MoodCheckinSource;
};

export type SavedMoodCheckin = {
  id: string;
  rating: number;
  note: string | null;
  tags: string[];
  createdAt: Date;
};

export async function saveMoodCheckin(
  userId: string,
  { rating, note, tags, source }: SaveMoodCheckinInput,
): Promise<SavedMoodCheckin> {
  const profileId = await resolveProfileId(userId);
  return prisma.moodCheckin.create({
    data: { profileId, rating, note: note ?? null, tags: tags ?? [], source: source ?? "app" },
    select: { id: true, rating: true, note: true, tags: true, createdAt: true },
  });
}

export const DEFAULT_RECENT_CHECKINS_LIMIT = 14;

/** Upper bound for the /check-ins history page, which asks for the whole
 * list at once rather than a paged slice. Mirrors MAX_UNIFIED_SESSIONS. */
export const MAX_CHECKINS_LIST_LIMIT = 200;

/**
 * A user's most recent mood check-ins, newest first — the raw points behind
 * the /you dashboard's check-in graph (and available as a "last check-in"
 * lookup by taking index 0). Unlike `analyzeSessions`'s windowed average,
 * this returns individual check-ins so the caller can plot them.
 */
export async function listRecentCheckins(
  userId: string,
  limit: number = DEFAULT_RECENT_CHECKINS_LIMIT,
): Promise<SavedMoodCheckin[]> {
  const profileId = await resolveProfileId(userId);
  return prisma.moodCheckin.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, rating: true, note: true, tags: true, createdAt: true },
  });
}

/**
 * A single check-in by id, scoped to the requesting user via `profileId` so
 * an id can't be used to read another user's check-in — the /check-in/{id}
 * detail page's only lookup.
 */
export async function getCheckin(userId: string, id: string): Promise<SavedMoodCheckin | null> {
  const profileId = await resolveProfileId(userId);
  return prisma.moodCheckin.findFirst({
    where: { id, profileId },
    select: { id: true, rating: true, note: true, tags: true, createdAt: true },
  });
}

/**
 * The user's most recent check-in from *today* (UTC), or `null` if they
 * haven't logged one yet. Lets the `/you` check-in widget render
 * server-derived truth instead of holding "have I checked in?" purely in
 * client state — so a reload, a second tab, or a check-in logged from Claude
 * all show the same thing, and the widget's optimistic state has a real
 * value to settle back to.
 *
 * "Today" is the UTC calendar day, matching the convention
 * `getCheckinStreak` counts runs in and the crons compute their periods in.
 */
export async function getTodaysCheckin(userId: string): Promise<SavedMoodCheckin | null> {
  const profileId = await resolveProfileId(userId);
  const now = new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return prisma.moodCheckin.findFirst({
    where: { profileId, createdAt: { gte: startOfToday } },
    orderBy: { createdAt: "desc" },
    select: { id: true, rating: true, note: true, tags: true, createdAt: true },
  });
}

export type CheckinStreak = {
  /** Consecutive weeks (ending this week or last week) with at least one check-in. */
  current: number;
  /** The longest run of consecutive active check-in weeks seen in the bounded window. */
  longest: number;
  unit: "weeks";
};

/** How far back `getCheckinStreak` scans by default. */
export const STREAK_WINDOW_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole number of days since the Unix epoch for `date`, in UTC. */
function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS,
  );
}

/** ISO calendar week index (Monday to Sunday UTC weeks). */
function utcWeekNumber(date: Date): number {
  return Math.floor((utcDayNumber(date) + 3) / 7);
}

/**
 * Check-in streak for a user, computed in consecutive active weeks (weeks with >= 1 check-in)
 * over the specified `windowDays` period.
 */
export async function getCheckinStreak(
  userId: string,
  windowDays: number = STREAK_WINDOW_DAYS,
): Promise<CheckinStreak> {
  const profileId = await resolveProfileId(userId);
  const since = new Date(Date.now() - windowDays * DAY_MS);
  const rows = await prisma.moodCheckin.findMany({
    where: { profileId, createdAt: { gte: since } },
    select: { createdAt: true },
  });
  if (rows.length === 0) return { current: 0, longest: 0, unit: "weeks" };

  // Distinct check-in weeks, ascending.
  const weeks = [...new Set(rows.map((r) => utcWeekNumber(r.createdAt)))].sort((a, b) => a - b);

  let longest = 1;
  let run = 1;
  for (let i = 1; i < weeks.length; i++) {
    run = weeks[i] === weeks[i - 1]! + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  // Current run: active if latest check-in is this week or last week.
  const todayWeek = utcWeekNumber(new Date());
  const weekSet = new Set(weeks);
  let current = 0;
  let anchor = weekSet.has(todayWeek) ? todayWeek : weekSet.has(todayWeek - 1) ? todayWeek - 1 : null;
  while (anchor !== null && weekSet.has(anchor)) {
    current += 1;
    anchor -= 1;
  }

  return { current, longest, unit: "weeks" };
}

export const DEFAULT_CHECKIN_TREND_WINDOW_DAYS = 90;

/** A year is as far back as any trend surface looks; beyond that the daily
 * series stops being something a card can render. Matches
 * STREAK_WINDOW_DAYS' reasoning about bounding the read. */
export const MAX_CHECKIN_TREND_WINDOW_DAYS = 365;

/** One UTC day's worth of check-ins, collapsed to an average. */
export type CheckinTrendPoint = {
  /** UTC calendar day, "YYYY-MM-DD". */
  date: string;
  avgRating: number;
  checkinCount: number;
};

export type CheckinTrend = {
  windowDays: number;
  checkinCount: number;
  averageRating: number | null;
  /** Average over the equally long window immediately before this one — the
   * baseline `delta`/`trend` are measured against. */
  priorAverageRating: number | null;
  delta: number | null;
  trend: MoodTrend;
  points: CheckinTrendPoint[];
};

/**
 * A user's mood over a window, as both a summary (average, direction against
 * the preceding window) and a per-day series to plot. Pure SQL + in-code
 * aggregation, no LLM — the same shape `MoodNowPanel` reads out of
 * `analyzeSessions`, plus the points that panel's chart needs, in one call.
 */
export async function getCheckinTrend(
  userId: string,
  windowDays: number = DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
): Promise<CheckinTrend> {
  const span = Math.min(Math.max(windowDays, 1), MAX_CHECKIN_TREND_WINDOW_DAYS);
  const profileId = await resolveProfileId(userId);
  const now = Date.now();
  const since = new Date(now - span * DAY_MS);
  const priorSince = new Date(now - 2 * span * DAY_MS);

  // Both windows in one read — the prior window only ever feeds the
  // direction, so a second round-trip for it would be wasted.
  const rows = await prisma.moodCheckin.findMany({
    where: { profileId, createdAt: { gte: priorSince } },
    orderBy: { createdAt: "asc" },
    select: { rating: true, createdAt: true },
  });
  const current = rows.filter((r) => r.createdAt >= since);
  const prior = rows.filter((r) => r.createdAt < since);

  const byDay = new Map<string, { total: number; count: number }>();
  for (const row of current) {
    const date = row.createdAt.toISOString().slice(0, 10);
    const bucket = byDay.get(date) ?? { total: 0, count: 0 };
    bucket.total += row.rating;
    bucket.count += 1;
    byDay.set(date, bucket);
  }

  const averageRating = averageMoodRating(current);
  const priorAverageRating = averageMoodRating(prior);
  const { delta, trend } = deriveMoodTrend(averageRating, priorAverageRating);

  return {
    windowDays: span,
    checkinCount: current.length,
    averageRating,
    priorAverageRating,
    delta,
    trend,
    points: [...byDay.entries()].map(([date, { total, count }]) => ({
      date,
      avgRating: Math.round((total / count) * 10) / 10,
      checkinCount: count,
    })),
  };
}
