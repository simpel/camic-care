import { Hono } from 'hono'
import {
  getDb,
  schools,
  categories,
  tools,
  toolParameters,
  toolCategories,
  user,
  toolHistory,
} from '@therapy/db'
import {
  schoolRows,
  categoryRows,
  toolRows,
  paramRows,
  toolCategoryRows,
} from '@therapy/db/seed-data'

const router = new Hono<{ Bindings: Env }>()

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

router.post('/content', async (c) => {
  try {
		const db = getDb(c.env.DB!)

		console.log('[seed/content] start — wiping existing content', { schools: schoolRows.length, categories: categoryRows.length, tools: toolRows.length, params: paramRows.length, toolCategories: toolCategoryRows.length })

    // Delete in FK dependency order (children first)
    await db.delete(toolCategories)
    await db.delete(toolParameters)
    await db.delete(tools)
    await db.delete(categories)
    await db.delete(schools)
    console.log('[seed/content] wipe done')

		for (const rows of chunk(schoolRows, 10))
      await db.insert(schools).values(rows)
		console.log('[seed/content] schools done')

    for (const rows of chunk(categoryRows, 10))
      await db.insert(categories).values(rows)
		console.log('[seed/content] categories done')

    for (const rows of chunk(toolRows, 1))
      await db.insert(tools).values(rows)
		console.log('[seed/content] tools done')

    for (const rows of chunk(paramRows, 10))
      await db.insert(toolParameters).values(rows)
		console.log('[seed/content] params done')

    for (const rows of chunk(toolCategoryRows, 10))
      await db.insert(toolCategories).values(rows)
		console.log('[seed/content] toolCategories done')

    return c.json({ success: true })
  } catch (err) {
		console.error('[seed/content] error', err)
    return c.json({ error: String(err) }, 500)
  }
})

router.post('/usage', async (c) => {
  if ((c.env as unknown as Record<string, string>).ENVIRONMENT === 'production') {
    return c.json({ error: 'Usage seed is not allowed in production' }, 403)
  }

  try {
    const db = getDb(c.env.DB!)

    const toolWeights = [
      { id: 'grounding-techniques', weight: 15 },
      { id: 'reframing', weight: 14 },
      { id: 'body-scan', weight: 12 },
      { id: 'behavioral-activation', weight: 10 },
      { id: 'radical-acceptance', weight: 8 },
      { id: 'values-clarification', weight: 7 },
      { id: 'worry-postponement', weight: 6 },
      { id: 'cognitive-defusion', weight: 5 },
      { id: 'inner-child', weight: 4 },
      { id: 'two-chair', weight: 4 },
      { id: 'therapy-orchestrator', weight: 4 },
      { id: 'externalization', weight: 3 },
      { id: 'empty-chair', weight: 3 },
      { id: 'systematic-desensitization', weight: 2 },
      { id: 'miracle-question', weight: 1 },
      { id: 're-authoring', weight: 1 },
      { id: 'behavioural-experiment', weight: 1 },
    ]
    const totalWeight = toolWeights.reduce((s, t) => s + t.weight, 0)

    let rngSeed = 42
    function rng() {
      rngSeed = (rngSeed * 1664525 + 1013904223) & 0xffffffff
      return (rngSeed >>> 0) / 0xffffffff
    }

    function weightedTool(): string {
      let r = rng() * totalWeight
      for (const t of toolWeights) {
        r -= t.weight
        if (r <= 0) return t.id
      }
      return toolWeights[0].id
    }

    function dtStr(ms: number): string {
      return new Date(ms).toISOString().replace('T', ' ').slice(0, 19)
    }

    const NOW = new Date('2026-07-04T12:00:00Z').getTime()
    const SIX_MO_AGO = new Date('2026-01-04T00:00:00Z').getTime()
    const DAY_MS = 86_400_000

    const userNames = [
      'Emma Lindström', 'Noah Berg', 'Olivia Johansson', 'Liam Eriksson', 'Ava Karlsson',
      'Elijah Svensson', 'Sophia Andersson', 'James Nilsson', 'Isabella Persson', 'Oliver Larsson',
      'Mia Pettersson', 'Lucas Gustafsson', 'Charlotte Olsson', 'Mason Jonsson', 'Amelia Hansson',
      'Ethan Björk', 'Harper Magnusson', 'Aiden Holm', 'Evelyn Lind', 'Sebastian Strand',
      'Luna Åberg', 'Mateo Sundqvist', 'Chloe Henriksson', 'Jack Lindqvist', 'Aria Söderberg',
    ]

    const userRows = userNames.map((name, i) => {
      const dayOffset = Math.floor((i / userNames.length) * 170)
      const createdAt = new Date(SIX_MO_AGO + dayOffset * DAY_MS)
      return {
        id: crypto.randomUUID(),
        name,
        email: `${name.toLowerCase().replace(/[åäö]/g, (c: string) => ({ å: 'a', ä: 'a', ö: 'o' }[c as 'å' | 'ä' | 'ö'] ?? c)).replace(/\s+/g, '.')}@example.com`,
        emailVerified: true,
        createdAt,
        updatedAt: createdAt,
        role: 'user',
        isAnonymous: false,
      }
    })

    for (const rows of chunk(userRows, 10))
      await db.insert(user).values(rows).onConflictDoNothing()

    const actualUsers = await db.select({ id: user.id }).from(user)
    const anonIds = Array.from({ length: 20 }, () => `anon_${crypto.randomUUID().slice(0, 8)}`)

    const dailyRates = [
      { days: 30, rate: 3 },
      { days: 30, rate: 5 },
      { days: 30, rate: 7 },
      { days: 30, rate: 9 },
      { days: 30, rate: 12 },
      { days: 31, rate: 15 },
    ]

    const historyRows: {
      id: string
      userId: string | null
      anonymousId: string | null
      toolId: string
      args: string
      result: string
      invokedAt: string
    }[] = []

    let dayOffset = 0
    for (const { days, rate } of dailyRates) {
      for (let d = 0; d < days; d++) {
        const baseMs = SIX_MO_AGO + (dayOffset + d) * DAY_MS
        const count = Math.max(1, Math.round(rate + (rng() - 0.5) * rate * 0.6))
        for (let i = 0; i < count; i++) {
          const minuteOffset = Math.floor(rng() * 14 * 60 + 8 * 60)
          const isAuth = rng() < 0.6
          historyRows.push({
            id: crypto.randomUUID(),
            userId: isAuth ? actualUsers[Math.floor(rng() * actualUsers.length)].id : null,
            anonymousId: isAuth ? null : anonIds[Math.floor(rng() * anonIds.length)],
            toolId: weightedTool(),
            args: JSON.stringify({ situation: 'seed data', sessionId: null }),
            result: JSON.stringify({ success: true }),
            invokedAt: dtStr(baseMs + minuteOffset * 60_000),
          })
        }
      }
      dayOffset += days
    }

    for (const rows of chunk(historyRows, 50))
      await db.insert(toolHistory).values(rows).onConflictDoNothing()

    return c.json({ success: true, users: userRows.length, history: historyRows.length })
  } catch (err) {
    return c.json({ error: String(err) }, 500)
  }
})

export default router
