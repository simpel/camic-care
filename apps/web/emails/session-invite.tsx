import { Button, Heading, Text } from "@react-email/components";
import * as React from "react";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type SessionInviteEmailProps = {
  /** The one LLM call's email copy (packages/ai/src/chat/session-invite.ts,
   * `generateSessionInviteCopy`), or the deterministic per-kind fallback
   * template when that call failed for a reason other than being out of
   * tokens (see the cron route, apps/web/app/api/cron/session-invites/
   * route.tsx). Either way, 2-4 sentences naming what was noticed and
   * inviting a session — never a raw number this component has to derive
   * itself.
   */
  emailBody: string;
  /** Absolute, single-use URL for the one CTA button — clicking it logs the
   * recipient in via a magic link, stamps this invite's `clickedAt`, and
   * lands on /you/session with this invite's opening line ready, never a
   * ChatThread created automatically (see
   * docs/decisions/checkin-vs-session.md). */
  ctaUrl: string;
  /** Absolute URL to /you/settings (email preferences). */
  settingsUrl: string;
  /** Absolute, HMAC-signed one-click unsubscribe URL for this recipient. */
  unsubscribeUrl: string;
};

/**
 * The session-invite email: the one thing in this app allowed to *ask* for
 * a session, sent only when a pure-code pattern detector
 * (apps/web/app/api/cron/session-invites/detect.ts) has already found
 * something in the recipient's own mood check-ins worth naming. One CTA,
 * no score buttons, no chat transcript embedded — just an invitation.
 */
export function SessionInviteEmail({ emailBody, ctaUrl, settingsUrl, unsubscribeUrl }: SessionInviteEmailProps) {
  return (
    <EmailLayout
      previewText="A quick thought, based on your recent check-ins."
      settingsUrl={settingsUrl}
      unsubscribeUrl={unsubscribeUrl}
      settingsLabel="Session-invite settings"
      disclaimer={
        <>
          This is a reflective nudge based on your own logged check-ins, not a diagnosis,
          clinical advice, or a substitute for care from a qualified professional.
        </>
      }
    >
      <Heading as="h1" style={{ fontSize: 22, color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
        A quick thought, based on your check-ins
      </Heading>

      <Text
        style={{
          fontSize: 16,
          lineHeight: "1.6",
          color: EMAIL_COLORS.foreground,
          margin: "0 0 28px",
        }}
      >
        {emailBody}
      </Text>

      <Button
        href={ctaUrl}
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
        Start a session
      </Button>
    </EmailLayout>
  );
}

export default SessionInviteEmail;
