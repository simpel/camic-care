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
        // Mint a fresh Profile for every new User (anonymous guest, Google, or
        // magic-link alike) and attach it at creation time. All user-owned
        // data hangs off Profile, so this is what makes a User ownable. Seed
        // the profile's contact identity from the user's own email/name (a
        // social login gives us both up front — prefilling onboarding); an
        // anonymous guest's placeholder values get overwritten from the real
        // user on conversion (onLinkAccount below).
        before: async (user) => {
          const profile = await prisma.profile.create({
            data: { email: user.email ?? null, name: user.name ?? null },
          });
          return { data: { ...user, profileId: profile.id } };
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
    anonymous({
      // A guest's history lives on their Profile, not their User row, so
      // converting to a real account is just re-pointing the new User at the
      // guest's Profile — no per-table data migration. (See
      // docs/decisions/profile-vs-user.md.)
      //
      // Keep the anonymous User row on conversion instead of hard-deleting it:
      // its Better Auth session and, crucially, its MCP OAuth access token
      // hang off that row, so deleting it would break a connected MCP client
      // and force a re-auth. Kept, the token stays valid and — because its
      // user still resolves to the (now shared) Profile — keeps reaching the
      // same data. The lingering anon user is just an extra credential on the
      // profile; the crons filter it out (isAnonymous) and the browser uses
      // the real user's session.
      disableDeleteAnonymousUser: true,
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        if (anonymousUser.user.id === newUser.user.id) return;
        // Read the profile ids fresh rather than trusting the passed user
        // objects to carry our custom column.
        const [anon, fresh] = await Promise.all([
          prisma.user.findUnique({
            where: { id: anonymousUser.user.id },
            select: { profileId: true },
          }),
          prisma.user.findUnique({
            where: { id: newUser.user.id },
            select: { profileId: true },
          }),
        ]);
        if (!anon || !fresh || anon.profileId === fresh.profileId) return;
        await prisma.$transaction([
          // The guest's Profile owns all the accumulated data — hand it to the
          // real user.
          prisma.user.update({
            where: { id: newUser.user.id },
            data: { profileId: anon.profileId },
          }),
          // Overwrite the guest Profile's placeholder contact identity with the
          // real user's. Leaves onboardedAt untouched (null for a guest), so
          // the /you layout still routes the freshly-converted user through
          // onboarding to confirm their name and email preferences.
          prisma.profile.update({
            where: { id: anon.profileId },
            data: { email: newUser.user.email ?? null, name: newUser.user.name ?? null },
          }),
          // The empty Profile minted for the real user at signup is now
          // orphaned (no users, no data) — drop it.
          prisma.profile.delete({ where: { id: fresh.profileId } }),
        ]);
        // The anonymous User row is kept (disableDeleteAnonymousUser above),
        // so its MCP OAuth token stays valid and now resolves to the shared
        // Profile — a connected MCP client keeps working across the conversion
        // with no re-auth. Both users (the kept anon one and the new real one)
        // point at the same Profile.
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
