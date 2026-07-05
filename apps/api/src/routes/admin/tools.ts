import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, tools, toolParameters, schools, toolCategories, toolSchools } from '@therapy/db'
import { registry } from '../../tools/registry.js'

const router = new Hono<{ Bindings: Env }>()

const toolSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  schoolId: z.string().nullable().optional(),
  schoolIds: z.array(z.string()).optional(),
  headline: z.string().min(1),
  concept: z.string().min(1),
  howItWorks: z.string().min(1),
  whenToUse: z.union([z.string(), z.array(z.string())]),
  useCases: z.union([z.string(), z.array(z.string())]),
  examplePrompts: z.union([z.string(), z.array(z.string())]),
  notSuitableWhen: z.string().nullable().optional(),
  prompt: z.string().nullable().optional(),
  intensity: z.string().nullable().optional(),
  sessionPhase: z.string().nullable().optional(),
  mcpDescription: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
  public: z.boolean().optional(),
  categoryIds: z.array(z.string()).optional(),
})

const paramSchema = z.object({
  name: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['string', 'number', 'boolean']).default('string'),
  description: z.string().nullable().optional(),
  required: z.boolean().optional(),
  placeholder: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
})

function toJsonStr(val: unknown): string {
  return typeof val === 'string' ? val : JSON.stringify(val)
}

async function getToolWithParams(db: ReturnType<typeof getDb>, id: string) {
  const [row] = await db.select().from(tools).where(eq(tools.id, id))
  if (!row) return null

  const params = await db
    .select()
    .from(toolParameters)
    .where(eq(toolParameters.toolId, id))
    .orderBy(toolParameters.sortOrder)

  const [schoolRow] = row.schoolId
    ? await db.select().from(schools).where(eq(schools.id, row.schoolId))
    : []

  const catRows = await db
    .select({ categoryId: toolCategories.categoryId })
    .from(toolCategories)
    .where(eq(toolCategories.toolId, id))

  const schoolRows = await db
    .select({ schoolId: toolSchools.schoolId })
    .from(toolSchools)
    .where(eq(toolSchools.toolId, id))

  return {
    ...row,
    whenToUse: row.whenToUse ? JSON.parse(row.whenToUse) as string[] : null,
    useCases: row.useCases ? JSON.parse(row.useCases) as string[] : null,
    examplePrompts: row.examplePrompts ? JSON.parse(row.examplePrompts) as string[] : null,
    schoolName: schoolRow?.name ?? null,
    categoryIds: catRows.map((r) => r.categoryId),
    schoolIds: schoolRows.map((r) => r.schoolId),
    parameters: params,
  }
}

router.get('/', async (c) => {
  try {
    const db = getDb(c.env.DB!)
    const rows = await db.select().from(tools)
    const result = await Promise.all(rows.map((r) => getToolWithParams(db, r.id)))
    const dbTools = result.filter(Boolean)

    const includeInternal = c.req.query('includeInternal') === 'true'
    if (!includeInternal) return c.json(dbTools)

    const dbIds = new Set(rows.map((r) => r.id))
    const handlerOnlyIds = registry.listHandlerIds().filter((id) => !dbIds.has(id))
    const handlerOnlyEntries = handlerOnlyIds.map((id) => ({
      id,
      name: id,
      description: null,
      internal: true,
      enabled: null,
    }))

    return c.json([...dbTools, ...handlerOnlyEntries])
  } catch (err) {
    console.error('Error listing tools:', err)
    return c.json({ error: 'Failed to list tools' }, 500)
  }
})

router.post('/', async (c) => {
  try {
    const body = await c.req.json()
    const data = toolSchema.parse(body)
    const db = getDb(c.env.DB!)
    await db.insert(tools).values({
      id: data.id,
      name: data.name,
      schoolId: data.schoolId ?? null,
      headline: data.headline,
      concept: data.concept,
      howItWorks: data.howItWorks,
      whenToUse: toJsonStr(data.whenToUse),
      useCases: toJsonStr(data.useCases),
      examplePrompts: toJsonStr(data.examplePrompts),
      notSuitableWhen: data.notSuitableWhen ?? null,
      prompt: data.prompt ?? null,
      intensity: data.intensity ?? null,
      sessionPhase: data.sessionPhase ?? null,
      mcpDescription: data.mcpDescription ?? null,
      enabled: data.enabled === false ? 0 : 1,
      public: data.public === false ? 0 : 1,
    })
    return c.json({ success: true }, 201)
  } catch (err) {
    console.error('Error creating tool:', err)
    return c.json({ error: 'Failed to create tool' }, 400)
  }
})

router.get('/:id', async (c) => {
  try {
    const db = getDb(c.env.DB!)
    const tool = await getToolWithParams(db, c.req.param('id'))
    if (!tool) return c.json({ error: 'Tool not found' }, 404)
    return c.json(tool)
  } catch (err) {
    console.error('Error fetching tool:', err)
    return c.json({ error: 'Failed to fetch tool' }, 500)
  }
})

router.put('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const body = await c.req.json()
    const data = toolSchema.partial().parse(body)
    const db = getDb(c.env.DB!)

    const [existing] = await db.select({ id: tools.id }).from(tools).where(eq(tools.id, id))
    if (!existing) return c.json({ error: 'Tool not found' }, 404)

    const updates: Partial<typeof tools.$inferInsert> = {}
    if (data.name !== undefined) updates.name = data.name
    if ('schoolId' in data) updates.schoolId = data.schoolId ?? null
    if (data.headline !== undefined) updates.headline = data.headline
    if (data.concept !== undefined) updates.concept = data.concept
    if (data.howItWorks !== undefined) updates.howItWorks = data.howItWorks
    if (data.whenToUse !== undefined) updates.whenToUse = toJsonStr(data.whenToUse)
    if (data.useCases !== undefined) updates.useCases = toJsonStr(data.useCases)
    if (data.examplePrompts !== undefined) updates.examplePrompts = toJsonStr(data.examplePrompts)
    if ('notSuitableWhen' in data) updates.notSuitableWhen = data.notSuitableWhen ?? null
    if ('prompt' in data) updates.prompt = data.prompt ?? null
    if ('intensity' in data) updates.intensity = data.intensity ?? null
    if ('sessionPhase' in data) updates.sessionPhase = data.sessionPhase ?? null
    if ('mcpDescription' in data) updates.mcpDescription = data.mcpDescription ?? null
    if (data.enabled !== undefined) updates.enabled = data.enabled ? 1 : 0
    if (data.public !== undefined) updates.public = data.public ? 1 : 0

    if (Object.keys(updates).length > 0) {
      await db.update(tools).set(updates).where(eq(tools.id, id))
    }

    if (data.categoryIds !== undefined) {
      await db.delete(toolCategories).where(eq(toolCategories.toolId, id))
      if (data.categoryIds.length > 0) {
        await db.insert(toolCategories).values(
          data.categoryIds.map((catId) => ({ toolId: id, categoryId: catId }))
        )
      }
    }

    if (data.schoolIds !== undefined) {
      await db.delete(toolSchools).where(eq(toolSchools.toolId, id))
      if (data.schoolIds.length > 0) {
        await db.insert(toolSchools).values(
          data.schoolIds.map((sid) => ({ toolId: id, schoolId: sid }))
        )
      }
    }

    return c.json({ success: true })
  } catch (err) {
    console.error('Error updating tool:', err)
    return c.json({ error: 'Failed to update tool' }, 400)
  }
})

router.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const db = getDb(c.env.DB!)
    await db.delete(tools).where(eq(tools.id, id))
    return c.json({ success: true })
  } catch (err) {
    console.error('Error deleting tool:', err)
    return c.json({ error: 'Failed to delete tool' }, 500)
  }
})

// ─── Parameters sub-resource ──────────────────────────────────────────────────

router.get('/:id/parameters', async (c) => {
  try {
    const db = getDb(c.env.DB!)
    const params = await db
      .select()
      .from(toolParameters)
      .where(eq(toolParameters.toolId, c.req.param('id')))
      .orderBy(toolParameters.sortOrder)
    return c.json(params)
  } catch (err) {
    console.error('Error fetching parameters:', err)
    return c.json({ error: 'Failed to fetch parameters' }, 500)
  }
})

router.post('/:id/parameters', async (c) => {
  try {
    const toolId = c.req.param('id')
    const body = await c.req.json()
    const data = paramSchema.parse(body)
    const db = getDb(c.env.DB!)
    const [inserted] = await db
      .insert(toolParameters)
      .values({
        toolId,
        name: data.name,
        label: data.label,
        type: data.type,
        description: data.description ?? null,
        required: data.required ? 1 : 0,
        placeholder: data.placeholder ?? null,
        sortOrder: data.sortOrder ?? 0,
      })
      .returning()
    return c.json(inserted, 201)
  } catch (err) {
    console.error('Error creating parameter:', err)
    return c.json({ error: 'Failed to create parameter' }, 400)
  }
})

router.put('/:id/parameters/:paramId', async (c) => {
  try {
    const paramId = parseInt(c.req.param('paramId'), 10)
    const body = await c.req.json()
    const data = paramSchema.partial().parse(body)
    const db = getDb(c.env.DB!)

    const updates: Partial<typeof toolParameters.$inferInsert> = {}
    if (data.name !== undefined) updates.name = data.name
    if (data.label !== undefined) updates.label = data.label
    if (data.type !== undefined) updates.type = data.type
    if ('description' in data) updates.description = data.description ?? null
    if (data.required !== undefined) updates.required = data.required ? 1 : 0
    if ('placeholder' in data) updates.placeholder = data.placeholder ?? null
    if (data.sortOrder !== undefined) updates.sortOrder = data.sortOrder

    await db.update(toolParameters).set(updates).where(eq(toolParameters.id, paramId))
    return c.json({ success: true })
  } catch (err) {
    console.error('Error updating parameter:', err)
    return c.json({ error: 'Failed to update parameter' }, 400)
  }
})

router.delete('/:id/parameters/:paramId', async (c) => {
  try {
    const paramId = parseInt(c.req.param('paramId'), 10)
    const db = getDb(c.env.DB!)
    await db.delete(toolParameters).where(eq(toolParameters.id, paramId))
    return c.json({ success: true })
  } catch (err) {
    console.error('Error deleting parameter:', err)
    return c.json({ error: 'Failed to delete parameter' }, 500)
  }
})

export default router
