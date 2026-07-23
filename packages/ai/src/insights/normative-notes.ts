import type { PatternsInsight } from "./types";
import { round1 } from "./stats";

/**
 * Deterministic, non-diagnostic "you're not alone" notes to pair with the
 * raw stats in `PatternsInsight` — a pure function of the already-computed
 * insight, no I/O, no LLM call. Kept as its own subpath export (mirroring
 * `./kinds`) so client components can import it directly without pulling in
 * the compute pipeline: this file only imports the `PatternsInsight` *type*
 * (erased at build time) and the zero-dependency math in `./stats`, never
 * `@repo/db`/prisma, so it's safe to bundle into the browser.
 *
 * Every rule below only observes patterns across many users generally
 * ("this is a common, widely reported pattern") — never a diagnosis, and
 * never a claim about this specific user beyond what their own numbers
 * show. That matches the register used elsewhere in this insight (see the
 * early-warning message in patterns.ts): supportive, hedged, grounded in
 * the corpus, nothing invented.
 */

/** Same "enough data to say something" bar used by `computeEarlyWarning`'s
 * per-side minimum in patterns.ts — a note never fires off one or two
 * check-ins. */
const MIN_CHECKINS_FOR_NOTE = 3;

/** Same magnitude as `EARLY_WARNING_DROP_THRESHOLD` in patterns.ts — a tag's
 * average has to be at least this much below the user's overall average
 * before it's "notably lower" rather than noise. */
const TAG_MOOD_DELTA_THRESHOLD = 0.5;

/** Only the single most-supported note fires at once, so this stays a
 * small aside next to the real stats rather than a wall of validating
 * copy — see getNormativeNotes. */
const MAX_NOTES = 1;

type Candidate = { note: string; sampleSize: number };

/** Population-weighted mean + total count across the weekday buckets —
 * every check-in in the window has a UTC weekday, so this is the same
 * "overall average" a user would compute by hand from the by-day-of-week
 * chart, without needing a new field on the insight. */
function overallMoodStats(weekday: PatternsInsight["weekday"]): { avg: number; total: number } | null {
  const total = weekday.reduce((sum, w) => sum + w.checkinCount, 0);
  if (total === 0) return null;
  const weightedSum = weekday.reduce((sum, w) => sum + w.avgRating * w.checkinCount, 0);
  return { avg: round1(weightedSum / total), total };
}

/** The entry with the lowest avgRating among those meeting the minimum
 * sample size — null if nothing qualifies. */
function lowestBy<T extends { avgRating: number; checkinCount: number }>(
  entries: T[],
  minCheckins: number,
): T | null {
  const eligible = entries.filter((entry) => entry.checkinCount >= minCheckins);
  if (eligible.length === 0) return null;
  return eligible.reduce((lowest, entry) => (entry.avgRating < lowest.avgRating ? entry : lowest));
}

/**
 * `PatternsInsight` only tracks weekday and time-of-day as separate
 * distributions (no joint weekday x time-of-day breakdown), so this treats
 * "the lowest weekday is Sunday" + "the lowest time-of-day bucket is
 * evening or night" together as a proxy for a Sunday-evening/night dip.
 */
function sundayEveningDip(patterns: PatternsInsight): Candidate | null {
  const lowestWeekday = lowestBy(patterns.weekday, MIN_CHECKINS_FOR_NOTE);
  const lowestTimeOfDay = lowestBy(patterns.timeOfDay, MIN_CHECKINS_FOR_NOTE);
  if (!lowestWeekday || !lowestTimeOfDay) return null;
  if (lowestWeekday.weekday !== 0) return null; // Sunday
  if (lowestTimeOfDay.bucket !== "evening" && lowestTimeOfDay.bucket !== "night") return null;

  return {
    note:
      "A dip in mood on Sunday evenings or nights is a pattern a lot of people notice — " +
      "often linked to anticipating the week ahead. It's a common, widely reported " +
      "experience, not a sign that something is uniquely wrong.",
    sampleSize: Math.min(lowestWeekday.checkinCount, lowestTimeOfDay.checkinCount),
  };
}

function mondayBlues(patterns: PatternsInsight): Candidate | null {
  const lowestWeekday = lowestBy(patterns.weekday, MIN_CHECKINS_FOR_NOTE);
  if (!lowestWeekday || lowestWeekday.weekday !== 1) return null;

  return {
    note:
      "Monday standing out as a lower-mood day is a widely reported pattern — sometimes " +
      'called the "Monday blues" — and not something unique to you.',
    sampleSize: lowestWeekday.checkinCount,
  };
}

function sleepMoodLink(patterns: PatternsInsight): Candidate | null {
  const overall = overallMoodStats(patterns.weekday);
  const sleep = patterns.tagCorrelations.find((t) => t.tag === "sleep");
  if (!overall || !sleep || sleep.checkinCount < MIN_CHECKINS_FOR_NOTE) return null;
  if (overall.avg - sleep.avgRating < TAG_MOOD_DELTA_THRESHOLD) return null;

  return {
    note:
      "Check-ins where you noted sleep as a factor tend to run lower on mood than your " +
      "overall average. The link between sleep and mood is well documented and common — " +
      "this isn't unique to you.",
    sampleSize: sleep.checkinCount,
  };
}

function workStressMoodLink(patterns: PatternsInsight): Candidate | null {
  const overall = overallMoodStats(patterns.weekday);
  const workStress = patterns.tagCorrelations.find((t) => t.tag === "work_stress");
  if (!overall || !workStress || workStress.checkinCount < MIN_CHECKINS_FOR_NOTE) return null;
  if (overall.avg - workStress.avgRating < TAG_MOOD_DELTA_THRESHOLD) return null;

  return {
    note:
      "Check-ins where you noted work stress as a factor tend to run lower on mood than " +
      "your overall average. Work stress weighing on mood is a common, widely reported " +
      "pattern — not a reflection of anything unusual about you.",
    sampleSize: workStress.checkinCount,
  };
}

const RULES = [sundayEveningDip, mondayBlues, sleepMoodLink, workStressMoodLink];

/**
 * Runs the rule table above against an already-computed `PatternsInsight`
 * and returns 0 or 1 short, validating "you're not alone" sentences — never
 * a diagnosis, never a claim beyond "this is a common pattern many people
 * experience". When more than one rule matches, only the one backed by the
 * most check-ins is kept (see MAX_NOTES).
 */
export function getNormativeNotes(patterns: PatternsInsight): string[] {
  const candidates = RULES.map((rule) => rule(patterns))
    .filter((candidate): candidate is Candidate => candidate !== null)
    .sort((a, b) => b.sampleSize - a.sampleSize);

  return candidates.slice(0, MAX_NOTES).map((candidate) => candidate.note);
}
