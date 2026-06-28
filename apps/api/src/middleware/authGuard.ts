import type { Context, MiddlewareHandler } from 'hono'
import { eq, and, gt } from 'drizzle-orm'
import { getDb } from '../db/drizzle.js'
import { session, user } from '../db/schema.js'

export function authGuard(): MiddlewareHandler {
  return async (c: Context, next) => {
    const cookieHeader = c.req.header('cookie') ?? ''
    const token = cookieHeader
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('better-auth.session_token='))
      ?.substring('better-auth.session_token='.length)

    if (!token) return c.json({ error: 'Unauthorized' }, 401)

    const db = getDb(c.env.DB)
    const [row] = await db
      .select({ role: user.role })
      .from(session)
      .innerJoin(user, eq(session.userId, user.id))
      .where(and(eq(session.token, token), gt(session.expiresAt, Date.now())))
      .limit(1)

    if (!row || row.role !== 'admin') return c.json({ error: 'Unauthorized' }, 401)

    c.set('admin', { role: row.role })
    await next()
  }
}
