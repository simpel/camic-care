import { Hono } from 'hono'
import { eq, and, gt, sql } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { mcpAuthCodes, mcpTokens, user, session } from '@therapy/db'
import type { Bindings } from '../index.js'

const mcpAuthRouter = new Hono<{ Bindings: Bindings }>()

// Called by the web /connect page after the user approves the connection.
// Creates a short-lived auth code that mcp-remote exchanges for a token.
mcpAuthRouter.post('/code', async (c) => {
  const body = await c.req.json<{
    type: 'user' | 'anonymous'
    userId?: string
    anonymousId?: string
    redirectUri: string
    sessionToken?: string
  }>()

  if (body.type === 'user') {
    if (!body.sessionToken) {
      return c.json({ error: 'sessionToken required for user connections' }, 400)
    }

    // Validate the Better Auth session token
    const db = getDb(c.env.DB)
    const [row] = await db
      .select({ userId: session.userId })
      .from(session)
      .innerJoin(user, eq(session.userId, user.id))
      .where(and(eq(session.token, body.sessionToken), gt(session.expiresAt, new Date())))
      .limit(1)

    if (!row) {
      return c.json({ error: 'Invalid or expired session' }, 401)
    }

    const code = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + 60 * 1000).toISOString() // 1 minute

    await db.insert(mcpAuthCodes).values({
      code,
      type: 'user',
      userId: row.userId,
      redirectUri: body.redirectUri,
      expiresAt,
    })

    return c.json({ code })
  }

  if (body.type === 'anonymous') {
    if (!body.anonymousId) {
      return c.json({ error: 'anonymousId required for anonymous connections' }, 400)
    }

    const db = getDb(c.env.DB)
    const code = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + 60 * 1000).toISOString()

    await db.insert(mcpAuthCodes).values({
      code,
      type: 'anonymous',
      anonymousId: body.anonymousId,
      redirectUri: body.redirectUri,
      expiresAt,
    })

    return c.json({ code })
  }

  return c.json({ error: 'type must be "user" or "anonymous"' }, 400)
})

// Called by mcp-remote to exchange an auth code for a long-lived access token.
mcpAuthRouter.post('/token', async (c) => {
  const body = await c.req.json<{ code: string; redirect_uri?: string }>()

  if (!body.code) {
    return c.json({ error: 'code is required' }, 400)
  }

  const db = getDb(c.env.DB)

  const [authCode] = await db
    .select()
    .from(mcpAuthCodes)
    .where(
      and(
        eq(mcpAuthCodes.code, body.code),
        gt(mcpAuthCodes.expiresAt, sql`datetime('now')`),
      ),
    )
    .limit(1)

  if (!authCode) {
    return c.json({ error: 'Invalid or expired code' }, 400)
  }

  // Delete the code immediately (single-use)
  await db.delete(mcpAuthCodes).where(eq(mcpAuthCodes.code, body.code))

  const accessToken = crypto.randomUUID()
  const isUser = authCode.type === 'user'
  const expiresAt = isUser
    ? null
    : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()

  await db.insert(mcpTokens).values({
    token: accessToken,
    type: authCode.type,
    userId: authCode.userId ?? null,
    anonymousId: authCode.anonymousId ?? null,
    expiresAt,
  })

  return c.json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: isUser ? null : 90 * 24 * 60 * 60,
  })
})

export default mcpAuthRouter
