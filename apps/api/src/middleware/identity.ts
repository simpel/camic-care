import type { Context, MiddlewareHandler } from 'hono'
import { eq, and, gt } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { oauthAccessToken, user } from '@therapy/db'

export type Identity =
  | { type: 'user'; userId: string }
  | { type: 'anonymous'; anonymousId: string }

declare module 'hono' {
  interface ContextVariableMap {
    identity: Identity | null
  }
}

export function identityMiddleware(): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const authHeader = c.req.header('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      c.set('identity', null)
      return next()
    }

    if (!c.env.DB) {
      c.set('identity', null)
      return next()
    }

    const token = authHeader.slice(7)
    const db = getDb(c.env.DB)

    const [row] = await db
      .select({ userId: oauthAccessToken.userId, isAnonymous: user.isAnonymous })
      .from(oauthAccessToken)
      .leftJoin(user, eq(oauthAccessToken.userId, user.id))
      .where(
        and(
          eq(oauthAccessToken.accessToken, token),
          gt(oauthAccessToken.accessTokenExpiresAt, new Date()),
        ),
      )
      .limit(1)

    if (row?.userId) {
      if (row.isAnonymous) {
        c.set('identity', { type: 'anonymous', anonymousId: row.userId })
      } else {
        c.set('identity', { type: 'user', userId: row.userId })
      }
    } else {
      c.set('identity', null)
    }

    return next()
  }
}
