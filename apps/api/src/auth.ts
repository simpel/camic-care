import { betterAuth } from 'better-auth'
import { admin } from 'better-auth/plugins'

type Env = {
  DB: D1Database
  BETTER_AUTH_SECRET: string
  COOKIE_DOMAIN?: string
  WEB_ORIGIN?: string
}

export function createAuth(env: Env, baseURL: string) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    trustedOrigins: [env.WEB_ORIGIN ?? 'http://localhost:4321'],
    emailAndPassword: { enabled: true },
    plugins: [admin()],
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const result = await env.DB
              .prepare('SELECT COUNT(*) as count FROM "user"')
              .first<{ count: number }>()
            return { data: { ...user, role: result?.count === 0 ? 'admin' : 'user' } }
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
