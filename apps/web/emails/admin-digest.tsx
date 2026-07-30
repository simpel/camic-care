import { Heading, Text } from "@react-email/components";
import * as React from "react";
import { APP_NAME } from "@/lib/app-name";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type AdminDigestRow = {
  label: string;
  /** Already-formatted value, e.g. "12", "$126", "3 (+1)". */
  value: string;
};

export type AdminDigestEmailProps = {
  /** Absolute URL to /admin/dashboard. */
  dashboardUrl: string;
  /** Human label for the activity window, e.g. "Jul 29 - Jul 30". */
  windowLabel: string;
  /** Only the rows that had activity or changed since the last digest —
   * see app/api/cron/admin-digest, which never sends an email at all when
   * this would be empty. */
  rows: AdminDigestRow[];
};

/**
 * Daily rollup sent to every `User.role === "admin"` address, replacing the
 * old per-signup waitlist notification. Only rows with something to report
 * are included, and the cron skips the send entirely on a quiet day — see
 * app/api/cron/admin-digest/route.tsx.
 */
export function AdminDigestEmail({ dashboardUrl, windowLabel, rows }: AdminDigestEmailProps) {
  return (
    <EmailLayout
      previewText={`Daily activity: ${rows.map((row) => `${row.label} ${row.value}`).join(", ")}`}
      settingsUrl={dashboardUrl}
      settingsLabel="Admin dashboard"
      disclaimer={`You're receiving this because you're a ${APP_NAME} admin.`}
    >
      <Heading style={{ fontSize: 20, color: EMAIL_COLORS.foreground, margin: "0 0 4px" }}>
        Daily activity
      </Heading>
      <Text style={{ fontSize: 13, color: EMAIL_COLORS.mutedForeground, margin: "0 0 20px" }}>
        {windowLabel}
      </Text>
      {rows.map((row) => (
        <Text
          key={row.label}
          style={{ fontSize: 14, color: EMAIL_COLORS.foreground, margin: "0 0 8px" }}
        >
          {row.label}: <strong>{row.value}</strong>
        </Text>
      ))}
    </EmailLayout>
  );
}
