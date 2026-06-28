import { Context, MiddlewareHandler } from 'hono'
import { verifyToken, extractTokenFromCookie } from '../utils/jwt'

export function authGuard(): MiddlewareHandler {
  return async (c: Context, next) => {
    const cookieHeader = c.req.header('cookie')
    const token = extractTokenFromCookie(cookieHeader)

    if (!token) {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    const payload = verifyToken(token)
    if (!payload) {
      return c.json({ error: 'Invalid token' }, 401)
    }

    c.set('admin', payload)
    await next()
  }
}
