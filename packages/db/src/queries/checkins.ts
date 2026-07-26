import { prisma, type CheckinTag } from "../index";
import { resolveProfileId } from "./profile";

export type { CheckinTag };

// Re-exported from ../constants (not redefined here) so the client-side
// chart component can import the same values without pulling in this
// module's top-level `prisma` import.
export { MIN_MOOD_RATING, MAX_MOOD_RATING } from "../constants";

/** Shared source of truth for the optional check-in tag options, so the
 * chat tool's zod enum and the MCP tool's zod enum can't drift apart —
 * both derive their z.enum(...) list from this array. */
export const CHECKIN_TAGS = ["sleep", "social", "work_stress", "physical_symptoms"] as const;

export type SaveMoodCheckinInput = {
  rating: number;
  note?: string;
  tags?: CheckinTag[];
};

export type SavedMoodCheckin = {
  id: string;
  rating: number;
  note: string | null;
  tags: CheckinTag[];
  createdAt: Date;
};

export async function saveMoodCheckin(
  userId: string,
  { rating, note, tags }: SaveMoodCheckinInput,
): Promise<SavedMoodCheckin> {
  const profileId = await resolveProfileId(userId);
  return prisma.moodCheckin.create({
    data: { profileId, rating, note: note ?? null, tags: tags ?? [] },
    select: { id: true, rating: true, note: true, tags: true, createdAt: true },
  });
}

export const DEFAULT_RECENT_CHECKINS_LIMIT = 14;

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
  /** Consecutive days (ending today or yesterday) with at least one
   * check-in. 0 when the most recent check-in is older than yesterday, or
   * there are none — an "active" streak the user can still keep alive. */
  current: number;
  /** The longest such run of consecutive check-in days seen in the bounded
   * window, whether or not it's still active. Always >= `current`. */
  longest: number;
};

/** How far back `getCheckinStreak` scans. A streak longer than a year is
 * both vanishingly rare and not worth loading every row ever to confirm —
 * capping the read keeps the query bounded and the stat deterministic. */
export const STREAK_WINDOW_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole number of days since the Unix epoch for `date`, in UTC. Two dates
 * map to the same number iff they fall on the same UTC calendar day, so
 * this is the unit consecutive-day runs are counted in. Matches the
 * UTC-day convention the reports cron uses for its period boundaries. */
function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS,
  );
}

/**
 * Check-in streak for a user, computed purely in code (no LLM) from the
 * distinct UTC days on which they logged at least one mood check-in over
 * the last `STREAK_WINDOW_DAYS`. Deterministic and cheap — mirrors the
 * in-code trend derivation in `analyzeSessions`.
 *
 * - `current`: the run of consecutive days ending today (or yesterday, so a
 *   streak isn't "broken" merely because the user hasn't checked in yet
 *   today). 0 if the newest check-in is older than yesterday.
 * - `longest`: the longest consecutive-day run anywhere in the window.
 */
export async function getCheckinStreak(userId: string): Promise<CheckinStreak> {
  const profileId = await resolveProfileId(userId);
  const since = new Date(Date.now() - STREAK_WINDOW_DAYS * DAY_MS);
  const rows = await prisma.moodCheckin.findMany({
    where: { profileId, createdAt: { gte: since } },
    select: { createdAt: true },
  });
  if (rows.length === 0) return { current: 0, longest: 0 };

  // Distinct check-in days, ascending. A Set collapses multiple check-ins
  // on the same UTC day to one, so a busy day never inflates a streak.
  const days = [...new Set(rows.map((r) => utcDayNumber(r.createdAt)))].sort((a, b) => a - b);

  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] === days[i - 1]! + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  // Current run: only "active" if the most recent check-in day is today or
  // yesterday. Walk backwards from that anchor while days stay contiguous.
  const today = utcDayNumber(new Date());
  const daySet = new Set(days);
  let current = 0;
  let anchor = daySet.has(today) ? today : daySet.has(today - 1) ? today - 1 : null;
  while (anchor !== null && daySet.has(anchor)) {
    current += 1;
    anchor -= 1;
  }

  return { current, longest };
}
