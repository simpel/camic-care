import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { getMethodsDb } from '../db/drizzle.js'
import { methods } from '../db/schema.js'

type Bindings = { DB?: D1Database }
export const methodsRouter = new Hono<{ Bindings: Bindings }>()

function parseMethod(row: typeof methods.$inferSelect) {
  return {
    ...row,
    whenToUse: JSON.parse(row.whenToUse) as string[],
    useCases: JSON.parse(row.useCases) as string[],
    examplePrompts: JSON.parse(row.examplePrompts) as string[],
  }
}

methodsRouter.get('/', async (c) => {
  const db = getMethodsDb(c.env as unknown as Record<string, unknown>)
  if (!db) return c.json({ error: 'DB not available' }, 503)
  const rows = await db.select().from(methods)
  return c.json({ methods: rows.map(parseMethod) })
})

methodsRouter.get('/:id', async (c) => {
  const db = getMethodsDb(c.env as unknown as Record<string, unknown>)
  if (!db) return c.json({ error: 'DB not available' }, 503)
  const rows = await db.select().from(methods).where(eq(methods.id, c.req.param('id')))
  if (rows.length === 0) return c.json({ error: 'Method not found' }, 404)
  return c.json(parseMethod(rows[0]))
})
