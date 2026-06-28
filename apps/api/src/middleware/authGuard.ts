import type { Context, MiddlewareHandler } from 'hono'

export function authGuard(): MiddlewareHandler {
  return async (c: Context, next) => {
    const cookieHeader = c.req.header('cookie') ?? ''
    const token = cookieHeader
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('better-auth.session_token='))
      ?.substring('better-auth.session_token='.length)

    if (!token) return c.json({ error: 'Unauthorized' }, 401)

    const row = await c.env.DB.prepare(
      `SELECT u.role FROM session s JOIN "user" u ON u.id = s.userId
       WHERE s.token = ? AND s.expiresAt > unixepoch() * 1000 LIMIT 1`,
    )
      .bind(token)
      .first<{ role: string }>()

    if (!row || row.role !== 'admin') return c.json({ error: 'Unauthorized' }, 401)

    c.set('admin', { role: row.role })
    await next()
  }
}
