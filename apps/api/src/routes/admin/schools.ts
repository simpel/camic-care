import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, schools, methods } from '@therapy/db'

type Bindings = { DB: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

const createSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
})

const updateSchema = z.object({ name: z.string().min(1) })

router.get('/', async (c) => {
  try {
    const db = getDb(c.env.DB)
    const rows = await db.select().from(schools).orderBy(schools.name)
    return c.json({ schools: rows })
  } catch {
    return c.json({ error: 'Failed to list schools' }, 500)
  }
})

router.post('/', async (c) => {
  try {
    const data = createSchema.parse(await c.req.json())
    const db = getDb(c.env.DB)
    const [row] = await db.insert(schools).values({ id: data.id, name: data.name }).returning()
    return c.json(row, 201)
  } catch {
    return c.json({ error: 'Failed to create school' }, 400)
  }
})

router.put('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const { name } = updateSchema.parse(await c.req.json())
    const db = getDb(c.env.DB)
    const [existing] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, id))
    if (!existing) return c.json({ error: 'Not found' }, 404)
    await db.update(schools).set({ name }).where(eq(schools.id, id))
    return c.json({ success: true })
  } catch {
    return c.json({ error: 'Failed to update school' }, 400)
  }
})

router.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const db = getDb(c.env.DB)
    const inUse = await db.select({ id: methods.id }).from(methods).where(eq(methods.schoolId, id)).get()
    if (inUse) return c.json({ error: 'School is in use by one or more methods' }, 409)
    await db.delete(schools).where(eq(schools.id, id))
    return c.json({ success: true })
  } catch {
    return c.json({ error: 'Failed to delete school' }, 500)
  }
})

export default router
