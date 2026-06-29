import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { methods, methodParameters } from '@therapy/db'

type Bindings = { DB: D1Database }
export const methodsRouter = new Hono<{ Bindings: Bindings }>()

function parseMethod(row: typeof methods.$inferSelect) {
  return {
    ...row,
    whenToUse: JSON.parse(row.whenToUse) as string[],
    useCases: JSON.parse(row.useCases) as string[],
    examplePrompts: JSON.parse(row.examplePrompts) as string[],
  }
}

async function withParams(db: ReturnType<typeof getDb>, id: string) {
  const [row] = await db.select().from(methods).where(eq(methods.id, id))
  if (!row) return null
  const params = await db
    .select()
    .from(methodParameters)
    .where(eq(methodParameters.methodId, id))
    .orderBy(methodParameters.sortOrder)
  return { ...parseMethod(row), parameters: params }
}

methodsRouter.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const rows = await db.select().from(methods)
  const result = await Promise.all(rows.map((r) => withParams(db, r.id)))
  return c.json({ methods: result.filter(Boolean) })
})

methodsRouter.get('/:id', async (c) => {
  const db = getDb(c.env.DB)
  const method = await withParams(db, c.req.param('id'))
  if (!method) return c.json({ error: 'Method not found' }, 404)
  return c.json(method)
})
