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
  // MCP Inspector's UI (localhost:6274) needs to be trusted so its
  // credentialed requests during the OAuth flow aren't CORS-blocked.
  trustedOrigins:
    process.env.NODE_ENV !== "production" ? ["http://localhost:6274"] : undefined,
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
          prisma.conversationSummary.updateMany({
            where: { userId: anonymousUser.user.id },
            data: { userId: newUser.user.id },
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
