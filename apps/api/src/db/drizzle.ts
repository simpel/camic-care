import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema.js'

export function getMethodsDb(env: Record<string, unknown>) {
  const db = env['DB'] as D1Database | undefined
  if (!db) return null
  return drizzle(db, { schema })
}

export function initDb(db: D1Database | undefined) {
  if (!db) throw new Error('Database not configured')
  return drizzle(db, { schema })
}
