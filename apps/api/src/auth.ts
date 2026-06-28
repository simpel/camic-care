import { betterAuth } from 'better-auth'
import { admin } from 'better-auth/plugins'
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { getDb } from './db/drizzle.js'
import { user, session, account, verification } from './db/schema.js'

type Env = {
  DB: D1Database
  BETTER_AUTH_SECRET: string
  COOKIE_DOMAIN?: string
  WEB_ORIGIN?: string
}

export function createAuth(env: Env, baseURL: string) {
  const db = getDb(env.DB)

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: { user, session, account, verification },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    trustedOrigins: [env.WEB_ORIGIN ?? 'http://localhost:4321'],
    emailAndPassword: { enabled: true },
    plugins: [admin()],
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
