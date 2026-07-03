import { Hono } from 'hono'
import { eq, and, gt, sql } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { mcpAuthCodes, mcpTokens } from '@therapy/db'
import type { Bindings } from '../index.js'

const mcpAuthRouter = new Hono<{ Bindings: Bindings }>()

// Anonymous connections only — user connections use better-auth mcp() OAuth.
// Privacy feature: anonymous users connect without storing identity or account.
mcpAuthRouter.post('/code', async (c) => {
  const body = await c.req.json<{
    type: string
    anonymousId?: string
    redirectUri: string
  }>()

  if (body.type !== 'anonymous' || !body.anonymousId) {
    return c.json({ error: 'anonymousId required' }, 400)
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
})

// Exchange an anonymous auth code for an access token.
// Returns { error: 'Invalid or expired code' } when not found so the MCP
// /token multiplexer knows to fall through to better-auth's token endpoint.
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

  await db.delete(mcpAuthCodes).where(eq(mcpAuthCodes.code, body.code))

  const accessToken = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()

  await db.insert(mcpTokens).values({
    token: accessToken,
    type: 'anonymous',
    anonymousId: authCode.anonymousId ?? null,
    expiresAt,
  })

  return c.json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: 90 * 24 * 60 * 60,
  })
})

export default mcpAuthRouter
