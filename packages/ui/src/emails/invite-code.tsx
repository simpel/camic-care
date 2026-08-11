import { Button, Heading, Section, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "./lib/app-name";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type InviteCodeEmailProps = {
  /** Unformatted code, as stored (packages/db/src/queries/invites.ts) —
   * emailed as-is rather than reformatted with a display separator. */
  code: string;
  /** Absolute URL to /invite?code=..., prefilling the redeem form. */
  redeemUrl: string;
  /** Absolute URL to /privacy — stands in for the usual /profile/settings
   * footer link, since a waitlist recipient has no account yet. */
  privacyUrl: string;
  /** Optional personal note the admin wrote at send time. */
  note?: string;
};

/**
 * Sent when an admin hands a waitlist signup an invite code (see
 * app/api/admin/waitlist/[id]/invite/route.tsx). One-time and not
 * opt-out-able — same reasoning as usage-alert.tsx's transactional emails —
 * since it's the thing that lets the recipient in, not an ongoing mailing.
 */
export function InviteCodeEmail({ code, redeemUrl, privacyUrl, note }: InviteCodeEmailProps) {
  return (
    <EmailLayout
      previewText="You're in: here's your invite code"
      settingsUrl={privacyUrl}
      settingsLabel="Privacy"
      disclaimer={`You're receiving this because you joined the ${APP_NAME} waiting list.`}
    >
      <Heading style={{ fontSize: 20, color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
        You&rsquo;re in
      </Heading>
      <Text style={{ fontSize: 14, color: EMAIL_COLORS.foreground, margin: "0 0 24px" }}>
        A spot opened up. Use the code below to start using {APP_NAME}.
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
        <Text
          style={{
            fontFamily: "monospace",
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: 4,
            color: EMAIL_COLORS.accent,
            textAlign: "center",
            margin: "0 0 20px",
          }}
        >
          {code}
        </Text>
        <Button
          href={redeemUrl}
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
