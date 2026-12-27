/**
 * Shared engagement archetype for a seeded dev profile, driving how much
 * history every other seed module (sessions, goals, check-ins, technique
 * usage, LLM usage, MCP tool events) generates for that profile — so the
 * admin dashboards and per-user detail pages have a realistic spread instead
 * of every dev user looking identical.
 */
export type ActivityLevel = "power" | "moderate" | "light" | "new";

/** A profile with no history at all — the "just signed up" state, useful for
 * exercising empty states in the UI alongside the richer profiles. */
export const EMPTY_ACTIVITY: ActivityLevel = "new";

export interface ActivityProfile {
  level: ActivityLevel;
  /** How many days back this profile's history stretches. */
  spanDays: number;
  sessions: number;
  checkins: number;
  goals: number;
  techniqueUsages: number;
  mcpToolEvents: number;
}

export const ACTIVITY_PROFILES: Record<ActivityLevel, ActivityProfile> = {
  power: {
    level: "power",
    spanDays: 120,
    sessions: 22,
    checkins: 40,
    goals: 9,
    techniqueUsages: 30,
    mcpToolEvents: 70,
  },
  moderate: {
    level: "moderate",
    spanDays: 60,
    sessions: 9,
    checkins: 16,
    goals: 4,
    techniqueUsages: 12,
    mcpToolEvents: 26,
  },
  light: {
    level: "light",
    spanDays: 45,
    sessions: 3,
    checkins: 5,
    goals: 1,
    techniqueUsages: 4,
    mcpToolEvents: 8,
  },
  new: {
    level: "new",
    spanDays: 3,
    sessions: 1,
    checkins: 1,
    goals: 0,
    techniqueUsages: 1,
    mcpToolEvents: 2,
  },
};

/** Pick a uniformly random element from a non-empty array. */
export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

/** Random integer in [min, max], inclusive. */
export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Up to `n` distinct elements from `items`, order shuffled. Fewer than `n`
 * come back if `items` is smaller. */
export function sampleDistinct<T>(items: readonly T[], n: number): T[] {
  const pool = [...items];
  const result: T[] = [];
  while (pool.length > 0 && result.length < n) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool.splice(idx, 1)[0]!);
  }
  return result;
}

/** A Date `daysAgo` days before now, jittered by up to a day and given a
 * plausible time-of-day so timestamps don't all land at midnight. */
export function daysAgoAt(daysAgo: number): Date {
  const now = Date.now();
  const jitterMs = Math.random() * 24 * 60 * 60 * 1000;
  const hour = randomInt(7, 22);
  const minute = randomInt(0, 59);
  const d = new Date(now - daysAgo * 24 * 60 * 60 * 1000 - jitterMs);
  d.setHours(hour, minute, randomInt(0, 59), 0);
  return d;
}
