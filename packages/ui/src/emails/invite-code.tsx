import { Button, Heading, Section, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "./lib/app-name";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type InviteCodeEmailProps = {
  /** Absolute magic-link verify URL (Better Auth's `/api/auth/magic-link/
   * verify?token=...&callbackURL=...`), minted server-side at invite time
   * (see app/api/admin/waitlist/[id]/invite/route.tsx) so this single click
   * signs the recipient straight in — no separate redeem page, no second
   * email. */
  verifyUrl: string;
  /** Absolute URL to /privacy — stands in for the usual /profile/settings
   * footer link, since a waitlist recipient has no account yet. */
  privacyUrl: string;
  /** Optional personal note the admin wrote at send time. */
  note?: string;
};

/**
 * Sent when an admin hands a waitlist signup an invite (see
 * app/api/admin/waitlist/[id]/invite/route.tsx). One-time and not
 * opt-out-able — same reasoning as usage-alert.tsx's transactional emails —
 * since it's the thing that lets the recipient in, not an ongoing mailing.
 */
export function InviteCodeEmail({ verifyUrl, privacyUrl, note }: InviteCodeEmailProps) {
  return (
    <EmailLayout
      previewText="You're in — click to sign in"
      settingsUrl={privacyUrl}
      settingsLabel="Privacy"
      disclaimer={`You're receiving this because you joined the ${APP_NAME} waiting list.`}
    >
      <Heading style={{ fontSize: 20, color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
        You&rsquo;re in
      </Heading>
      <Text style={{ fontSize: 14, color: EMAIL_COLORS.foreground, margin: "0 0 24px" }}>
        A spot opened up. Click below to sign in and start using {APP_NAME}.
      </Text>
      {note && (
        <Text
          style={{
            fontSize: 14,
            color: EMAIL_COLORS.mutedForeground,
            margin: "0 0 24px",
            fontStyle: "italic",
          }}
        >
          {note}
        </Text>
      )}
      <Section
        style={{
          backgroundColor: "rgba(232, 67, 43, 0.15)",
          borderRadius: 10,
          padding: "24px",
          textAlign: "center",
          margin: "0 0 24px",
        }}
      >
        <Button
          href={verifyUrl}
          style={{
            backgroundColor: EMAIL_COLORS.accent,
            color: EMAIL_COLORS.accentForeground,
            fontSize: 14,
            fontWeight: 600,
            padding: "12px 24px",
            textDecoration: "none",
          }}
        >
          Enter {APP_NAME}
        </Button>
      </Section>
    </EmailLayout>
  );
}
