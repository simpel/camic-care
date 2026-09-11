import { AsyncLocalStorage } from "node:async_hooks";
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
import { getEmailSender } from "@/lib/email-sender";
import { isDevEnvironment } from "@/lib/environment";

// Dev-only side channel: the dev user switcher (app/api/dev/switch-user)
// signs in as seeded users via the magic-link flow without an inbox to
// check, so it tags its request and reads the token back out here instead
// of sending an email.
export const DEV_MAGIC_LINK_HEADER = "x-dev-user-switch";
/**
 * The channel a diverted magic-link token travels back on.
 *
 * **Why AsyncLocalStorage and not a `globalThis` slot.** This used to be two
 * `globalThis.__*MagicLinkToken` variables, written by `sendMagicLink` below
 * and read back by the caller after `signInMagicLink` resolved. That is a
 * single mutable slot shared by every concurrent request in the process, and
 * Vercel's Fluid Compute deliberately reuses one instance across concurrent
 * invocations — so two overlapping callers (the two invite/check-in crons, or
 * a cron overlapping an admin invite) interleaved their clear/write/read
 * sequences. The benign outcome was a spurious "failed to mint magic-link
 * token"; the malign one was reading the *other* caller's token and emailing
 * one user a sign-in link for another user's account.
 *
 * An AsyncLocalStorage store is per-async-context, so each mint gets its own
 * box and concurrency stops being a correctness question. Every mint must go
 * through `mintSystemMagicLinkToken`/`mintDevMagicLinkToken` below; nothing
 * else should know this exists.
 */
const magicLinkCapture = new AsyncLocalStorage<{ token?: string }>();

/** Diverts `token` into the caller's capture box. Returns false when there
 * is no box — i.e. the capture header was present but the request did not
 * come through a mint helper — in which case `sendMagicLink` falls through
 * and emails the link as normal rather than swallowing it. */
function divertMagicLinkToken(token: string): boolean {
  const box = magicLinkCapture.getStore();
  if (!box) return false;
  box.token = token;
  return true;
}

/** Runs one `signInMagicLink` call with its token diverted to this async
 * context instead of an inbox. */
async function mintCapturedToken(email: string, captureHeaders: Headers): Promise<string | null> {
  const box: { token?: string } = {};
  await magicLinkCapture.run(box, () =>
    auth.api.signInMagicLink({ body: { email }, headers: captureHeaders }),
  );
  return box.token ?? null;
}

/**
 * Mints a real magic-link token for `email` without Better Auth emailing its
 * own generic "Sign in" boilerplate, so a caller can embed the verify URL in
 * an email of its own (the invite, check-in, and session-invite sends all do).
 *
 * Returns `null` when CRON_SECRET isn't configured — the capture is gated on
 * it, so without one there is no way to authorize the diversion. Callers
 * treat `null` as a hard failure for that send.
 */
export async function mintSystemMagicLinkToken(email: string): Promise<string | null> {
  const captureHeaders = systemMagicLinkCaptureHeaders();
  if (!captureHeaders) return null;
  return mintCapturedToken(email, captureHeaders);
}

/**
 * The dev user switcher's counterpart: mints a token for a seeded account so
 * a local developer can become it without an inbox. Refuses outside a local
 * machine — checked here as well as at the call site, because the gate has to
 * live in the code path, not only in whether a button rendered.
 */
export async function mintDevMagicLinkToken(email: string): Promise<string | null> {
  if (!isDevEnvironment()) return null;
  const captureHeaders = new Headers(await headers());
  captureHeaders.set(DEV_MAGIC_LINK_HEADER, "1");
  return mintCapturedToken(email, captureHeaders);
}

// Production-safe counterpart of DEV_MAGIC_LINK_HEADER: lets server-side
// code (the check-in prompts cron, apps/web/app/api/cron/checkin-prompts/
// route.tsx) mint a real magic-link token for a user without Better Auth
// emailing its own generic "Sign in" boilerplate — the cron builds its own
// score-specific verify links and puts them in the weekly-checkin email
// instead. Gated on CRON_SECRET (not just a header *name*, unlike the dev
// variant, which only needs gating by isDevEnvironment()) since this plugin's
// sign-in endpoint is public HTTP surface: without a secret check here,
// anyone could hit /api/auth/sign-in/magic-link with this header and
// silently swallow another user's real sign-in email.
const SYSTEM_MAGIC_LINK_HEADER = "x-system-magic-link-capture";

/** Headers that authorize the next `sendMagicLink` call to divert its token
 * to the caller instead of emailing it, or `null` if CRON_SECRET isn't
 * configured (fails closed — callers must not proceed without a way to gate
 * this). Internal to `mintSystemMagicLinkToken`, which is what call sites
 * should use; the diversion only takes effect inside that helper's
 * AsyncLocalStorage context. */
function systemMagicLinkCaptureHeaders(): Headers | null {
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
        // Both diversions fail *open* — a capture header with no capture box
        // means the caller bypassed the mint helpers, and emailing the link is
        // a better outcome than discarding it into nothing.
        if (isDevEnvironment() && ctx?.headers?.get(DEV_MAGIC_LINK_HEADER)) {
          if (divertMagicLinkToken(token)) return;
        }
        const systemSecret = process.env.CRON_SECRET;
        if (systemSecret && ctx?.headers?.get(SYSTEM_MAGIC_LINK_HEADER) === systemSecret) {
          if (divertMagicLinkToken(token)) return;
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
 * `auth.api.getSession` wrapped in React's per-request `cache()`. **The
 * default way to read the session on the request path** — prefer it over
 * calling `auth.api.getSession` directly.
 *
 * There is no session cookie cache configured on `betterAuth` above, so every
 * `getSession` is a real round trip to Neon. A single authed page render used
 * to make three of them: the root layout, `getHeaderAccountData` inside it,
 * and then the page's own access gate. `cache()` collapses those to one for
 * the whole request.
 *
 * Safe in route handlers and server actions too — Next scopes React's cache
 * per request there as well — though each of those typically reads the
 * session once, so there is nothing to dedupe and either form is equivalent.
 * The reason to use this one everywhere anyway is that it removes the
 * judgement call, and with it the chance of a new component on a page that
 * already resolved the session quietly adding a fourth query.
 */
export const getCachedSession = cache(async () => auth.api.getSession({ headers: await headers() }));
