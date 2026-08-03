import { Heading, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "@/lib/app-name";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type WaitlistConfirmationEmailProps = {
  /** Absolute URL to /privacy — stands in for the usual /profile/settings
   * footer link, since a waitlist signup has no account yet. */
  privacyUrl: string;
};

/**
 * Sent once, right after joining the pre-launch waitlist (see
 * app/waitlist/actions.tsx). One-time and not opt-out-able — same reasoning
 * as invite-code.tsx — it's a receipt for something the recipient just
 * asked for, not an ongoing mailing.
 */
export function WaitlistConfirmationEmail({ privacyUrl }: WaitlistConfirmationEmailProps) {
  return (
    <EmailLayout
      previewText={`You're on the ${APP_NAME} waiting list`}
      settingsUrl={privacyUrl}
      settingsLabel="Privacy"
      disclaimer={`You're receiving this because you joined the ${APP_NAME} waiting list.`}
    >
      <Heading style={{ fontSize: 20, color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
        You&rsquo;re on the list
      </Heading>
      <Text style={{ fontSize: 14, color: EMAIL_COLORS.foreground, margin: 0 }}>
        We&rsquo;re letting people in a few at a time. We&rsquo;ll email you an invite code as
        soon as a spot opens up &mdash; no need to do anything else in the meantime.
      </Text>
    </EmailLayout>
  );
}
