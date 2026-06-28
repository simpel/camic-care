import { Hono } from 'hono'
import { sql } from 'drizzle-orm'
import { initDb } from '../../db/drizzle'

type Bindings = { DB?: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

router.get('/overview', async (c) => {
  try {
    const db = initDb(c.env.DB)

    // Total sessions
    const sessionsCount = (await db.all(
      sql`SELECT COUNT(DISTINCT id) as count FROM sessions`
    )) as Array<Record<string, unknown>>
    const totalSessions = (sessionsCount[0]?.count as number) || 0

    // Active sessions (last 30 days)
    const activeCount = (await db.all(
      sql`SELECT COUNT(DISTINCT id) as count FROM sessions WHERE expires_at > datetime('now')`
    )) as Array<Record<string, unknown>>
    const activeSessions = (activeCount[0]?.count as number) || 0

    // Total invocations
    const invocCount = (await db.all(
      sql`SELECT COUNT(*) as count FROM tool_invocations`
    )) as Array<Record<string, unknown>>
    const totalInvocations = (invocCount[0]?.count as number) || 0

    // Most used tools
    const topTools = (await db.all(
      sql`
        SELECT tool_id, COUNT(*) as count
        FROM tool_invocations
        WHERE invoked_at >= datetime('now', '-30 days')
        GROUP BY tool_id
        ORDER BY count DESC
        LIMIT 5
      `
    )) as Array<Record<string, unknown>>

    return c.json({
      totalSessions,
      activeSessions,
      totalInvocations,
      topTools: topTools || [],
    })
  } catch (error) {
    console.error('Error fetching overview:', error)
    return c.json({ error: 'Failed to fetch overview' }, 500)
  }
})

router.get('/sessions', async (c) => {
  try {
    const db = initDb(c.env.DB)
    const page = parseInt(c.req.query('page') || '1')
    const limit = 50
    const offset = (page - 1) * limit

    const sessions = (await db.all(
      sql`
        SELECT
          s.id,
          s.created_at as createdAt,
          s.expires_at as expiresAt,
          COUNT(ti.id) as toolCount
        FROM sessions s
        LEFT JOIN tool_invocations ti ON s.id = ti.session_id
        GROUP BY s.id
        ORDER BY s.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `
    )) as Array<Record<string, unknown>>

    const countResult = (await db.all(
      sql`SELECT COUNT(*) as count FROM sessions`
    )) as Array<Record<string, unknown>>
    const total = (countResult[0]?.count as number) || 0

    return c.json({
      sessions: sessions || [],
      total,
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
    const db = initDb(c.env.DB)
    const days = parseInt(c.req.query('days') || '30')

    const invocations = await db.all(
      sql`
        SELECT
          tool_id,
          school,
          COUNT(*) as count,
          MAX(invoked_at) as lastUsed
        FROM tool_invocations
        WHERE invoked_at >= datetime('now', '-${days} days')
        GROUP BY tool_id
        ORDER BY count DESC
      `
    )

    return c.json({
      invocations: invocations || [],
      days,
    })
  } catch (error) {
    console.error('Error fetching invocations:', error)
    return c.json({ error: 'Failed to fetch invocations' }, 500)
  }
})

router.get('/daily', async (c) => {
  try {
    const db = initDb(c.env.DB)
    const days = parseInt(c.req.query('days') || '30')

    const dailyData = await db.all(
      sql`
        SELECT
          DATE(created_at) as date,
          COUNT(DISTINCT id) as sessions,
          COUNT(*) as checkIns
        FROM sessions
        WHERE created_at >= datetime('now', '-${days} days')
        GROUP BY DATE(created_at)
        ORDER BY date ASC
      `
    )

    return c.json({
      daily: dailyData || [],
      days,
    })
  } catch (error) {
    console.error('Error fetching daily data:', error)
    return c.json({ error: 'Failed to fetch daily data' }, 500)
  }
})

router.get('/schools', async (c) => {
  try {
    const db = initDb(c.env.DB)

    const schools = await db.all(
      sql`
        SELECT
          school,
          COUNT(*) as count
        FROM tool_invocations
        WHERE invoked_at >= datetime('now', '-30 days')
        GROUP BY school
        ORDER BY count DESC
      `
    )

    return c.json({
      schools: schools || [],
    })
  } catch (error) {
    console.error('Error fetching schools data:', error)
    return c.json({ error: 'Failed to fetch schools data' }, 500)
  }
})

export default router
