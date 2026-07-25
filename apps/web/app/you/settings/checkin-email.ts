// Source of truth for the check-in email preference UI. The cadence options
// here are the *sendable* ones only (daily/weekly) — "on vs off" is carried
// by the separate `enabled` flag, not by a third cadence value, so a paused
// user keeps their chosen cadence. Kept in its own module (like cadence.ts)
// so the server action's validation and the client picker can't drift on
// the allowed values.
export const CHECKIN_EMAIL_CADENCES = ["daily", "weekly"] as const;
export type CheckinEmailCadence = (typeof CHECKIN_EMAIL_CADENCES)[number];

export type CheckinEmailSetting = {
	enabled: boolean;
	cadence: CheckinEmailCadence;
};

/** The default surfaced when no WeeklyCheckinPreference row exists yet —
 * matches the schema (`enabled = false`, `cadence = weekly`). */
export const DEFAULT_CHECKIN_EMAIL_SETTING: CheckinEmailSetting = {
	enabled: false,
	cadence: "weekly",
};
