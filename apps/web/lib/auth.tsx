import { cache } from "react";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, magicLink, mcp } from "better-auth/plugins";
import { headers } from "next/headers";
import { after } from "next/server";
import { Resend } from "resend";
import { prisma } from "@repo/db";
import { consumeInviteForSignup, markInviteConsumedBy } from "@repo/db/queries";
import { activateProfileAccess } from "@repo/billing";
import { CONTACT_EMAIL } from "@/lib/contact-email";
import { getEmailSender } from "@/lib/email-sender";
import { isProduction } from "@/lib/is-production";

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
// variant, which only needs gating by isProduction()) since this plugin's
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
      banned: {
        type: "boolean",
        input: false,
        defaultValue: false,
      },
      banReason: {
        type: "string",
        input: false,
      },
      banExpires: {
        type: "date",
        input: false,
      },
      // The durable Profile every User resolves to (see
      // docs/decisions/profile-vs-user.md). Server-set only (`input: false`)
      // and populated by the `user.create.before` hook below — declared here
      // so Better Auth's adapter actually persists the column. Not marked
      // required: the hook always sets it and the DB column is NOT NULL, so
      // integrity is enforced without Better Auth demanding it from input.
      profileId: {
        type: "string",
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Account creation itself is never rejected for invite reasons —
        // magic-link and Google alike always get a real User + Profile row,
        // so an admin can see every sign-in attempt (including an uninvited
        // one) at /admin/users. `consumeInviteForSignup` still burns the
        // invite atomically when one exists; a signup with no active invite
        // just gets a Profile with nothing activated (no free tier, no
        // preference defaults) until `hasAccess` (packages/db/src/queries/
        // invites.ts) says otherwise — checked on every protected-page load
        // by apps/web/lib/require-app-access.ts, which self-heals the moment
        // an admin invites that email, without a separate reactivation step.
        before: async (user) => {
          const email = user.email?.toLowerCase();
          if (!email) {
            throw new APIError("BAD_REQUEST", { message: "An email is required to sign up." });
          }
          const outcome = await consumeInviteForSignup(email);

          // Mint a fresh Profile for every new User (Google or magic-link
          // alike) and attach it at creation time. All user-owned data hangs
          // off Profile, so this is what makes a User ownable. Seed the
          // profile's contact identity from the user's own email/name (a
          // social login gives us both up front; magic-link gives us only the
          // email, and the name is one of the things the intake conversation
          // asks for).
          const profile = await prisma.profile.create({
            data: { email: user.email ?? null, name: user.name ?? null },
          });
          if (outcome === "ok") {
            // Auto-enroll every genuinely-invited new profile in the $0/mo
            // free tier and give it its notification-preference defaults.
            // Deferred to `after()` (post-response) rather than awaited here
            // so Stripe's request latency never gates the request that
            // created the account. `activateProfileAccess` never throws.
            after(async () => {
              await activateProfileAccess(profile.id, user.email ?? null);
            });
          }
          return { data: { ...user, profileId: profile.id } };
        },
        // The invite gets burned in `before` (no User.id exists yet there),
        // so this backfills which account it actually produced once the row
        // is real — audit trail only, not part of the enforcement itself.
        after: async (createdUser) => {
          if (createdUser.email) {
            await markInviteConsumedBy(createdUser.email, createdUser.id);
          }
        },
      },
    },
  },
  // Origins Better Auth accepts credentialed requests from (CSRF check
  // compares the request Origin against baseURL + these).
  //   - AUTH_TRUSTED_ORIGINS — comma-separated extras (see env.example); in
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
    admin(),
    magicLink({
      // Security-critical, don't remove while on better-auth < 1.7.7: with the
      // default "plain", an OAuth `state` value is accepted as a magic-link
      // token, which signs an attacker in as any email they can name
      // (GHSA-965c-763c-88jm). `verification.storeIdentifier` must also stay
      // unset — hashing both stores reopens it.
      storeToken: "hashed",
      sendMagicLink: async ({ email, token, url }, ctx) => {
        if (
          !isProduction() &&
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

        // Every magic-link request gets the real sign-in link, invited or
        // not — access is enforced after sign-in completes (see
        // require-app-access.ts), not by withholding the email up front.
        // This is also what lets an uninvited attempt still create a real
        // User row (databaseHooks.user.create.before, above), which is what
        // makes it visible at /admin/users.
        const resend = new Resend(process.env.RESEND_API_KEY);
        await resend.emails.send({
          from: getEmailSender(),
          replyTo: CONTACT_EMAIL,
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

/**
 * `auth.api.getSession` wrapped in React's per-request `cache()` — for
 * server components that only need a `loggedIn` boolean (e.g. a technique
 * link's hover card, rendered many times per article page) and would
 * otherwise each fire their own session lookup. Every call within one
 * request shares the same underlying lookup; don't use this in a route
 * handler or server action, where there's no request-scoped render pass for
 * `cache()` to dedupe against — call `auth.api.getSession` directly there.
 */
export const getCachedSession = cache(async () => auth.api.getSession({ headers: await headers() }));
