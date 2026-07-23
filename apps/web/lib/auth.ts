import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { anonymous, magicLink, mcp } from "better-auth/plugins";
import { Resend } from "resend";
import { prisma } from "@repo/db";

// Dev-only side channel: the dev user switcher (app/api/dev/switch-user)
// signs in as seeded users via the magic-link flow without an inbox to
// check, so it tags its request and reads the token back out here instead
// of sending an email.
export const DEV_MAGIC_LINK_HEADER = "x-dev-user-switch";
declare global {
  var __devMagicLinkToken: string | undefined;
  var __systemMagicLinkToken: string | undefined;
}

// Production-safe counterpart of DEV_MAGIC_LINK_HEADER: lets server-side
// code (the check-in prompts cron, apps/web/app/api/cron/checkin-prompts/
// route.tsx) mint a real magic-link token for a user without Better Auth
// emailing its own generic "Sign in" boilerplate — the cron builds its own
// score-specific verify links and puts them in the weekly-checkin email
// instead. Gated on CRON_SECRET (not just a header *name*, unlike the dev
// variant, which only needs gating by NODE_ENV) since this plugin's
// sign-in endpoint is public HTTP surface: without a secret check here,
// anyone could hit /api/auth/sign-in/magic-link with this header and
// silently swallow another user's real sign-in email.
const SYSTEM_MAGIC_LINK_HEADER = "x-system-magic-link-capture";

/** Headers that make the next `sendMagicLink` call capture its token into
 * `globalThis.__systemMagicLinkToken` instead of emailing it, or `null` if
 * CRON_SECRET isn't configured (fails closed — callers must not proceed
 * without a way to gate this). */
export function systemMagicLinkCaptureHeaders(): Headers | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null;
  return new Headers({ [SYSTEM_MAGIC_LINK_HEADER]: secret });
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  user: {
    additionalFields: {
      role: {
        type: "string",
        input: false,
        defaultValue: "user",
      },
    },
  },
  // Origins Better Auth accepts credentialed requests from (CSRF check
  // compares the request Origin against baseURL + these).
  //   - AUTH_TRUSTED_ORIGINS — comma-separated extras (see .env.example); in
  //     local dev set it to the MCP Inspector UI origin (http://localhost:6274)
  //     so its OAuth flow isn't rejected.
  //   - VERCEL_URL — the current deployment's own domain. On preview/branch
  //     deploys the browser origin is the *.vercel.app URL, not the apex
  //     BETTER_AUTH_URL, so same-origin auth calls would otherwise fail CSRF.
  trustedOrigins: [
    ...(process.env.AUTH_TRUSTED_ORIGINS?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean) ?? []),
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ],
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  plugins: [
    anonymous({
      // Better Auth hard-deletes the anonymous User row (cascading to all
      // its data) once the guest signs in for real — the identified user
      // gets a different id. Reassign tracked history to the new id here,
      // before that delete happens, or it's silently lost on conversion.
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        if (anonymousUser.user.id === newUser.user.id) return;
        await prisma.$transaction([
          prisma.techniqueUsage.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          prisma.mcpToolEvent.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          // Content-free crisis-safety audit rows (multiple per user over
          // time) — move them like the other multi-row history tables.
          prisma.crisisSignalEvent.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          prisma.conversationSummary.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          // Fixes a live bug: anonymous users' mood check-ins were previously
          // dropped on signup because nothing reassigned them before Better
          // Auth hard-deletes the anonymous User row.
          prisma.moodCheckin.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          prisma.chatThread.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          // Goals have no per-user-unique constraint, so reassign (don't
          // drop) them — same as mood check-ins/summaries above, not the
          // deleteMany branch used for unique-per-user cache tables below.
          prisma.goal.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          prisma.llmUsage.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          prisma.narrativeReport.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          // CheckinReminder rows have no per-user-unique constraint (many
          // per user over time), so reassign like narrativeReport above —
          // not the deleteMany branch used for the unique preference row.
          prisma.checkinReminder.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          prisma.weeklyCheckinPrompt.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
          }),
          // Insight, ReportPreference, CheckinReminderPreference, and
          // WeeklyCheckinPreference are unique-per-user (recomputable
          // caches / defaulted prefs) — reassigning could collide with rows
          // the new user already has, so drop the anonymous user's copies
          // instead of moving them.
          prisma.insight.deleteMany({
            where: { userId: anonymousUser.user.id },
          }),
          prisma.reportPreference.deleteMany({
            where: { userId: anonymousUser.user.id },
          }),
          prisma.checkinReminderPreference.deleteMany({
            where: { userId: anonymousUser.user.id },
          }),
          prisma.weeklyCheckinPreference.deleteMany({
            where: { userId: anonymousUser.user.id },
          }),
        ]);
      },
    }),
    magicLink({
      sendMagicLink: async ({ email, token, url }, ctx) => {
        if (
          process.env.NODE_ENV !== "production" &&
          ctx?.headers?.get(DEV_MAGIC_LINK_HEADER)
        ) {
          globalThis.__devMagicLinkToken = token;
          return;
        }
        const systemSecret = process.env.CRON_SECRET;
        if (systemSecret && ctx?.headers?.get(SYSTEM_MAGIC_LINK_HEADER) === systemSecret) {
          globalThis.__systemMagicLinkToken = token;
          return;
        }
        const resend = new Resend(process.env.RESEND_API_KEY);
        await resend.emails.send({
          from: process.env.EMAIL_FROM ?? "onboarding@resend.dev",
          to: email,
          subject: "Sign in",
          html: `<a href="${url}">Sign in</a>`,
        });
      },
    }),
    mcp({
      loginPage: "/sign-in",
    }),
  ],
});
