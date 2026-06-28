import { Hono } from 'hono'
import { count, countDistinct, max, sql, desc, eq, gt } from 'drizzle-orm'
import { getDb } from '../../db/drizzle.js'
import { mcpSessions, toolInvocations } from '../../db/schema.js'

type Bindings = { DB: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

router.get('/overview', async (c) => {
  try {
    const db = getDb(c.env.DB)

    const [totalRow] = await db.select({ count: countDistinct(mcpSessions.id) }).from(mcpSessions)
    const [activeRow] = await db
      .select({ count: countDistinct(mcpSessions.id) })
      .from(mcpSessions)
      .where(gt(mcpSessions.expiresAt, sql`datetime('now')`))
    const [invocRow] = await db.select({ count: count() }).from(toolInvocations)
    const topTools = await db
      .select({ toolId: toolInvocations.toolId, count: count() })
      .from(toolInvocations)
      .where(gt(toolInvocations.invokedAt, sql`datetime('now', '-30 days')`))
      .groupBy(toolInvocations.toolId)
      .orderBy(desc(count()))
      .limit(5)

    return c.json({
      totalSessions: totalRow?.count ?? 0,
      activeSessions: activeRow?.count ?? 0,
      totalInvocations: invocRow?.count ?? 0,
      topTools: topTools.map((r) => ({ tool_id: r.toolId, count: r.count })),
    })
  } catch (error) {
    console.error('Error fetching overview:', error)
    return c.json({ error: 'Failed to fetch overview' }, 500)
  }
})

router.get('/sessions', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const page = parseInt(c.req.query('page') || '1')
    const limit = 50
    const offset = (page - 1) * limit

    const sessions = await db
      .select({
        id: mcpSessions.id,
        createdAt: mcpSessions.createdAt,
        expiresAt: mcpSessions.expiresAt,
        toolCount: count(toolInvocations.id),
      })
      .from(mcpSessions)
      .leftJoin(toolInvocations, eq(toolInvocations.sessionId, mcpSessions.id))
      .groupBy(mcpSessions.id)
      .orderBy(desc(mcpSessions.createdAt))
      .limit(limit)
      .offset(offset)

    const [totalRow] = await db.select({ count: count() }).from(mcpSessions)

    return c.json({
      sessions,
      total: totalRow?.count ?? 0,
      page,
      limit,
    })
  } catch (error) {
    console.error('Error fetching sessions:', error)
    return c.json({ error: 'Failed to fetch sessions' }, 500)
  }
})

router.get('/invocations', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const days = parseInt(c.req.query('days') || '30')

    const invocations = await db
      .select({
        toolId: toolInvocations.toolId,
        school: toolInvocations.school,
        count: count(),
        lastUsed: max(toolInvocations.invokedAt),
      })
      .from(toolInvocations)
      .where(gt(toolInvocations.invokedAt, sql`datetime('now', '-${sql.raw(String(days))} days')`))
      .groupBy(toolInvocations.toolId, toolInvocations.school)
      .orderBy(desc(count()))

    return c.json({ invocations, days })
  } catch (error) {
    console.error('Error fetching invocations:', error)
    return c.json({ error: 'Failed to fetch invocations' }, 500)
  }
})

router.get('/daily', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const days = parseInt(c.req.query('days') || '30')

    const daily = await db
      .select({
        date: sql<string>`DATE(${mcpSessions.createdAt})`,
        sessions: countDistinct(mcpSessions.id),
      })
      .from(mcpSessions)
      .where(gt(mcpSessions.createdAt, sql`datetime('now', '-${sql.raw(String(days))} days')`))
      .groupBy(sql`DATE(${mcpSessions.createdAt})`)
      .orderBy(sql`DATE(${mcpSessions.createdAt})`)

    return c.json({ daily, days })
  } catch (error) {
    console.error('Error fetching daily data:', error)
    return c.json({ error: 'Failed to fetch daily data' }, 500)
  }
})

router.get('/schools', async (c) => {
  try {
    const db = getDb(c.env.DB)

    const schools = await db
      .select({ school: toolInvocations.school, count: count() })
      .from(toolInvocations)
      .where(gt(toolInvocations.invokedAt, sql`datetime('now', '-30 days')`))
      .groupBy(toolInvocations.school)
      .orderBy(desc(count()))

    return c.json({ schools })
  } catch (error) {
    console.error('Error fetching schools data:', error)
    return c.json({ error: 'Failed to fetch schools data' }, 500)
  }
})

export default router
