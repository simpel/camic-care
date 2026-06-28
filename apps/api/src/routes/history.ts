import { Hono } from 'hono'
import { identityMiddleware } from '../middleware/identity.js'
import { getToolHistory, clearHistory, deleteHistoryEntry } from '../db/history.js'
import type { Bindings } from '../index.js'

type Variables = { identity: import('../middleware/identity.js').Identity | null }

const historyRouter = new Hono<{ Bindings: Bindings; Variables: Variables }>()

historyRouter.use('*', identityMiddleware())

historyRouter.get('/', async (c) => {
  const identity = c.get('identity')
  if (!identity) return c.json({ error: 'Authentication required' }, 401)

  const history = await getToolHistory(c.env.DB, identity)
  return c.json({ history })
})

historyRouter.delete('/', async (c) => {
  const identity = c.get('identity')
  if (!identity) return c.json({ error: 'Authentication required' }, 401)

  await clearHistory(c.env.DB, identity)
  return c.json({ success: true })
})

historyRouter.delete('/:id', async (c) => {
  const identity = c.get('identity')
  if (!identity) return c.json({ error: 'Authentication required' }, 401)

  const id = c.req.param('id')
  const deleted = await deleteHistoryEntry(c.env.DB, identity, id)
  if (!deleted) return c.json({ error: 'Not found' }, 404)
  return c.json({ success: true })
})

export default historyRouter
