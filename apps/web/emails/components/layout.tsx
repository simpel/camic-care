import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "@/lib/app-name";

/**
 * Shared shell for every transactional email in this app. Inline styles
 * only — email clients strip <style> blocks and ignore most CSS, so every
 * value here has to survive being read as an inline `style` attribute.
 *
 * Colors are lifted straight from .design-system.md's light-mode tokens
 * (email has no dark-mode media query support worth relying on, so this
 * always renders the light palette). Font stack is a system/web-safe
 * sans-serif — the site's Poppins/Fraunces webfonts can't be loaded inside
 * an email client, so this deliberately does not try.
 */
export const EMAIL_FONT_STACK =
  '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

export const EMAIL_COLORS = {
  background: "#6FB8D9",
  surface: "#FDF8EC",
  foreground: "#16323D",
  mutedForeground: "#3B5A66",
  border: "#B7DCEA",
  accent: "#E8622C",
  accentForeground: "#FFFFFF",
} as const;

export type EmailLayoutProps = {
  /** Preview text shown in inbox lists before the email is opened. */
  previewText: string;
  /** Absolute URL to /profile/settings (email preferences). */
  settingsUrl: string;
  /**
   * Absolute, HMAC-signed one-click unsubscribe URL for this recipient.
   * Omit for a **transactional** email that isn't opt-out-able — a billing or
   * usage notice about the plan someone is paying for isn't a mailing they can
   * leave, and offering "unsubscribe" on one would either be a lie or would
   * suppress account-critical mail. Every *marketing-adjacent* email (reports,
   * check-in prompts, session invites) must pass one.
   */
  unsubscribeUrl?: string;
  /** Absolute URL to an explainer article (e.g. /learn/progress-reports).
   * Omit to drop the "How this works" footer link — not every email type
   * has a dedicated article to point at. */
  learnUrl?: string;
  /** Footer link label for the settings link. Defaults to the report
   * wording; other email types override it. */
  settingsLabel?: string;
  /** Footer disclaimer line. Defaults to the report recap disclaimer;
   * other email types pass their own non-clinical footer copy. */
  disclaimer?: React.ReactNode;
  children: React.ReactNode;
};

const DEFAULT_DISCLAIMER = (
  <>
    This is an automated recap of your own logged activity in the app. It isn&rsquo;t a
    diagnosis, clinical advice, or a substitute for care from a qualified professional.
  </>
);

export function EmailLayout({
  previewText,
  settingsUrl,
  unsubscribeUrl,
  learnUrl,
  settingsLabel = "Report settings",
  disclaimer = DEFAULT_DISCLAIMER,
  children,
}: EmailLayoutProps) {
  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body
        style={{
          backgroundColor: EMAIL_COLORS.background,
          fontFamily: EMAIL_FONT_STACK,
          margin: 0,
          padding: "32px 16px",
        }}
      >
        <Container
          style={{
            backgroundColor: EMAIL_COLORS.surface,
            border: `2px solid ${EMAIL_COLORS.border}`,
            maxWidth: 560,
            margin: "0 auto",
            padding: 0,
          }}
        >
          <Section
            style={{
              padding: "24px 32px",
              borderBottom: `2px solid ${EMAIL_COLORS.border}`,
            }}
          >
            <Text
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: EMAIL_COLORS.foreground,
                margin: 0,
              }}
            >
              {APP_NAME}
            </Text>
          </Section>

          <Section style={{ padding: "32px" }}>{children}</Section>

          <Hr style={{ borderColor: EMAIL_COLORS.border, margin: 0 }} />

          <Section style={{ padding: "24px 32px" }}>
            <Text
              style={{
                fontSize: 12,
                lineHeight: "1.5",
                color: EMAIL_COLORS.mutedForeground,
                margin: "0 0 12px",
              }}
            >
              {disclaimer}
            </Text>
            <Text style={{ fontSize: 12, color: EMAIL_COLORS.mutedForeground, margin: 0 }}>
              <Link href={settingsUrl} style={{ color: EMAIL_COLORS.accent }}>
                {settingsLabel}
              </Link>
              {learnUrl && (
                <>
                  {" · "}
                  <Link href={learnUrl} style={{ color: EMAIL_COLORS.accent }}>
                    How this works
                  </Link>
                </>
              )}
              {unsubscribeUrl && (
                <>
                  {" · "}
                  <Link href={unsubscribeUrl} style={{ color: EMAIL_COLORS.accent }}>
                    Unsubscribe
                  </Link>
                </>
              )}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
