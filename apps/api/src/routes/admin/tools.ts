import { Hono } from 'hono'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { tools } from '../../db/schema'
import { initDb } from '../../db/drizzle'

type Bindings = { DB?: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

const toolSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  category: z.string().optional(),
  enabled: z.boolean().optional(),
})

router.get('/', async (c) => {
  try {
    const db = initDb(c.env.DB)
    const allTools = await db.select().from(tools).all()
    return c.json(allTools)
  } catch (error) {
    console.error('Error fetching tools:', error)
    return c.json({ error: 'Failed to fetch tools' }, 500)
  }
})

router.post('/', async (c) => {
  try {
    const body = await c.req.json()
    const data = toolSchema.parse(body)

    const db = initDb(c.env.DB)
    await db.insert(tools).values({
      id: data.id,
      name: data.name,
      description: data.description,
      category: data.category || null,
      enabled: data.enabled ? 1 : 1,
    })

    return c.json({ success: true, data }, 201)
  } catch (error) {
    console.error('Error creating tool:', error)
    return c.json({ error: 'Failed to create tool' }, 400)
  }
})

router.put('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const body = await c.req.json()
    const data = toolSchema.partial().parse(body)

    const db = initDb(c.env.DB)
    const updateData: Record<string, any> = {
      ...data,
      enabled: data.enabled !== undefined ? (data.enabled ? 1 : 0) : undefined,
    }

    await db
      .update(tools)
      .set(updateData)
      .where(eq(tools.id, id))

    return c.json({ success: true })
  } catch (error) {
    console.error('Error updating tool:', error)
    return c.json({ error: 'Failed to update tool' }, 400)
  }
})

router.patch('/:id/toggle', async (c) => {
  try {
    const id = c.req.param('id')
    const db = initDb(c.env.DB)

    const tool = await db.select().from(tools).where(eq(tools.id, id)).get()
    if (!tool) {
      return c.json({ error: 'Tool not found' }, 404)
    }

    await db
      .update(tools)
      .set({ enabled: tool.enabled ? 0 : 1 })
      .where(eq(tools.id, id))

    return c.json({ success: true })
  } catch (error) {
    console.error('Error toggling tool:', error)
    return c.json({ error: 'Failed to toggle tool' }, 400)
  }
})

router.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const db = initDb(c.env.DB)

    await db.delete(tools).where(eq(tools.id, id))
    return c.json({ success: true })
  } catch (error) {
    console.error('Error deleting tool:', error)
    return c.json({ error: 'Failed to delete tool' }, 400)
  }
})

export default router
