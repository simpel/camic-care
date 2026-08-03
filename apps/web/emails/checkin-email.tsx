import { Heading, Row, Column, Section, Text } from "@react-email/components";
import * as React from "react";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type CheckinEmailProps = {
  /** Human-readable label for the current check-in period, e.g. "today" or
   * "this week" — matched to the user's cadence by the cron route. */
  periodLabel: string;
  /** One absolute, single-use URL per score 1-10 — clicking it logs the
   * recipient in, records that score, and lands back on the main thread,
   * where the score is available via the checkins_list/checkins_trend chat
   * tools rather than a dedicated confirm page. Built by the cron route
   * (apps/web/app/api/cron/checkin-prompts/route.tsx) from a Better Auth
   * magic-link token plus a signed callback (apps/web/lib/checkin-prompt.ts). */
  scoreUrls: Record<number, string>;
  /** Absolute URL to /profile/settings (email preferences). */
  settingsUrl: string;
  /** Absolute, HMAC-signed one-click unsubscribe URL for this recipient. */
  unsubscribeUrl: string;
};

const SCORES = Array.from({ length: 10 }, (_, i) => i + 1);

const scoreButtonStyle: React.CSSProperties = {
  display: "block",
  textAlign: "center",
  fontSize: 16,
  fontWeight: 600,
  textDecoration: "none",
  color: EMAIL_COLORS.accentForeground,
  backgroundColor: EMAIL_COLORS.accent,
  border: `2px solid ${EMAIL_COLORS.accent}`,
  borderRadius: 4,
  padding: "10px 0",
  margin: "0 4px 8px",
};

/**
 * The check-in email: pick how you're feeling right now (1-10) and log it
 * in one click, no LLM call and no chat thread involved (see
 * docs/decisions/checkin-vs-session.md — a check-in must never silently
 * become a session). Sent by the check-in prompts cron
 * (apps/web/app/api/cron/checkin-prompts/route.tsx) to opted-in paid users
 * who haven't checked in yet in their current period — daily or weekly,
 * per their cadence.
 */
export function CheckinEmail({ periodLabel, scoreUrls, settingsUrl, unsubscribeUrl }: CheckinEmailProps) {
  return (
    <EmailLayout
      previewText={`How are you feeling ${periodLabel}? Pick a number to start.`}
      settingsUrl={settingsUrl}
      unsubscribeUrl={unsubscribeUrl}
      settingsLabel="Check-in email settings"
      disclaimer={
        <>
          This is a check-in email you opted into. It isn&rsquo;t a diagnosis, clinical
          advice, or a substitute for care from a qualified professional.
        </>
      }
    >
      <Heading as="h1" style={{ fontSize: 22, color: EMAIL_COLORS.foreground, margin: "0 0 12px" }}>
        How are you feeling {periodLabel}?
      </Heading>

      <Text
        style={{
          fontSize: 16,
          lineHeight: "1.6",
          color: EMAIL_COLORS.foreground,
          margin: "0 0 24px",
        }}
      >
        Pick a number from 1 (very low) to 10 (very good) &mdash; it takes one click, no
        conversation required.
      </Text>

      <Section style={{ margin: "0 0 8px" }}>
        <Row>
          {SCORES.slice(0, 5).map((score) => (
            <Column key={score}>
              <a href={scoreUrls[score]} style={scoreButtonStyle}>
                {score}
              </a>
            </Column>
          ))}
        </Row>
        <Row>
          {SCORES.slice(5, 10).map((score) => (
            <Column key={score}>
              <a href={scoreUrls[score]} style={scoreButtonStyle}>
                {score}
              </a>
            </Column>
          ))}
        </Row>
      </Section>

      <Row>
        <Column>
          <Text style={{ fontSize: 12, color: EMAIL_COLORS.mutedForeground, margin: 0 }}>
            1 &middot; very low
          </Text>
        </Column>
        <Column align="right">
          <Text style={{ fontSize: 12, color: EMAIL_COLORS.mutedForeground, margin: 0 }}>
            10 &middot; very good
          </Text>
        </Column>
      </Row>
    </EmailLayout>
  );
}

export default CheckinEmail;
