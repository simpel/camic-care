import type { Context, MiddlewareHandler } from 'hono'
import { getSignedCookie } from 'hono/cookie'
import { eq, and, gt } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { session, user } from '@therapy/db'

export type AuthUser = { userId: string; name: string; email: string; role: string }

declare module 'hono' {
  interface ContextVariableMap {
    authUser: AuthUser
  }
}

export function userGuard(): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const secret = c.env.BETTER_AUTH_SECRET
    const token = await getSignedCookie(c, secret, 'better-auth.session_token')

    if (!token) return c.json({ error: 'Unauthorized' }, 401)
    if (!c.env.DB) return c.json({ error: 'Database unavailable' }, 500)

    const db = getDb(c.env.DB)
    const [row] = await db
      .select({ userId: user.id, name: user.name, email: user.email, role: user.role })
      .from(session)
      .innerJoin(user, eq(session.userId, user.id))
      .where(
        and(
          eq(session.token, token),
          gt(session.expiresAt, new Date()),
          eq(user.emailVerified, true),
        ),
      )
      .limit(1)

    if (!row) return c.json({ error: 'Unauthorized' }, 401)

    c.set('authUser', row)
    await next()
  }
}
