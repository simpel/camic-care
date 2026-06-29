import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, categories } from '@therapy/db'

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
    const rows = await db.select().from(categories).orderBy(categories.name)
    return c.json({ categories: rows })
  } catch {
    return c.json({ error: 'Failed to list categories' }, 500)
  }
})

router.post('/', async (c) => {
  try {
    const data = createSchema.parse(await c.req.json())
    const db = getDb(c.env.DB)
    const [row] = await db.insert(categories).values({ id: data.id, name: data.name }).returning()
    return c.json(row, 201)
  } catch {
    return c.json({ error: 'Failed to create category' }, 400)
  }
})

router.put('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const { name } = updateSchema.parse(await c.req.json())
    const db = getDb(c.env.DB)
    const [existing] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id))
    if (!existing) return c.json({ error: 'Not found' }, 404)
    await db.update(categories).set({ name }).where(eq(categories.id, id))
    return c.json({ success: true })
  } catch {
    return c.json({ error: 'Failed to update category' }, 400)
  }
})

router.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const db = getDb(c.env.DB)
    await db.delete(categories).where(eq(categories.id, id))
    return c.json({ success: true })
  } catch {
    return c.json({ error: 'Failed to delete category' }, 500)
  }
})

export default router
