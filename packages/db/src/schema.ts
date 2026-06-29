import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { sql, relations } from 'drizzle-orm'

// ─── Existing app tables ──────────────────────────────────────────────────────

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
  guide: text('guide'),
  intensity: text('intensity'),
  sessionPhase: text('session_phase'),
  mcpDescription: text('mcp_description'),
  enabled: integer('enabled').notNull().default(1),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
})

export const methodParameters = sqliteTable('method_parameters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  methodId: text('method_id').notNull().references(() => methods.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  label: text('label').notNull(),
  type: text('type').notNull().default('string'),
  description: text('description'),
  required: integer('required').notNull().default(0),
  placeholder: text('placeholder'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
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
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
  role: text('role').notNull().default('user'),
})

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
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
  accessTokenExpiresAt: integer('accessTokenExpiresAt'),
  refreshTokenExpiresAt: integer('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
})

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expiresAt').notNull(),
  createdAt: integer('createdAt'),
  updatedAt: integer('updatedAt'),
})

// ─── MCP auth and history tables ─────────────────────────────────────────────

export const mcpAuthCodes = sqliteTable('mcp_auth_codes', {
  code: text('code').primaryKey(),
  type: text('type').notNull(),
  userId: text('user_id'),
  anonymousId: text('anonymous_id'),
  redirectUri: text('redirect_uri').notNull(),
  expiresAt: text('expires_at').notNull(),
})

export const mcpTokens = sqliteTable('mcp_tokens', {
  token: text('token').primaryKey(),
  type: text('type').notNull(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  anonymousId: text('anonymous_id'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  expiresAt: text('expires_at'),
})

export const toolHistory = sqliteTable('tool_history', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  anonymousId: text('anonymous_id'),
  toolId: text('tool_id').notNull(),
  args: text('args').notNull(),
  result: text('result').notNull(),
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
  mcpTokens: many(mcpTokens),
  toolHistory: many(toolHistory),
}))

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}))

export const mcpTokensRelations = relations(mcpTokens, ({ one }) => ({
  user: one(user, { fields: [mcpTokens.userId], references: [user.id] }),
}))

export const toolHistoryRelations = relations(toolHistory, ({ one }) => ({
  user: one(user, { fields: [toolHistory.userId], references: [user.id] }),
}))

export const methodsRelations = relations(methods, ({ many }) => ({
  parameters: many(methodParameters),
}))

export const methodParametersRelations = relations(methodParameters, ({ one }) => ({
  method: one(methods, { fields: [methodParameters.methodId], references: [methods.id] }),
}))

// ─── Inferred types ───────────────────────────────────────────────────────────

export type Method = typeof methods.$inferSelect
export type MethodParameter = typeof methodParameters.$inferSelect
export type Tool = typeof tools.$inferSelect
export type AdminSession = typeof adminSessions.$inferSelect
export type McpSession = typeof mcpSessions.$inferSelect
export type ToolInvocation = typeof toolInvocations.$inferSelect
export type User = typeof user.$inferSelect
export type Session = typeof session.$inferSelect
export type McpAuthCode = typeof mcpAuthCodes.$inferSelect
export type McpToken = typeof mcpTokens.$inferSelect
export type ToolHistory = typeof toolHistory.$inferSelect
