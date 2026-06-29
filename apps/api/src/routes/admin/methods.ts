import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, methods, methodParameters, schools, methodCategories } from '@therapy/db'

type Bindings = { DB: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

const methodSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  schoolId: z.string().nullable().optional(),
  headline: z.string().min(1),
  concept: z.string().min(1),
  howItWorks: z.string().min(1),
  whenToUse: z.union([z.string(), z.array(z.string())]),
  useCases: z.union([z.string(), z.array(z.string())]),
  examplePrompts: z.union([z.string(), z.array(z.string())]),
  notSuitableWhen: z.string().nullable().optional(),
  guide: z.string().nullable().optional(),
  intensity: z.string().nullable().optional(),
  sessionPhase: z.string().nullable().optional(),
  mcpDescription: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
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

async function getMethodWithParams(db: ReturnType<typeof getDb>, id: string) {
  const [row] = await db.select().from(methods).where(eq(methods.id, id))
  if (!row) return null

  const params = await db
    .select()
    .from(methodParameters)
    .where(eq(methodParameters.methodId, id))
    .orderBy(methodParameters.sortOrder)

  const [schoolRow] = row.schoolId
    ? await db.select().from(schools).where(eq(schools.id, row.schoolId))
    : []

  const catRows = await db
    .select({ categoryId: methodCategories.categoryId })
    .from(methodCategories)
    .where(eq(methodCategories.methodId, id))

  return {
    ...row,
    whenToUse: JSON.parse(row.whenToUse) as string[],
    useCases: JSON.parse(row.useCases) as string[],
    examplePrompts: JSON.parse(row.examplePrompts) as string[],
    schoolName: schoolRow?.name ?? null,
    categoryIds: catRows.map((r) => r.categoryId),
    parameters: params,
  }
}

router.get('/', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const rows = await db.select().from(methods)
    const result = await Promise.all(rows.map((r) => getMethodWithParams(db, r.id)))
    return c.json(result.filter(Boolean))
  } catch (err) {
    console.error('Error listing methods:', err)
    return c.json({ error: 'Failed to list methods' }, 500)
  }
})

router.post('/', async (c) => {
  try {
    const body = await c.req.json()
    const data = methodSchema.parse(body)
    const db = getDb(c.env.DB)
    await db.insert(methods).values({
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
      guide: data.guide ?? null,
      intensity: data.intensity ?? null,
      sessionPhase: data.sessionPhase ?? null,
      mcpDescription: data.mcpDescription ?? null,
      enabled: data.enabled === false ? 0 : 1,
    })
    return c.json({ success: true }, 201)
  } catch (err) {
    console.error('Error creating method:', err)
    return c.json({ error: 'Failed to create method' }, 400)
  }
})

router.get('/:id', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const method = await getMethodWithParams(db, c.req.param('id'))
    if (!method) return c.json({ error: 'Method not found' }, 404)
    return c.json(method)
  } catch (err) {
    console.error('Error fetching method:', err)
    return c.json({ error: 'Failed to fetch method' }, 500)
  }
})

router.put('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const body = await c.req.json()
    const data = methodSchema.partial().parse(body)
    const db = getDb(c.env.DB)

    const updates: Partial<typeof methods.$inferInsert> = {}
    if (data.name !== undefined) updates.name = data.name
    if ('schoolId' in data) updates.schoolId = data.schoolId ?? null
    if (data.headline !== undefined) updates.headline = data.headline
    if (data.concept !== undefined) updates.concept = data.concept
    if (data.howItWorks !== undefined) updates.howItWorks = data.howItWorks
    if (data.whenToUse !== undefined) updates.whenToUse = toJsonStr(data.whenToUse)
    if (data.useCases !== undefined) updates.useCases = toJsonStr(data.useCases)
    if (data.examplePrompts !== undefined) updates.examplePrompts = toJsonStr(data.examplePrompts)
    if ('notSuitableWhen' in data) updates.notSuitableWhen = data.notSuitableWhen ?? null
    if ('guide' in data) updates.guide = data.guide ?? null
    if ('intensity' in data) updates.intensity = data.intensity ?? null
    if ('sessionPhase' in data) updates.sessionPhase = data.sessionPhase ?? null
    if ('mcpDescription' in data) updates.mcpDescription = data.mcpDescription ?? null
    if (data.enabled !== undefined) updates.enabled = data.enabled ? 1 : 0

    if (Object.keys(updates).length > 0) {
      await db.update(methods).set(updates).where(eq(methods.id, id))
    }

    if (data.categoryIds !== undefined) {
      await db.delete(methodCategories).where(eq(methodCategories.methodId, id))
      if (data.categoryIds.length > 0) {
        await db.insert(methodCategories).values(
          data.categoryIds.map((catId) => ({ methodId: id, categoryId: catId }))
        )
      }
    }

    return c.json({ success: true })
  } catch (err) {
    console.error('Error updating method:', err)
    return c.json({ error: 'Failed to update method' }, 400)
  }
})

router.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const db = getDb(c.env.DB)
    await db.delete(methods).where(eq(methods.id, id))
    return c.json({ success: true })
  } catch (err) {
    console.error('Error deleting method:', err)
    return c.json({ error: 'Failed to delete method' }, 500)
  }
})

// ─── Parameters sub-resource ──────────────────────────────────────────────────

router.get('/:id/parameters', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const params = await db
      .select()
      .from(methodParameters)
      .where(eq(methodParameters.methodId, c.req.param('id')))
      .orderBy(methodParameters.sortOrder)
    return c.json(params)
  } catch (err) {
    console.error('Error fetching parameters:', err)
    return c.json({ error: 'Failed to fetch parameters' }, 500)
  }
})

router.post('/:id/parameters', async (c) => {
  try {
    const methodId = c.req.param('id')
    const body = await c.req.json()
    const data = paramSchema.parse(body)
    const db = getDb(c.env.DB)
    const [inserted] = await db
      .insert(methodParameters)
      .values({
        methodId,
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
    const db = getDb(c.env.DB)

    const updates: Partial<typeof methodParameters.$inferInsert> = {}
    if (data.name !== undefined) updates.name = data.name
    if (data.label !== undefined) updates.label = data.label
    if (data.type !== undefined) updates.type = data.type
    if ('description' in data) updates.description = data.description ?? null
    if (data.required !== undefined) updates.required = data.required ? 1 : 0
    if ('placeholder' in data) updates.placeholder = data.placeholder ?? null
    if (data.sortOrder !== undefined) updates.sortOrder = data.sortOrder

    await db.update(methodParameters).set(updates).where(eq(methodParameters.id, paramId))
    return c.json({ success: true })
  } catch (err) {
    console.error('Error updating parameter:', err)
    return c.json({ error: 'Failed to update parameter' }, 400)
  }
})

router.delete('/:id/parameters/:paramId', async (c) => {
  try {
    const paramId = parseInt(c.req.param('paramId'), 10)
    const db = getDb(c.env.DB)
    await db.delete(methodParameters).where(eq(methodParameters.id, paramId))
    return c.json({ success: true })
  } catch (err) {
    console.error('Error deleting parameter:', err)
    return c.json({ error: 'Failed to delete parameter' }, 500)
  }
})

export default router
