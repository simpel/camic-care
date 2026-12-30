import { mcp } from "@better-auth/mcp";
import { prisma } from "@camic/db";
import { required } from "@camic/server";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { bearer, emailOTP, jwt } from "better-auth/plugins";
import { sendSignInCode } from "./email.ts";

const API_URL = required("API_URL");
const MCP_URL = required("MCP_URL");
/** Third-party clients register themselves the first time they connect. Off unless someone may connect one. */
const thirdParties = !!process.env.THIRD_PARTY_EMAILS;

export const AUTH_PATH = "/auth";
const issuer = API_URL + AUTH_PATH;

const TEN_MINUTES = 10 * 60;
const DAY = 24 * 60 * 60;

export const auth = betterAuth({
  baseURL: API_URL,
  basePath: AUTH_PATH,
  secret: required("BETTER_AUTH_SECRET"),
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  session: { expiresIn: 180 * DAY, updateAge: DAY },
  advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } },
  plugins: [
    // The app sends its session as a token in a header instead of a cookie.
    bearer({ requireSignature: true }),
    emailOTP({
      otpLength: 6,
      expiresIn: TEN_MINUTES,
      storeOTP: "hashed",
      sendVerificationOTP: ({ email, otp }) => sendSignInCode(email, otp),
    }),
    jwt({ jwt: { issuer }, disableSettingJwtHeader: true }),
    mcp({
      loginPage: "/sign-in",
      consentPage: "/consent",
      resource: MCP_URL,
      // Prisma can't store a missing list, so the scopes have to be spelled out.
      resources: [{ identifier: MCP_URL, allowedScopes: ["openid", "offline_access"], accessTokenTtl: 15 * 60 }],
      scopes: ["openid", "offline_access"],
      allowDynamicClientRegistration: thirdParties,
      allowUnauthenticatedClientRegistration: thirdParties,
    }),
  ],
});

/** A short-lived pass for our own app to the MCP service. Only this server can sign one, and only for a session. */
export async function appToken(userId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + 15 * 60;
  const { token } = await auth.api.signJWT({ body: { payload: { sub: userId, aud: MCP_URL, iat: expiresAt - 15 * 60, exp: expiresAt, channel: "app" } } });
  return { token, expiresAt: new Date(expiresAt * 1000).toISOString(), url: MCP_URL };
}
