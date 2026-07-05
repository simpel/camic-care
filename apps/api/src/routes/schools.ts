import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { getDb, schools, tools } from '@therapy/db'

export const schoolsRouter = new Hono<{ Bindings: Env }>()

function parseJsonField(val: string | null | undefined): string[] {
  if (!val) return []
  try { return JSON.parse(val) as string[] } catch { return [] }
}

schoolsRouter.get('/', async (c) => {
  if (!c.env.DB) return c.json({ schools: [] })
  const db = getDb(c.env.DB)
  const rows = await db
    .select()
    .from(schools)
    .orderBy(schools.name)
  return c.json({ schools: rows })
})

schoolsRouter.get('/:slug', async (c) => {
  if (!c.env.DB) return c.json({ error: 'Not found' }, 404)
  const db = getDb(c.env.DB)
  const [school] = await db
    .select()
    .from(schools)
    .where(eq(schools.slug, c.req.param('slug')))
  if (!school) return c.json({ error: 'Not found' }, 404)

  const schoolTools = await db
    .select()
    .from(tools)
    .where(eq(tools.schoolId, school.id))
  const publicTools = schoolTools
    .filter((t) => t.enabled === 1 && t.public !== 0)
    .map((t) => ({
      ...t,
      whenToUse: parseJsonField(t.whenToUse),
      useCases: parseJsonField(t.useCases),
      examplePrompts: parseJsonField(t.examplePrompts),
    }))

  return c.json({ school, tools: publicTools })
})
