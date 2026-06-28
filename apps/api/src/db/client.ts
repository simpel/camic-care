import { eq, and, gt, sql } from 'drizzle-orm'
import { getDb } from './drizzle.js'
import { mcpSessions, toolInvocations, checkIns } from './schema.js'

function getD1(env: Record<string, unknown>): D1Database | undefined {
  return env['DB'] as D1Database | undefined
}

export async function recordInvocation(
  env: Record<string, unknown>,
  sessionId: string,
  toolId: string,
  school: string,
): Promise<void> {
  const d1 = getD1(env)
  if (!d1) return

  try {
    const db = getDb(d1)

    await db
      .insert(mcpSessions)
      .values({
        id: sessionId,
        createdAt: sql`datetime('now')`,
        expiresAt: sql`datetime('now', '+30 days')`,
      })
      .onConflictDoNothing()

    // Only record invocation if the session exists and hasn't expired
    const [active] = await db
      .select({ id: mcpSessions.id })
      .from(mcpSessions)
      .where(and(eq(mcpSessions.id, sessionId), gt(mcpSessions.expiresAt, sql`datetime('now')`)))
      .limit(1)

    if (active) {
      await db.insert(toolInvocations).values({ sessionId, toolId, school })
    }
  } catch {
    // DB errors never fail the tool response
  }
}

export interface InvocationRecord {
  tool_id: string
  school: string
  invoked_at: string
}

export async function getSessionHistory(
  env: Record<string, unknown>,
  sessionId: string,
): Promise<InvocationRecord[]> {
  const d1 = getD1(env)
  if (!d1) return []

  try {
    const db = getDb(d1)
    const rows = await db
      .select({
        tool_id: toolInvocations.toolId,
        school: toolInvocations.school,
        invoked_at: toolInvocations.invokedAt,
      })
      .from(toolInvocations)
      .innerJoin(mcpSessions, eq(toolInvocations.sessionId, mcpSessions.id))
      .where(
        and(
          eq(toolInvocations.sessionId, sessionId),
          gt(mcpSessions.expiresAt, sql`datetime('now')`),
        ),
      )
      .orderBy(toolInvocations.invokedAt)

    return rows
  } catch {
    return []
  }
}

export async function recordCheckIn(
  env: Record<string, unknown>,
  sessionId: string,
): Promise<number | null> {
  const d1 = getD1(env)
  if (!d1) return null

  try {
    const db = getDb(d1)

    const [active] = await db
      .select({ id: mcpSessions.id })
      .from(mcpSessions)
      .where(and(eq(mcpSessions.id, sessionId), gt(mcpSessions.expiresAt, sql`datetime('now')`)))
      .limit(1)

    if (!active) return null

    const result = await db.insert(checkIns).values({ sessionId }).returning({ id: checkIns.id })
    return result[0]?.id ?? null
  } catch {
    return null
  }
}
