import { Hono } from 'hono'
import { desc, eq } from 'drizzle-orm'
import { getDb, toolHistory } from '@therapy/db'
import { userGuard } from '../middleware/userGuard.js'
import type { Bindings } from '../index.js'

const meRouter = new Hono<{ Bindings: Bindings }>()

meRouter.use('*', userGuard())

meRouter.get('/history', async (c) => {
  const { userId, name, email, role } = c.get('authUser')
  const db = getDb(c.env.DB)

  const history = await db
    .select()
    .from(toolHistory)
    .where(eq(toolHistory.userId, userId))
    .orderBy(desc(toolHistory.invokedAt))
    .limit(50)

  return c.json({ user: { name, email, role }, history })
})

export default meRouter
