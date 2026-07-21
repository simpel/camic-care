/** Small numeric/date helpers shared by the insight compute pipelines. */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Rounds to one decimal place — matches the rounding used elsewhere in the
 * repo for mood-adjacent numbers (see packages/db/src/queries/sessions.ts). */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Mean of `values`, rounded to one decimal, or null for an empty input. */
export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return round1(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/** Clamps `value` into [min, max] — used to keep LLM-produced scores
 * (e.g. toneScore) within their documented range even if the model drifts
 * slightly outside it, without rejecting the whole response. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * ISO-8601 week start (Monday, UTC) for `date`, formatted "YYYY-MM-DD".
 * Used to bucket mood check-ins into the same weekly series the LLM is
 * asked to align its tone trajectory to.
 */
export function isoWeekStart(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay(); // 0 = Sunday ... 6 = Saturday
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d.toISOString().slice(0, 10);
}
