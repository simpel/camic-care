import { betterAuth } from 'better-auth'
import { admin, anonymous, magicLink, mcp } from 'better-auth/plugins'
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { getDb } from '@therapy/db'
import { user, session, account, verification, oauthApplication, oauthAccessToken, oauthConsent } from '@therapy/db'
import { createEmailSender } from './email.js'

export function createAuth(env: Env, baseURL: string) {
  const db = getDb(env.DB!)
  const email = createEmailSender(env.RESEND_API_KEY)

  return betterAuth({
    session: {
      expiresIn: 60 * 60 * 24 * 30,
    },
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: { user, session, account, verification, oauthApplication, oauthAccessToken, oauthConsent },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    trustedOrigins: [env.WEB_ORIGIN ?? 'http://localhost:4321'],
    plugins: [
      // `resource` binds issued tokens to the MCP resource server (RFC 8707 / 9728).
      // It surfaces in the protected-resource metadata so clients know which
      // server the token is for. Falls back to the local MCP worker in dev.
      mcp({
        loginPage: '/connect',
        resource: env.MCP_RESOURCE_URL ?? 'http://localhost:8787/mcp',
      }),
      admin(),
      anonymous(),
      magicLink({
        sendMagicLink: async ({ email: to, url }) => {
          await email.sendMagicLink(to, url)
        },
        expiresIn: 60 * 60,
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (newUser) => {
            const existing = await db.select({ id: user.id }).from(user).limit(1)
            return { data: { ...newUser, role: existing.length === 0 ? 'admin' : 'user' } }
          },
        },
      },
    },
    advanced: {
      cookies: {
        session_token: {
          attributes: {
            ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
            sameSite: 'lax' as const,
            secure: !!env.COOKIE_DOMAIN,
          },
        },
      },
    },
  })
}
