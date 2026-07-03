import type { Context, MiddlewareHandler } from 'hono'
import { eq, and, or, gt, isNull, sql } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { mcpTokens, oauthAccessToken } from '@therapy/db'

export type Identity =
  | { type: 'user'; userId: string }
  | { type: 'anonymous'; anonymousId: string }

declare module 'hono' {
  interface ContextVariableMap {
    identity: Identity | null
  }
}

export function identityMiddleware(): MiddlewareHandler {
  return async (c: Context, next) => {
    const authHeader = c.req.header('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      c.set('identity', null)
      return next()
    }

    const token = authHeader.slice(7)
    const db = getDb(c.env.DB)

    const [row] = await db
      .select({
        type: mcpTokens.type,
        userId: mcpTokens.userId,
        anonymousId: mcpTokens.anonymousId,
      })
      .from(mcpTokens)
      .where(
        and(
          eq(mcpTokens.token, token),
          or(isNull(mcpTokens.expiresAt), gt(mcpTokens.expiresAt, sql`datetime('now')`)),
        ),
      )
      .limit(1)

    if (row) {
      if (row.type === 'user' && row.userId) {
        c.set('identity', { type: 'user', userId: row.userId })
      } else if (row.type === 'anonymous' && row.anonymousId) {
        c.set('identity', { type: 'anonymous', anonymousId: row.anonymousId })
      } else {
        c.set('identity', null)
      }
      return next()
    }

    // Fall back to OAuth access tokens issued by the mcp() plugin
    const [oauthRow] = await db
      .select({ userId: oauthAccessToken.userId })
      .from(oauthAccessToken)
      .where(
        and(
          eq(oauthAccessToken.accessToken, token),
          gt(oauthAccessToken.accessTokenExpiresAt, new Date()),
        ),
      )
      .limit(1)

    if (oauthRow?.userId) {
      c.set('identity', { type: 'user', userId: oauthRow.userId })
    } else {
      c.set('identity', null)
    }

    return next()
  }
}
