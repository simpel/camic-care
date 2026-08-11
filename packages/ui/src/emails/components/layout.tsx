import { Body, Container, Font, Head, Html, Img, Link, Preview, Section, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "../lib/app-name";

// Email clients strip inline <svg> unpredictably (Outlook, Gmail's app all
// do), so the brand mark (packages/ui/src/components/symbol.tsx, kept in
// sync by hand — email templates can't import a React component into an
// <Img src>) is embedded as a base64 data URI <Img> instead, the one
// delivery method with broad email-client support for a vector-drawn mark.
// The wordmark next to it is real text, not part of the image. btoa (not
// Buffer) so this also runs in Storybook/browser, not just Node.
const SYMBOL_SVG = `<svg viewBox="0 0 29 29" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9.21919 10.7821C13.3703 10.1327 17.2619 12.9714 17.9113 17.1224C18.5607 21.2736 15.722 25.1652 11.5709 25.8146C7.4198 26.464 3.5282 23.6252 2.87881 19.4741C2.22941 15.3231 5.06813 11.4315 9.21919 10.7821Z" fill="url(#a)"/><path d="M22.0054 19.6663C18.4215 23.2502 12.611 23.2502 9.02713 19.6663C5.44324 16.0824 5.44315 10.2718 9.02707 6.68791C12.611 3.10401 18.4216 3.10405 22.0055 6.68793C25.5894 10.2718 25.5893 16.0824 22.0054 19.6663Z" fill="url(#b)"/><defs><linearGradient id="a" x1="2.87881" y1="19.4741" x2="17.9113" y2="17.1224" gradientUnits="userSpaceOnUse"><stop/><stop offset="1" stop-color="white"/></linearGradient><linearGradient id="b" x1="22.0055" y1="6.68793" x2="9.02713" y2="19.6663" gradientUnits="userSpaceOnUse"><stop/><stop offset="1" stop-color="white"/></linearGradient></defs></svg>`;
const SYMBOL_DATA_URI = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(SYMBOL_SVG)))}`;
const [APP_NAME_FIRST, ...APP_NAME_REST] = APP_NAME.split(" ");
const APP_NAME_SECOND = APP_NAME_REST.join(" ");

/**
 * Shared shell for every transactional email in this app. Inline styles
 * only — email clients strip <style> blocks and ignore most CSS, so every
 * value here has to survive being read as an inline `style` attribute.
 *
 * Colors are lifted straight from apps/web/app/globals.css's :root (light)
 * tokens — the live site palette, not .design-system.md (that doc predates
 * the current neutral/orange theme and was never applied). Email has no
 * dark-mode media query support worth relying on, so this always renders
 * the light palette. Font is Inter (the wordmark's font, see
 * packages/ui/src/components/brand-image.tsx), loaded from Google Fonts via
 * <Font> — clients that block remote fonts fall back to the system stack.
 */
export const EMAIL_FONT_STACK =
  'Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

export const EMAIL_COLORS = {
  background: "#FFFFFF",
  foreground: "#18181B",
  mutedForeground: "#71717A",
  accent: "#E8432B",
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
  /** Absolute URL to an explainer article (e.g.
   * /library/articles/progress-reports). Omit to drop the "How this works"
   * footer link — not every email type has a dedicated article to point at. */
  articleUrl?: string;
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
  articleUrl,
  settingsLabel = "Report settings",
  disclaimer = DEFAULT_DISCLAIMER,
  children,
}: EmailLayoutProps) {
  return (
    <Html>
      <Head>
        <Font
          fontFamily="Inter"
          fallbackFontFamily="Helvetica"
          webFont={{
            url: "https://fonts.gstatic.com/s/inter/v18/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMa1ZL7.woff2",
            format: "woff2",
          }}
          fontWeight={400}
          fontStyle="normal"
        />
      </Head>
      <Preview>{previewText}</Preview>
      <Body
        style={{
          backgroundColor: EMAIL_COLORS.background,
          fontFamily: EMAIL_FONT_STACK,
          margin: 0,
          padding: "32px 16px",
        }}
      >
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: 0 }}>
          <Section style={{ padding: "0 8px 24px" }}>
            <Img
              src={SYMBOL_DATA_URI}
              width={24}
              height={24}
              alt=""
              style={{ verticalAlign: "middle", display: "inline-block" }}
            />
            <span style={{ fontSize: 18, marginLeft: 8, verticalAlign: "middle", color: EMAIL_COLORS.foreground }}>
              <span style={{ fontWeight: 700 }}>{APP_NAME_FIRST}</span>
              {APP_NAME_SECOND && <span style={{ fontWeight: 100 }}>{APP_NAME_SECOND}</span>}
            </span>
          </Section>

          <Section style={{ padding: "0 8px 32px" }}>{children}</Section>

          <Section style={{ padding: "0 8px" }}>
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
              {articleUrl && (
                <>
                  {" · "}
                  <Link href={articleUrl} style={{ color: EMAIL_COLORS.accent }}>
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
