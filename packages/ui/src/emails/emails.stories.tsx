import * as React from "react";
import { render } from "@react-email/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReportContent } from "@repo/ai/reports";
import { AdminDigestEmail, type AdminDigestEmailProps } from "./admin-digest";
import { CheckinEmail, type CheckinEmailProps } from "./checkin-email";
import { InviteCodeEmail, type InviteCodeEmailProps } from "./invite-code";
import { ProgressReportEmail, type ProgressReportEmailProps } from "./progress-report";
import { SessionInviteEmail, type SessionInviteEmailProps } from "./session-invite";
import { UsageAlertEmail, type UsageAlertEmailProps } from "./usage-alert";
import { WaitlistConfirmationEmail, type WaitlistConfirmationEmailProps } from "./waitlist-confirmation";
import { WaitlistJoinPromptEmail, type WaitlistJoinPromptEmailProps } from "./waitlist-join-prompt";

/**
 * Every transactional/marketing email template lives in @repo/ui/emails so
 * the whole set can be previewed here without spinning up the web app or
 * sending real mail through Resend.
 *
 * Each template's root is `@react-email/components`'s <Html>, which renders
 * a literal <html> tag — mounting that directly into Storybook's own DOM
 * (as any normal component) nests <html> inside a <div> and the browser
 * silently discards it (React logs a hydration-nesting error, the canvas
 * just shows an empty EmailLayout background). So instead of rendering the
 * component tree live, EmailPreview renders it to a static HTML string with
 * the same `render()` Resend calls at send time, and drops that string into
 * an isolated <iframe> — the same trick react-email's own dev server uses.
 */
function EmailPreview({ children }: { children: React.ReactElement }) {
  const [html, setHtml] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [height, setHeight] = React.useState(600);

  React.useEffect(() => {
    let cancelled = false;
    render(children)
      .then((result) => {
        if (!cancelled) {
          setHtml(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [children]);

  if (error) {
    return (
      <div style={{ padding: 24, color: "#e53e3e", fontFamily: "sans-serif" }}>
        <strong>Error rendering email preview:</strong>
        <pre style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{error}</pre>
      </div>
    );
  }

  if (!html) return null;

  return (
    <iframe
      title="Email preview"
      srcDoc={html}
      onLoad={(e) => {
        const doc = e.currentTarget.contentDocument;
        if (doc) setHeight(doc.documentElement.scrollHeight);
      }}
      style={{
        display: "block",
        width: "100%",
        maxWidth: 600,
        height,
        margin: "24px auto",
        border: "none",
      }}
    />
  );
}

const meta = {
  title: "Emails",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const AdminDigest: StoryObj<AdminDigestEmailProps> = {
  args: {
    dashboardUrl: "https://example.com/admin/dashboard",
    windowLabel: "Jul 29 - Jul 30",
    rows: [
      { label: "New signups", value: "12" },
      { label: "Waitlist joins", value: "8 (+3)" },
      { label: "Revenue", value: "$126" },
    ],
  },
  render: (args) => (
    <EmailPreview>
      <AdminDigestEmail {...args} />
    </EmailPreview>
  ),
};

export const CheckIn: StoryObj<CheckinEmailProps> = {
  name: "Check-in",
  args: {
    periodLabel: "today",
    scoreUrls: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, "#"])),
    settingsUrl: "https://example.com/profile/settings",
    unsubscribeUrl: "https://example.com/unsubscribe?token=demo",
  },
  render: (args) => (
    <EmailPreview>
      <CheckinEmail {...args} />
    </EmailPreview>
  ),
};

export const InviteCode: StoryObj<InviteCodeEmailProps> = {
  args: {
    code: "CAMIC-7F3K9",
    redeemUrl: "https://example.com/invite?code=CAMIC-7F3K9",
    privacyUrl: "https://example.com/privacy",
    note: "Welcome — glad to have you.",
  },
  render: (args) => (
    <EmailPreview>
      <InviteCodeEmail {...args} />
    </EmailPreview>
  ),
};

const reportContent: ReportContent = {
  subject: "A steady week, with sleep trending up",
  greeting: "Here's a look at the past week, based on what you've logged.",
  sections: [
    {
      heading: "Themes & topics",
      body: "Work stress came up less this week than in the previous two — a pattern worth noticing.",
      articleSlug: "themes-and-topics",
    },
    {
      heading: "Mood patterns",
      body: "Your ratings were highest on weekday mornings and dipped slightly on Sunday evenings.",
      articleSlug: "mood-patterns",
    },
    {
      heading: "Technique effectiveness",
      body: "Box breathing sessions were followed by a noticeably better mood within 48 hours.",
      articleSlug: "technique-effectiveness",
    },
  ],
  encouragement: "Small, steady check-ins like these add up — keep it going.",
};

export const ProgressReport: StoryObj<ProgressReportEmailProps> = {
  args: {
    content: reportContent,
    periodLabel: "the week of Jul 28 through Aug 3",
    dashboardUrl: "https://example.com/",
    settingsUrl: "https://example.com/profile/settings",
    unsubscribeUrl: "https://example.com/unsubscribe?token=demo",
  },
  argTypes: {
    content: { control: "object" },
  },
  render: (args) => (
    <EmailPreview>
      <ProgressReportEmail {...args} />
    </EmailPreview>
  ),
};

export const SessionInvite: StoryObj<SessionInviteEmailProps> = {
  args: {
    emailBody:
      "Your check-ins this week mention trouble sleeping a few nights in a row. Want to talk through what might be behind it?",
    ctaUrl: "https://example.com/?invite=demo",
    settingsUrl: "https://example.com/profile/settings",
    unsubscribeUrl: "https://example.com/unsubscribe?token=demo",
  },
  render: (args) => (
    <EmailPreview>
      <SessionInviteEmail {...args} />
    </EmailPreview>
  ),
};

export const UsageAlert: StoryObj<UsageAlertEmailProps> = {
  args: {
    creditsBalance: 12,
    tierCredits: 100,
    periodEndLabel: "Aug 15",
    billingUrl: "https://example.com/profile/billing",
    settingsUrl: "https://example.com/profile/settings",
  },
  render: (args) => (
    <EmailPreview>
      <UsageAlertEmail {...args} />
    </EmailPreview>
  ),
};

export const WaitlistConfirmation: StoryObj<WaitlistConfirmationEmailProps> = {
  args: {
    privacyUrl: "https://example.com/privacy",
  },
  render: (args) => (
    <EmailPreview>
      <WaitlistConfirmationEmail {...args} />
    </EmailPreview>
  ),
};

export const WaitlistJoinPrompt: StoryObj<WaitlistJoinPromptEmailProps> = {
  args: {
    joinUrl: "https://example.com/api/waitlist/join?token=demo",
    privacyUrl: "https://example.com/privacy",
  },
  render: (args) => (
    <EmailPreview>
      <WaitlistJoinPromptEmail {...args} />
    </EmailPreview>
  ),
};
