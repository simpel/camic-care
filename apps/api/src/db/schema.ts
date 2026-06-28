import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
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

export type Method = typeof methods.$inferSelect
