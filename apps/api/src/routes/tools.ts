import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { getDb, tools, toolParameters, schools } from '@therapy/db'
import { registry } from '../tools/registry.js'
import { identityMiddleware } from '../middleware/identity.js'
import { saveToolHistory, updateOutcome } from '../db/history.js'
import type { TopicTag } from '@therapy/shared'
import { renderTemplate } from '../lib/template.js'
import type { ToolParameter } from '@therapy/db'

type Variables = { identity: import('../middleware/identity.js').Identity | null }

export const toolsRouter = new Hono<{ Bindings: Env; Variables: Variables }>()

function parseJsonField(val: string | null | undefined): string[] {
  if (!val) return []
  try { return JSON.parse(val) as string[] } catch { return [] }
}

function parseTool(row: typeof tools.$inferSelect) {
  return {
    ...row,
    whenToUse: parseJsonField(row.whenToUse),
    useCases: parseJsonField(row.useCases),
    examplePrompts: parseJsonField(row.examplePrompts),
  }
}

async function withParams(db: ReturnType<typeof getDb>, id: string) {
  const [row] = await db
    .select({ tool: tools, schoolName: schools.name, schoolSlug: schools.slug })
    .from(tools)
    .leftJoin(schools, eq(tools.schoolId, schools.id))
    .where(eq(tools.id, id))
  if (!row) return null
  const params = await db
    .select()
    .from(toolParameters)
    .where(eq(toolParameters.toolId, id))
    .orderBy(toolParameters.sortOrder)
  return { ...parseTool(row.tool), schoolName: row.schoolName, schoolSlug: row.schoolSlug, parameters: params }
}

function validateArgs(params: ToolParameter[], args: Record<string, unknown>): string[] {
  return params.filter((p) => p.required && !(p.name in args)).map((p) => p.name)
}

toolsRouter.get('/', async (c) => {
  if (!c.env.DB) {
    return c.json({ tools: [] })
  }

  const db = getDb(c.env.DB)
  const dbRows = await db
    .select({ tool: tools, schoolName: schools.name, schoolSlug: schools.slug })
    .from(tools)
    .leftJoin(schools, eq(tools.schoolId, schools.id))
    .where(eq(tools.enabled, 1))
    .all()

  const publicRows = dbRows.filter((r) => r.tool.public !== 0)
  return c.json({ tools: publicRows.map((r) => ({ ...parseTool(r.tool), schoolName: r.schoolName, schoolSlug: r.schoolSlug })) })
})

toolsRouter.get('/:id', async (c) => {
  if (!c.env.DB) {
    return c.json({ error: 'Tool not found' }, 404)
  }

  const db = getDb(c.env.DB)
  const tool = await withParams(db, c.req.param('id'))
  if (!tool) return c.json({ error: 'Tool not found' }, 404)
  if (tool.public === 0) return c.json({ error: 'Tool not found' }, 404)
  return c.json(tool)
})

// Tools that work without auth — routing/meta tools that never store therapy content
const PUBLIC_TOOL_IDS = new Set(['therapy-orchestrator'])

toolsRouter.post('/:id/invoke', identityMiddleware(), async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json<{ args?: Record<string, unknown> }>()
  const identity = c.get('identity')
  if (identity?.type !== 'user' && !PUBLIC_TOOL_IDS.has(id)) {
    return c.json(
      { error: 'Authentication required. Please connect your account via the MCP OAuth flow.' },
      401
    )
  }
  const args = body.args ?? {}

  // Try TypeScript handler first
  const handler = registry.getHandler(id)
  if (handler) {
    const env: Record<string, unknown> = {}
    if (c.env.DB) env['DB'] = c.env.DB
    if (identity) env['identity'] = identity

    // Validate against DB params if available
    if (c.env.DB) {
      const db = getDb(c.env.DB)
      const params = await db
        .select()
        .from(toolParameters)
        .where(eq(toolParameters.toolId, id))
        .all()
      if (params.length > 0) {
        const missing = validateArgs(params, args)
        if (missing.length > 0) {
          return c.json({ toolId: id, success: false, data: null, error: `Missing required parameters: ${missing.join(', ')}` }, 400)
        }
      }
    }

    const result = await registry.invoke(id, { args, env })

    if (identity && c.env.DB) {
      const topicTag = (result.data as Record<string, unknown> | null)?.topicTag as TopicTag | undefined
      await saveToolHistory(c.env.DB, identity, id, {
        topicTag,
        status: result.success ? 'success' : 'error',
      })
    }

    return c.json(result, result.success ? 200 : 400)
  }

  // Fall through to DB-driven tool with a prompt template
  if (!c.env.DB) {
    return c.json({ error: `Tool "${id}" not found` }, 404)
  }

  const db = getDb(c.env.DB)
  const [toolRow] = await db.select().from(tools).where(eq(tools.id, id))

  if (!toolRow || !toolRow.prompt || toolRow.enabled === 0) {
    return c.json({ error: `Tool "${id}" not found` }, 404)
  }

  const params = await db
    .select()
    .from(toolParameters)
    .where(eq(toolParameters.toolId, id))
    .all()

  const missing = validateArgs(params, args)
  if (missing.length > 0) {
    return c.json({ toolId: id, success: false, data: null, error: `Missing required parameters: ${missing.join(', ')}` }, 400)
  }

  const prompt = renderTemplate(toolRow.prompt, args)
  const result = { toolId: id, success: true, data: { prompt } }

  if (identity && c.env.DB) {
    await saveToolHistory(c.env.DB, identity, id, { status: 'success' })
  }

  return c.json(result, 200)
})

toolsRouter.post('/:id/outcome', identityMiddleware(), async (c) => {
  const id = c.req.param('id')
  const identity = c.get('identity')
  if (!identity) return c.json({ error: 'Authentication required' }, 401)

  const body = await c.req.json<{ rating?: number; moodAfter?: number }>()
  const rating = body.rating
  if (typeof rating !== 'number' || rating < 1 || rating > 5) {
    return c.json({ error: 'rating must be a number 1-5' }, 400)
  }

  const updated = await updateOutcome(c.env.DB!, identity, id, rating, body.moodAfter)
  return c.json({ success: updated })
})
