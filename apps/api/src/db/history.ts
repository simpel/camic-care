import { eq, and, desc, gt, sql } from 'drizzle-orm'
import { getDb, toolHistory } from '@therapy/db'
import type { ToolHistory } from '@therapy/db'
import type { Identity } from '../middleware/identity.js'

function identityWhere(identity: Identity) {
  if (identity.type === 'user') {
    return eq(toolHistory.userId, identity.userId)
  }
  return eq(toolHistory.anonymousId, identity.anonymousId)
}

export async function saveToolHistory(
  db: D1Database,
  identity: Identity,
  toolId: string,
  args: unknown,
  result: unknown,
): Promise<void> {
  try {
    const drizzle = getDb(db)
    const expiresAt =
      identity.type === 'anonymous'
        ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
        : null

    await drizzle.insert(toolHistory).values({
      id: crypto.randomUUID(),
      userId: identity.type === 'user' ? identity.userId : null,
      anonymousId: identity.type === 'anonymous' ? identity.anonymousId : null,
      toolId,
      args: JSON.stringify(args),
      result: JSON.stringify(result),
      expiresAt,
    })
  } catch {
    // DB errors never fail the tool response
  }
}

export async function getToolHistory(
  db: D1Database,
  identity: Identity,
  limit = 50,
): Promise<ToolHistory[]> {
  try {
    const drizzle = getDb(db)

    const base = identityWhere(identity)
    const filter =
      identity.type === 'anonymous'
        ? and(base, gt(toolHistory.expiresAt, sql`datetime('now')`))
        : base

    return await drizzle
      .select()
      .from(toolHistory)
      .where(filter)
      .orderBy(desc(toolHistory.invokedAt))
      .limit(limit)
  } catch {
    return []
  }
}

export async function clearHistory(db: D1Database, identity: Identity): Promise<void> {
  const drizzle = getDb(db)
  await drizzle.delete(toolHistory).where(identityWhere(identity))
}

export async function deleteHistoryEntry(
  db: D1Database,
  identity: Identity,
  id: string,
): Promise<boolean> {
  const drizzle = getDb(db)
  const result = await drizzle
    .delete(toolHistory)
    .where(and(eq(toolHistory.id, id), identityWhere(identity)))
    .returning({ id: toolHistory.id })
  return result.length > 0
}

export type { ToolHistory }
