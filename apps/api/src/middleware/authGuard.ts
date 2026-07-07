import type { MiddlewareHandler } from 'hono'
import { createAuth } from '../auth.js'

declare module 'hono' {
  interface ContextVariableMap {
    admin: { role: string }
  }
}

export function authGuard(): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const baseURL = c.env.WEB_ORIGIN ?? new URL(c.req.url).origin
    const auth = createAuth(c.env, baseURL)

    const sessionData = await auth.api.getSession({ headers: c.req.raw.headers })

    if (!sessionData?.user) return c.json({ error: 'Unauthorized' }, 401)

    const role = (sessionData.user as { role?: string }).role
    if (role !== 'admin') return c.json({ error: 'Unauthorized' }, 401)

    c.set('admin', { role: role! })
    await next()
  }
}
