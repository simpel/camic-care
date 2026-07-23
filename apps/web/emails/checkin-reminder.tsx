import { Button, Heading, Text } from "@react-email/components";
import * as React from "react";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type CheckinReminderEmailProps = {
  /** Human-readable label for the current reminder period, e.g. "today" or
   * "this week" — matched to the user's cadence by the cron route. */
  periodLabel: string;
  /** Absolute URL to /you (where the check-in lives). */
  checkinUrl: string;
  /** Absolute URL to /you/settings (reminder preference). */
  settingsUrl: string;
  /** Absolute, HMAC-signed one-click unsubscribe URL for this recipient. */
  unsubscribeUrl: string;
};

/**
 * A gentle, low-pressure check-in nudge — sent by the check-in reminders
 * cron (apps/web/app/api/cron/checkin-reminders/route.ts) to opted-in paid
 * users who haven't logged a mood check-in in the current period. Copy is
 * deliberately warm and no-guilt: an invitation, not a scold.
 */
export function CheckinReminderEmail({
  periodLabel,
  checkinUrl,
  settingsUrl,
  unsubscribeUrl,
}: CheckinReminderEmailProps) {
  return (
    <EmailLayout
      previewText="A quiet moment to check in, whenever you're ready."
      settingsUrl={settingsUrl}
      unsubscribeUrl={unsubscribeUrl}
      settingsLabel="Reminder settings"
      disclaimer={
        <>
          This is a gentle reminder you asked us to send. It isn&rsquo;t a diagnosis,
          clinical advice, or a substitute for care from a qualified professional.
        </>
      }
    >
      <Heading
        as="h1"
        style={{ fontSize: 22, color: EMAIL_COLORS.foreground, margin: "0 0 20px" }}
      >
        A quiet moment to check in?
      </Heading>

      <Text
        style={{
          fontSize: 16,
          lineHeight: "1.6",
          color: EMAIL_COLORS.foreground,
          margin: "0 0 16px",
        }}
      >
        We noticed you haven&rsquo;t checked in {periodLabel}. No pressure at all &mdash; but
        if now feels like a good time, taking a quiet moment to note how you&rsquo;re doing
        only takes a few seconds.
      </Text>

      <Text
        style={{
          fontSize: 16,
          lineHeight: "1.6",
          color: EMAIL_COLORS.foreground,
          margin: "0 0 28px",
        }}
      >
        Whenever you&rsquo;re ready, we&rsquo;re here.
      </Text>

      <Button
        href={checkinUrl}
        style={{
          backgroundColor: EMAIL_COLORS.accent,
          color: EMAIL_COLORS.accentForeground,
          fontSize: 15,
          fontWeight: 600,
          textDecoration: "none",
          padding: "12px 24px",
          border: `2px solid ${EMAIL_COLORS.accent}`,
        }}
      >
        Take a moment to check in
      </Button>
    </EmailLayout>
  );
}

export default CheckinReminderEmail;
