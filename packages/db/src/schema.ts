import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core'
import { sql, relations } from 'drizzle-orm'

// ─── Existing app tables ──────────────────────────────────────────────────────

export const tools = sqliteTable('tools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  schoolId: text('school_id').references(() => schools.id),
  headline: text('headline'),
  concept: text('concept'),
  howItWorks: text('how_it_works'),
  whenToUse: text('when_to_use'),
  useCases: text('use_cases'),
  examplePrompts: text('example_prompts'),
  notSuitableWhen: text('not_suitable_when'),
  prompt: text('prompt'),
  intensity: text('intensity'),
  sessionPhase: text('session_phase'),
  mcpDescription: text('mcp_description'),
  enabled: integer('enabled').notNull().default(1),
  public: integer('public').notNull().default(1),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
})

export const toolParameters = sqliteTable('tool_parameters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  toolId: text('tool_id').notNull().references(() => tools.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  label: text('label').notNull(),
  type: text('type').notNull().default('string'),
  description: text('description'),
  required: integer('required').notNull().default(0),
  placeholder: text('placeholder'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
})

export const schools = sqliteTable('schools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').unique(),
  description: text('description'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
})

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
})

export const toolCategories = sqliteTable(
  'tool_categories',
  {
    toolId: text('tool_id').notNull().references(() => tools.id, { onDelete: 'cascade' }),
    categoryId: text('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.toolId, t.categoryId] })],
)

export const toolSchools = sqliteTable(
  'tool_schools',
  {
    toolId: text('tool_id').notNull().references(() => tools.id, { onDelete: 'cascade' }),
    schoolId: text('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.toolId, t.schoolId] })],
)

export const adminSessions = sqliteTable('admin_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  lastAccessedAt: text('last_accessed_at'),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
})

// ─── MCP analytics tables ─────────────────────────────────────────────────────

export const mcpSessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  expiresAt: text('expires_at').notNull().default(sql`datetime('now', '+30 days')`),
})

export const toolInvocations = sqliteTable('tool_invocations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: text('session_id').notNull().references(() => mcpSessions.id),
  toolId: text('tool_id').notNull(),
  school: text('school').notNull(),
  invokedAt: text('invoked_at').notNull().default(sql`datetime('now')`),
})

export const checkIns = sqliteTable('check_ins', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: text('session_id').notNull().references(() => mcpSessions.id),
  checkedInAt: text('checked_in_at').notNull().default(sql`datetime('now')`),
})

// ─── Better Auth tables ───────────────────────────────────────────────────────

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('emailVerified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
  role: text('role').notNull().default('user'),
  isAnonymous: integer('isAnonymous', { mode: 'boolean' }).default(false),
  banned: integer('banned', { mode: 'boolean' }).default(false),
  banReason: text('banReason'),
  banExpires: integer('banExpires', { mode: 'timestamp' }),
})

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expiresAt', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
})

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: integer('accessTokenExpiresAt', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refreshTokenExpiresAt', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
})

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expiresAt', { mode: 'timestamp' }).notNull(),
  createdAt: integer('createdAt', { mode: 'timestamp' }),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }),
})

// ─── Better Auth OAuth tables (MCP plugin) ───────────────────────────────────

export const oauthApplication = sqliteTable('oauthApplication', {
  id: text('id').primaryKey(),
  clientId: text('clientId').notNull().unique(),
  clientSecret: text('clientSecret'),
  name: text('name').notNull(),
  icon: text('icon'),
  metadata: text('metadata'),
  redirectUrls: text('redirectUrls').notNull(),
  type: text('type').notNull(),
  authenticationScheme: text('authenticationScheme'),
  disabled: integer('disabled', { mode: 'boolean' }).default(false),
  userId: text('userId').references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
})

export const oauthAccessToken = sqliteTable('oauthAccessToken', {
  id: text('id').primaryKey(),
  accessToken: text('accessToken').notNull().unique(),
  refreshToken: text('refreshToken').notNull().unique(),
  accessTokenExpiresAt: integer('accessTokenExpiresAt', { mode: 'timestamp' }).notNull(),
  refreshTokenExpiresAt: integer('refreshTokenExpiresAt', { mode: 'timestamp' }).notNull(),
  clientId: text('clientId').notNull().references(() => oauthApplication.clientId, { onDelete: 'cascade' }),
  userId: text('userId').references(() => user.id, { onDelete: 'cascade' }),
  scopes: text('scopes').notNull(),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
})

export const oauthConsent = sqliteTable('oauthConsent', {
  id: text('id').primaryKey(),
  clientId: text('clientId').notNull().references(() => oauthApplication.clientId, { onDelete: 'cascade' }),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  scopes: text('scopes').notNull(),
  consentGiven: integer('consentGiven', { mode: 'boolean' }).notNull(),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
})

// ─── Tool history ─────────────────────────────────────────────────────────────

export const toolHistory = sqliteTable('tool_history', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  anonymousId: text('anonymous_id'),
  toolId: text('tool_id').notNull(),
  args: text('args').notNull(),
  result: text('result').notNull(),
  topicTag: text('topic_tag'),
  status: text('status').notNull().default('success'),
  ratingAfter: integer('rating_after'),
  moodBefore: integer('mood_before'),
  moodAfter: integer('mood_after'),
  invokedAt: text('invoked_at').notNull().default(sql`datetime('now')`),
  expiresAt: text('expires_at'),
})

// ─── Relations ────────────────────────────────────────────────────────────────

export const mcpSessionsRelations = relations(mcpSessions, ({ many }) => ({
  toolInvocations: many(toolInvocations),
  checkIns: many(checkIns),
}))

export const toolInvocationsRelations = relations(toolInvocations, ({ one }) => ({
  session: one(mcpSessions, { fields: [toolInvocations.sessionId], references: [mcpSessions.id] }),
}))

export const checkInsRelations = relations(checkIns, ({ one }) => ({
  session: one(mcpSessions, { fields: [checkIns.sessionId], references: [mcpSessions.id] }),
}))

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  toolHistory: many(toolHistory),
}))

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}))

export const toolHistoryRelations = relations(toolHistory, ({ one }) => ({
  user: one(user, { fields: [toolHistory.userId], references: [user.id] }),
}))

export const toolsRelations = relations(tools, ({ one, many }) => ({
  parameters: many(toolParameters),
  school: one(schools, { fields: [tools.schoolId], references: [schools.id] }),
  toolCategories: many(toolCategories),
  toolSchools: many(toolSchools),
}))

export const toolParametersRelations = relations(toolParameters, ({ one }) => ({
  tool: one(tools, { fields: [toolParameters.toolId], references: [tools.id] }),
}))

export const schoolsRelations = relations(schools, ({ many }) => ({
  tools: many(tools),
  toolSchools: many(toolSchools),
}))

export const toolSchoolsRelations = relations(toolSchools, ({ one }) => ({
  tool: one(tools, { fields: [toolSchools.toolId], references: [tools.id] }),
  school: one(schools, { fields: [toolSchools.schoolId], references: [schools.id] }),
}))

export const categoriesRelations = relations(categories, ({ many }) => ({
  toolCategories: many(toolCategories),
}))

export const toolCategoriesRelations = relations(toolCategories, ({ one }) => ({
  tool: one(tools, { fields: [toolCategories.toolId], references: [tools.id] }),
  category: one(categories, { fields: [toolCategories.categoryId], references: [categories.id] }),
}))

// ─── Inferred types ───────────────────────────────────────────────────────────

export type Tool = typeof tools.$inferSelect
export type ToolParameter = typeof toolParameters.$inferSelect
export type AdminSession = typeof adminSessions.$inferSelect
export type McpSession = typeof mcpSessions.$inferSelect
export type ToolInvocation = typeof toolInvocations.$inferSelect
export type User = typeof user.$inferSelect
export type Session = typeof session.$inferSelect
export type OauthApplication = typeof oauthApplication.$inferSelect
export type OauthAccessToken = typeof oauthAccessToken.$inferSelect
export type OauthConsent = typeof oauthConsent.$inferSelect
export type ToolHistory = typeof toolHistory.$inferSelect
export type School = typeof schools.$inferSelect
export type Category = typeof categories.$inferSelect
export type ToolCategory = typeof toolCategories.$inferSelect
export type ToolSchool = typeof toolSchools.$inferSelect
