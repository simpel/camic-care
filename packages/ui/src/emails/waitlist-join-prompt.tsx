import { Button, Heading, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "./lib/app-name";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type WaitlistJoinPromptEmailProps = {
  /** Absolute, HMAC-signed /api/waitlist/join URL for this email (see
   * lib/waitlist-join-link.ts) — clicking it is what actually joins the
   * waitlist, not opening this email. */
  joinUrl: string;
  /** Absolute URL to /privacy — stands in for the usual /profile/settings
   * footer link, since this recipient has no account yet. */
  privacyUrl: string;
};

/**
 * Sent instead of a sign-in link when someone requests one for an email
 * with no account and no active invite (lib/auth.ts's `sendMagicLink`) —
 * the product is invite-gated, so there's no sign-in link to send that
 * wouldn't just be rejected at click time. One-time and not opt-out-able,
 * same reasoning as invite-code.tsx: it's a direct response to something the
 * recipient just did (tried to sign in), not an ongoing mailing.
 */
export function WaitlistJoinPromptEmail({ joinUrl, privacyUrl }: WaitlistJoinPromptEmailProps) {
  return (
    <EmailLayout
      previewText={`Join the ${APP_NAME} waiting list`}
      settingsUrl={privacyUrl}
      settingsLabel="Privacy"
      disclaimer={`You're receiving this because someone tried to sign in to ${APP_NAME} with this email address.`}
    >
      <Heading style={{ fontSize: 20, color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
        We don&rsquo;t have an account for you yet
      </Heading>
      <Text style={{ fontSize: 14, color: EMAIL_COLORS.foreground, margin: "0 0 24px" }}>
        {APP_NAME} is invite-only right now. Join the waiting list and we&rsquo;ll email you an
        invite code as soon as a spot opens up.
      </Text>
      <Button
        href={joinUrl}
        style={{
          backgroundColor: EMAIL_COLORS.accent,
          color: EMAIL_COLORS.accentForeground,
          fontSize: 14,
          fontWeight: 600,
          padding: "12px 24px",
          textDecoration: "none",
        }}
      >
        Join the waiting list
      </Button>
    </EmailLayout>
  );
}
