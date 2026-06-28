import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

export const methods = sqliteTable('methods', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  school: text('school').notNull(),
  headline: text('headline').notNull(),
  concept: text('concept').notNull(),
  howItWorks: text('how_it_works').notNull(),
  whenToUse: text('when_to_use').notNull(),
  useCases: text('use_cases').notNull(),
  examplePrompts: text('example_prompts').notNull(),
  notSuitableWhen: text('not_suitable_when'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
})

export const tools = sqliteTable('tools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  enabled: integer('enabled').default(1).notNull(),
  category: text('category'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
})

export const adminSessions = sqliteTable('admin_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  lastAccessedAt: text('last_accessed_at'),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
})

export type Method = typeof methods.$inferSelect
export type Tool = typeof tools.$inferSelect
export type AdminSession = typeof adminSessions.$inferSelect
