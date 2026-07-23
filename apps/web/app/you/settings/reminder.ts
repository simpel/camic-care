// Source of truth for the check-in reminder preference UI. The cadence
// options here are the *sendable* ones only (daily/weekly) — "on vs off" is
// carried by the separate `enabled` flag, not by a third cadence value, so
// a paused user keeps their chosen cadence. Kept in its own module (like
// cadence.ts) so the server action's validation and the client picker can't
// drift on the allowed values.
export const REMINDER_CADENCES = ["daily", "weekly"] as const;
export type ReminderCadence = (typeof REMINDER_CADENCES)[number];

export type CheckinReminderSetting = {
  enabled: boolean;
  cadence: ReminderCadence;
};

/** The default surfaced when no CheckinReminderPreference row exists yet —
 * matches the schema (`enabled = false`, `cadence = weekly`). */
export const DEFAULT_CHECKIN_REMINDER_SETTING: CheckinReminderSetting = {
  enabled: false,
  cadence: "weekly",
};
