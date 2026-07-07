import type { MiddlewareHandler } from 'hono'
import { getSignedCookie } from 'hono/cookie'
import { eq, and, gt } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { session, user } from '@therapy/db'

declare module 'hono' {
  interface ContextVariableMap {
    admin: { role: string }
  }
}

export function authGuard(): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const secret = c.env.BETTER_AUTH_SECRET
    if (!secret) return c.json({ error: 'Unauthorized' }, 401)
    const token = await getSignedCookie(c, secret, 'better-auth.session_token')

    if (!token) return c.json({ error: 'Unauthorized' }, 401)
    if (!c.env.DB) return c.json({ error: 'Database unavailable' }, 500)

    const db = getDb(c.env.DB)
    const [row] = await db
      .select({ role: user.role })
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

    if (!row || row.role !== 'admin') return c.json({ error: 'Unauthorized' }, 401)

    c.set('admin', { role: row.role })
    await next()
  }
}
