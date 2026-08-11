import { cache } from "react";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, magicLink, mcp } from "better-auth/plugins";
import { headers } from "next/headers";
import { after } from "next/server";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { prisma } from "@repo/db";
import {
  consumeInviteForSignup,
  hasActiveInvite,
  markInviteConsumedBy,
  seedProfileDefaults,
} from "@repo/db/queries";
import { enrollFreeTier } from "@repo/billing";
import { WaitlistJoinPromptEmail } from "@repo/ui/emails/waitlist-join-prompt";
import { getEmailSender } from "@/lib/email-sender";
import { waitlistJoinUrl } from "@/lib/waitlist-join-link";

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
        // The actual invite-gate enforcement (see docs/decisions on the
        // Notion/Superhuman-style refactor): reject account creation outright
        // for any email without an active, unconsumed InviteCode — magic-link
        // and Google alike, since this hook fires for both. This replaces the
        // old proxy.ts page-visit gate; there is no other checkpoint, so this
        // throw is what makes signup actually invite-only.
        before: async (user) => {
          const email = user.email?.toLowerCase();
          if (!email) {
            throw new APIError("BAD_REQUEST", { message: "An email is required to sign up." });
          }
          const outcome = await consumeInviteForSignup(email);
          if (outcome !== "ok") {
            // `code` (not just `message`) is what makes the Google OAuth
            // callback (callback.mjs) redirect to `errorCallbackURL` with
            // `?error=NOT_INVITED` instead of surfacing a raw 500 — see
            // sign-in-form.tsx's `handleGoogle`. The magic-link plugin's
            // verify endpoint has no equivalent catch, so that path is
            // handled separately by inspecting the raw response for this
            // exact `{code}` shape — see app/api/auth/[...all]/route.ts's
            // `redirectMagicLinkRejection`.
            throw new APIError("FORBIDDEN", {
              code: "NOT_INVITED",
              message: "This email hasn't been invited yet.",
            });
          }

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
          // Auto-enroll every new profile in the $0/mo free tier and give it
          // its notification-preference defaults, since this hook is the one
          // chokepoint every Profile is minted through — there's no
          // onboarding form to carry either of them anymore.
          // Deferred to `after()` (post-response) rather than awaited here
          // so Stripe's request latency never gates the request that created
          // the account. `enrollFreeTier` never throws — a profile that
          // fails enrollment is simply unpaid/empty, which every downstream
          // check already handles. `seedProfileDefaults` can, so it's caught:
          // a missing preference row costs someone a weekly email, and is not
          // worth failing a signup over.
          after(async () => {
            await enrollFreeTier(profile.id, user.email ?? null);
            try {
              await seedProfileDefaults(profile.id);
            } catch (err) {
              console.error("[auth] failed to seed profile defaults", err);
            }
          });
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
    admin(),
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
        const normalizedEmail = email.toLowerCase();
        const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });

        // Every magic-link request gets *an* email — the product is
        // invite-gated (databaseHooks.user.create.before, below), but an
        // uninvited address shouldn't be sent a sign-in link that's only
        // going to be rejected the moment it's clicked. Existing accounts
        // always get the real sign-in link regardless of invite state
        // (this is a login, not a signup).
        if (!existingUser && !(await hasActiveInvite(normalizedEmail))) {
          const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(
            /\/$/,
            "",
          );
          const html = await render(
            <WaitlistJoinPromptEmail
              joinUrl={waitlistJoinUrl(normalizedEmail)}
              privacyUrl={`${appBase}/privacy`}
            />,
          );
          await resend.emails.send({
            from: getEmailSender(),
            to: email,
            subject: "Join the waiting list",
            html,
          });
          return;
        }

        await resend.emails.send({
          from: getEmailSender(),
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
