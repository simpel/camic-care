import { Hono } from 'hono'
import { count, countDistinct, max, min, sql, desc, gt } from 'drizzle-orm'
import { getDb, toolHistory, tools, schools } from '@therapy/db'

type Bindings = { DB: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

const identity = sql<string>`COALESCE(${toolHistory.userId}, ${toolHistory.anonymousId})`

router.get('/overview', async (c) => {
  try {
    const db = getDb(c.env.DB)

    const [totalRow] = await db.select({ count: countDistinct(identity) }).from(toolHistory)
    const [activeRow] = await db
      .select({ count: countDistinct(identity) })
      .from(toolHistory)
      .where(gt(toolHistory.invokedAt, sql`datetime('now', '-30 days')`))
    const [invocRow] = await db.select({ count: count() }).from(toolHistory)
    const topTools = await db
      .select({ toolId: toolHistory.toolId, count: count() })
      .from(toolHistory)
      .where(gt(toolHistory.invokedAt, sql`datetime('now', '-30 days')`))
      .groupBy(toolHistory.toolId)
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
        id: identity,
        createdAt: min(toolHistory.invokedAt),
        expiresAt: max(toolHistory.invokedAt),
        toolCount: count(),
      })
      .from(toolHistory)
      .groupBy(identity)
      .orderBy(desc(max(toolHistory.invokedAt)))
      .limit(limit)
      .offset(offset)

    const [totalRow] = await db
      .select({ count: countDistinct(identity) })
      .from(toolHistory)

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
        tool_id: toolHistory.toolId,
        school: schools.name,
        count: count(),
        lastUsed: max(toolHistory.invokedAt),
      })
      .from(toolHistory)
      .leftJoin(tools, sql`${tools.id} = ${toolHistory.toolId}`)
      .leftJoin(schools, sql`${schools.id} = ${tools.schoolId}`)
      .where(gt(toolHistory.invokedAt, sql`datetime('now', '-${sql.raw(String(days))} days')`))
      .groupBy(toolHistory.toolId, schools.name)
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
        date: sql<string>`DATE(${toolHistory.invokedAt})`,
        sessions: count(),
      })
      .from(toolHistory)
      .where(gt(toolHistory.invokedAt, sql`datetime('now', '-${sql.raw(String(days))} days')`))
      .groupBy(sql`DATE(${toolHistory.invokedAt})`)
      .orderBy(sql`DATE(${toolHistory.invokedAt})`)

    return c.json({ daily, days })
  } catch (error) {
    console.error('Error fetching daily data:', error)
    return c.json({ error: 'Failed to fetch daily data' }, 500)
  }
})

router.get('/schools', async (c) => {
  try {
    const db = getDb(c.env.DB)

    const schoolsData = await db
      .select({
        school: sql<string>`COALESCE(${schools.name}, 'Unknown')`,
        count: count(),
      })
      .from(toolHistory)
      .leftJoin(tools, sql`${tools.id} = ${toolHistory.toolId}`)
      .leftJoin(schools, sql`${schools.id} = ${tools.schoolId}`)
      .where(gt(toolHistory.invokedAt, sql`datetime('now', '-30 days')`))
      .groupBy(sql`COALESCE(${schools.name}, 'Unknown')`)
      .orderBy(desc(count()))

    return c.json({ schools: schoolsData })
  } catch (error) {
    console.error('Error fetching schools data:', error)
    return c.json({ error: 'Failed to fetch schools data' }, 500)
  }
})

export default router
