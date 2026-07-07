import { eq, and, desc, gt, sql } from 'drizzle-orm'
import { getDb, toolHistory } from '@therapy/db'
import type { ToolHistory } from '@therapy/db'
import type { Identity } from '../middleware/identity.js'
import type { TopicTag } from '@therapy/shared'

function identityWhere(identity: Identity) {
  if (identity.type === 'user') {
    return eq(toolHistory.userId, identity.userId)
  }
  return eq(toolHistory.anonymousId, identity.anonymousId)
}

export interface SaveHistoryOptions {
  topicTag?: TopicTag
  moodBefore?: number
  status?: 'success' | 'error'
}

export async function saveToolHistory(
  db: D1Database,
  identity: Identity,
  toolId: string,
  options: SaveHistoryOptions = {},
): Promise<string | null> {
  try {
    const drizzle = getDb(db)
    const id = crypto.randomUUID()
    const expiresAt =
      identity.type === 'anonymous'
        ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
        : null

    await drizzle.insert(toolHistory).values({
      id,
      userId: identity.type === 'user' ? identity.userId : null,
      anonymousId: identity.type === 'anonymous' ? identity.anonymousId : null,
      toolId,
      args: '{}',
      result: '{}',
      topicTag: options.topicTag ?? null,
      status: options.status ?? 'success',
      moodBefore: options.moodBefore ?? null,
      expiresAt,
    })

    return id
  } catch {
    return null
  }
}

export async function updateOutcome(
  db: D1Database,
  identity: Identity,
  toolId: string,
  rating: number,
  moodAfter?: number,
): Promise<boolean> {
  try {
    const drizzle = getDb(db)
    const [latest] = await drizzle
      .select({ id: toolHistory.id })
      .from(toolHistory)
      .where(and(identityWhere(identity), eq(toolHistory.toolId, toolId)))
      .orderBy(desc(toolHistory.invokedAt))
      .limit(1)

    if (!latest) return false

    await drizzle
      .update(toolHistory)
      .set({ ratingAfter: rating, moodAfter: moodAfter ?? null })
      .where(eq(toolHistory.id, latest.id))

    return true
  } catch {
    return false
  }
}

export async function getRecentHistory(
  db: D1Database,
  identity: Identity,
  days = 30,
): Promise<Array<{ toolId: string; topicTag: string | null; ratingAfter: number | null; invokedAt: string }>> {
  try {
    const drizzle = getDb(db)
    const base = identityWhere(identity)
    const filter = identity.type === 'anonymous'
      ? and(base, gt(toolHistory.expiresAt, sql`datetime('now')`))
      : base

    return await drizzle
      .select({
        toolId: toolHistory.toolId,
        topicTag: toolHistory.topicTag,
        ratingAfter: toolHistory.ratingAfter,
        invokedAt: toolHistory.invokedAt,
      })
      .from(toolHistory)
      .where(and(filter, gt(toolHistory.invokedAt, sql`datetime('now', '-${sql.raw(String(days))} days')`)))
      .orderBy(desc(toolHistory.invokedAt))
      .limit(50)
  } catch {
    return []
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
