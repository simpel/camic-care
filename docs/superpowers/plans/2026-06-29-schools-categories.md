# Schools & Categories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add admin-managed `schools` and `categories` as DB entities; methods reference one school (1:1) and many categories (many-to-many); new `/admin/settings` page to CRUD both.

**Architecture:** New lookup tables `schools` and `categories` with a `method_categories` join table. The existing `methods.school` text column is migrated to `methods.school_id` FK. Admin UI gets a settings page using shadcn forms + Zod. `MethodEditor` loads school/category options from the API instead of hardcoded values.

**Tech Stack:** Hono (API), Drizzle ORM + SQLite/D1, Astro (SSR pages), React islands, shadcn/ui, react-hook-form, Zod.

## Global Constraints

- All commands run from the repo root unless specified.
- Use `pnpm` for package operations.
- TypeScript throughout; no `any`.
- Conventional commits: `feat:`, `fix:`, `chore:`, `refactor:`.
- Shadcn form components + Zod + react-hook-form for all new admin forms.
- Primary buttons carry one lucide-react icon; secondary/outline buttons do not.
- No console.log in production code.
- Slug auto-derivation rule: `name.toLowerCase().replace(/\s+/g, '-')`.

---

## File Map

| Action | Path | Purpose |
|--------|------|---------|
| Create | `apps/api/migrations/0008_schools_categories.sql` | SQL migration: new tables, backfill, drop old column |
| Modify | `packages/db/src/schema.ts` | Add schools/categories/method_categories tables, update methods |
| Create | `apps/api/src/routes/admin/schools.ts` | CRUD routes for schools |
| Create | `apps/api/src/routes/admin/categories.ts` | CRUD routes for categories |
| Modify | `apps/api/src/index.ts` | Register schools + categories admin routes |
| Modify | `apps/api/src/routes/admin/methods.ts` | GET includes schoolId/schoolName/categories; PUT handles schoolId/categoryIds |
| Modify | `apps/web/src/actions/index.ts` | Add schools/categories action groups; extend methods.updateMeta |
| Create | `apps/web/src/components/admin/SettingsSection.tsx` | React island: CRUD UI for schools + categories |
| Create | `apps/web/src/pages/admin/settings.astro` | Settings page shell |
| Modify | `apps/web/src/components/admin/AdminNav.tsx` | Add Settings nav link |
| Modify | `apps/web/src/components/admin/MethodEditor.tsx` | Dynamic school select + categories checkboxes |
| Modify | `apps/web/src/pages/admin/tools.astro` | Map schoolName instead of school |

---

## Task 1: DB Migration

**Files:**
- Create: `apps/api/migrations/0008_schools_categories.sql`

**Interfaces:**
- Produces: `schools`, `categories`, `method_categories` tables; `methods.school_id` column; `methods.school` column removed

- [ ] **Step 1: Write the migration file**

```sql
-- apps/api/migrations/0008_schools_categories.sql

-- Schools lookup table
CREATE TABLE IF NOT EXISTS schools (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed schools from existing hardcoded list
INSERT OR IGNORE INTO schools (id, name) VALUES
  ('cbt',          'CBT'),
  ('psychodynamic','Psychodynamic'),
  ('humanistic',   'Humanistic'),
  ('act',          'ACT'),
  ('dbt',          'DBT'),
  ('behavioral',   'Behavioral'),
  ('mindfulness',  'Mindfulness'),
  ('somatic',      'Somatic'),
  ('narrative',    'Narrative'),
  ('sfbt',         'SFBT'),
  ('meta',         'Meta');

-- Categories lookup table
CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Many-to-many join table
CREATE TABLE IF NOT EXISTS method_categories (
  method_id   TEXT NOT NULL REFERENCES methods(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (method_id, category_id)
);

-- Add school_id FK column (nullable during migration)
ALTER TABLE methods ADD COLUMN school_id TEXT REFERENCES schools(id);

-- Backfill: existing school values are already lowercase-compatible slugs
UPDATE methods SET school_id = lower(school) WHERE school IS NOT NULL;

-- Drop the old free-text column
ALTER TABLE methods DROP COLUMN school;
```

- [ ] **Step 2: Apply migration locally**

```bash
cd apps/api
npx wrangler d1 migrations apply DB --local
```

Expected output: `✅  Migration 0008_schools_categories.sql applied successfully`

- [ ] **Step 3: Commit**

```bash
git add apps/api/migrations/0008_schools_categories.sql
git commit -m "feat: add schools, categories, method_categories tables; migrate methods.school to school_id"
```

---

## Task 2: Drizzle Schema

**Files:**
- Modify: `packages/db/src/schema.ts`

**Interfaces:**
- Consumes: Migration from Task 1 (tables must exist before Drizzle types are used)
- Produces: `schools`, `categories`, `methodCategories` table definitions; `School`, `Category`, `MethodCategory` types; updated `methods` definition with `schoolId`

- [ ] **Step 1: Update schema.ts**

Replace the `methods` table definition and add new tables. The full diff:

```typescript
// At the top, add primaryKey to sqlite-core imports:
import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core'

// Replace the methods table — change `school` to `schoolId`:
export const methods = sqliteTable('methods', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  schoolId: text('school_id'),           // ← was: school: text('school').notNull()
  headline: text('headline').notNull(),
  concept: text('concept').notNull(),
  howItWorks: text('how_it_works').notNull(),
  whenToUse: text('when_to_use').notNull(),
  useCases: text('use_cases').notNull(),
  examplePrompts: text('example_prompts').notNull(),
  notSuitableWhen: text('not_suitable_when'),
  guide: text('guide'),
  intensity: text('intensity'),
  sessionPhase: text('session_phase'),
  mcpDescription: text('mcp_description'),
  enabled: integer('enabled').notNull().default(1),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
})

// Add these three new tables after the existing methods + methodParameters tables:
export const schools = sqliteTable('schools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
})

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
})

export const methodCategories = sqliteTable(
  'method_categories',
  {
    methodId: text('method_id').notNull().references(() => methods.id, { onDelete: 'cascade' }),
    categoryId: text('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.methodId, t.categoryId] })],
)
```

- [ ] **Step 2: Update relations**

Add these relation blocks (alongside the existing `methodsRelations`):

```typescript
// Update existing methodsRelations to include school + categories:
export const methodsRelations = relations(methods, ({ one, many }) => ({
  parameters: many(methodParameters),
  school: one(schools, { fields: [methods.schoolId], references: [schools.id] }),
  methodCategories: many(methodCategories),
}))

// New relations:
export const schoolsRelations = relations(schools, ({ many }) => ({
  methods: many(methods),
}))

export const categoriesRelations = relations(categories, ({ many }) => ({
  methodCategories: many(methodCategories),
}))

export const methodCategoriesRelations = relations(methodCategories, ({ one }) => ({
  method: one(methods, { fields: [methodCategories.methodId], references: [methods.id] }),
  category: one(categories, { fields: [methodCategories.categoryId], references: [categories.id] }),
}))
```

- [ ] **Step 3: Add exported types at the bottom of the file**

```typescript
// Add alongside existing type exports:
export type School = typeof schools.$inferSelect
export type Category = typeof categories.$inferSelect
export type MethodCategory = typeof methodCategories.$inferSelect
```

- [ ] **Step 4: Verify types compile**

```bash
pnpm typecheck
```

Expected: no errors from `packages/db`.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema.ts
git commit -m "feat: add schools, categories, methodCategories to Drizzle schema; migrate methods.schoolId"
```

---

## Task 3: API Schools & Categories Routes

**Files:**
- Create: `apps/api/src/routes/admin/schools.ts`
- Create: `apps/api/src/routes/admin/categories.ts`
- Modify: `apps/api/src/index.ts`

**Interfaces:**
- Consumes: `schools`, `categories`, `methods`, `methodCategories` from `@therapy/db`
- Produces:
  - `GET /api/admin/schools` → `{ schools: School[] }`
  - `POST /api/admin/schools` body `{ id, name }` → `School`
  - `PUT /api/admin/schools/:id` body `{ name }` → `{ success: true }`
  - `DELETE /api/admin/schools/:id` → `{ success: true }` or 409
  - Same pattern for `/api/admin/categories` (DELETE always 200)

- [ ] **Step 1: Create schools route**

```typescript
// apps/api/src/routes/admin/schools.ts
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
```

- [ ] **Step 2: Create categories route**

```typescript
// apps/api/src/routes/admin/categories.ts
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
```

- [ ] **Step 3: Register routes in apps/api/src/index.ts**

Add these lines alongside the existing admin route registrations (after the analytics block):

```typescript
import schoolsAdminRouter from './routes/admin/schools.js'
import categoriesAdminRouter from './routes/admin/categories.js'

// Add after the analytics route registration:
app.use('/api/admin/schools', authGuard())
app.route('/api/admin/schools', schoolsAdminRouter)
app.use('/api/admin/categories', authGuard())
app.route('/api/admin/categories', categoriesAdminRouter)
```

- [ ] **Step 4: Verify types compile**

```bash
pnpm typecheck
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/routes/admin/schools.ts apps/api/src/routes/admin/categories.ts apps/api/src/index.ts
git commit -m "feat: add schools and categories admin API routes"
```

---

## Task 4: Update Admin Methods Route

**Files:**
- Modify: `apps/api/src/routes/admin/methods.ts`

**Interfaces:**
- Consumes: `schools`, `categories`, `methodCategories` from `@therapy/db`
- Produces:
  - `GET /api/admin/methods/:id` response gains `schoolId: string | null`, `schoolName: string | null`, `categories: string[]`
  - `PUT /api/admin/methods/:id` accepts `schoolId?: string | null`, `categoryIds?: string[]`
  - `GET /api/admin/methods/` (list) also gains `schoolId`, `schoolName`, `categories` per method

- [ ] **Step 1: Update imports and `getMethodWithParams`**

At the top of `apps/api/src/routes/admin/methods.ts`, update imports:

```typescript
import { getDb, methods, methodParameters, schools, categories, methodCategories } from '@therapy/db'
```

Replace the `getMethodWithParams` function:

```typescript
async function getMethodWithParams(db: ReturnType<typeof getDb>, id: string) {
  const [row] = await db.select().from(methods).where(eq(methods.id, id))
  if (!row) return null

  const params = await db
    .select()
    .from(methodParameters)
    .where(eq(methodParameters.methodId, id))
    .orderBy(methodParameters.sortOrder)

  const school = row.schoolId
    ? await db.select().from(schools).where(eq(schools.id, row.schoolId)).get()
    : null

  const catRows = await db
    .select({ categoryId: methodCategories.categoryId })
    .from(methodCategories)
    .where(eq(methodCategories.methodId, id))

  return {
    ...row,
    whenToUse: JSON.parse(row.whenToUse) as string[],
    useCases: JSON.parse(row.useCases) as string[],
    examplePrompts: JSON.parse(row.examplePrompts) as string[],
    schoolName: school?.name ?? null,
    categoryIds: catRows.map((r) => r.categoryId),
    parameters: params,
  }
}
```

- [ ] **Step 2: Update Zod schema and PUT handler**

Replace the `methodSchema` to remove `school` and add `schoolId` + `categoryIds`:

```typescript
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
```

Update the PUT handler to handle `schoolId` and `categoryIds`:

```typescript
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
```

- [ ] **Step 3: Update POST handler to use schoolId**

In the POST handler, replace `school: data.school` with `schoolId: data.schoolId ?? null`:

```typescript
await db.insert(methods).values({
  id: data.id,
  name: data.name,
  schoolId: data.schoolId ?? null,       // ← changed from: school: data.school
  headline: data.headline,
  // ... rest unchanged
})
```

- [ ] **Step 4: Typecheck**

```bash
pnpm typecheck
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/routes/admin/methods.ts
git commit -m "feat: update admin methods route to use schoolId, schoolName, and categoryIds"
```

---

## Task 5: Astro Actions

**Files:**
- Modify: `apps/web/src/actions/index.ts`

**Interfaces:**
- Consumes: `GET/POST/PUT/DELETE /api/admin/schools`, `GET/POST/PUT/DELETE /api/admin/categories`
- Produces:
  - `actions.schools.list()` → `{ schools: School[] }`
  - `actions.schools.create({ id, name })` → `School`
  - `actions.schools.update({ id, name })` → `{ success: true }`
  - `actions.schools.delete({ id })` → `{ success: true }` or throws on 409
  - Same pattern for `actions.categories.*`
  - `actions.methods.updateMeta` gains `schoolId?: string | null`, `categoryIds?: string[]`

- [ ] **Step 1: Add schools and categories action groups**

In `apps/web/src/actions/index.ts`, add these two groups alongside the existing `methods` and `analytics` groups:

```typescript
schools: {
  list: defineAction({
    handler: async (_, ctx) => {
      const res = await fetch(`${API()}/api/admin/schools`, { headers: forwardHeaders(ctx) })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),

  create: defineAction({
    input: z.object({ id: z.string().min(1), name: z.string().min(1) }),
    handler: async (data, ctx) => {
      const res = await fetch(`${API()}/api/admin/schools`, {
        method: 'POST',
        headers: forwardHeaders(ctx),
        body: JSON.stringify(data),
      })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),

  update: defineAction({
    input: z.object({ id: z.string(), name: z.string().min(1) }),
    handler: async ({ id, name }, ctx) => {
      const res = await fetch(`${API()}/api/admin/schools/${id}`, {
        method: 'PUT',
        headers: forwardHeaders(ctx),
        body: JSON.stringify({ name }),
      })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),

  delete: defineAction({
    input: z.object({ id: z.string() }),
    handler: async ({ id }, ctx) => {
      const res = await fetch(`${API()}/api/admin/schools/${id}`, {
        method: 'DELETE',
        headers: forwardHeaders(ctx),
      })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),
},

categories: {
  list: defineAction({
    handler: async (_, ctx) => {
      const res = await fetch(`${API()}/api/admin/categories`, { headers: forwardHeaders(ctx) })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),

  create: defineAction({
    input: z.object({ id: z.string().min(1), name: z.string().min(1) }),
    handler: async (data, ctx) => {
      const res = await fetch(`${API()}/api/admin/categories`, {
        method: 'POST',
        headers: forwardHeaders(ctx),
        body: JSON.stringify(data),
      })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),

  update: defineAction({
    input: z.object({ id: z.string(), name: z.string().min(1) }),
    handler: async ({ id, name }, ctx) => {
      const res = await fetch(`${API()}/api/admin/categories/${id}`, {
        method: 'PUT',
        headers: forwardHeaders(ctx),
        body: JSON.stringify({ name }),
      })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),

  delete: defineAction({
    input: z.object({ id: z.string() }),
    handler: async ({ id }, ctx) => {
      const res = await fetch(`${API()}/api/admin/categories/${id}`, {
        method: 'DELETE',
        headers: forwardHeaders(ctx),
      })
      if (!res.ok) throw new Error(await res.text())
      return res.json()
    },
  }),
},
```

- [ ] **Step 2: Extend methods.updateMeta**

In the existing `methods.updateMeta` action, add `schoolId` and `categoryIds` to the input schema:

```typescript
updateMeta: defineAction({
  input: z.object({
    id: z.string(),
    name: z.string().optional(),
    schoolId: z.string().nullable().optional(),   // ← add (replaces school)
    categoryIds: z.array(z.string()).optional(),   // ← add
    headline: z.string().optional(),
    intensity: z.string().nullable().optional(),
    sessionPhase: z.string().nullable().optional(),
    mcpDescription: z.string().nullable().optional(),
    enabled: z.boolean().optional(),
  }),
  handler: async ({ id, ...meta }, ctx) => {
    const res = await fetch(`${API()}/api/admin/methods/${id}`, {
      method: 'PUT',
      headers: forwardHeaders(ctx),
      body: JSON.stringify(meta),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  },
}),
```

Note: remove `school: z.string().optional()` from the existing schema.

- [ ] **Step 3: Typecheck**

```bash
pnpm typecheck
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/actions/index.ts
git commit -m "feat: add schools and categories Astro actions; update methods.updateMeta with schoolId/categoryIds"
```

---

## Task 6: SettingsSection Component + Settings Page + AdminNav

**Files:**
- Create: `apps/web/src/components/admin/SettingsSection.tsx`
- Create: `apps/web/src/pages/admin/settings.astro`
- Modify: `apps/web/src/components/admin/AdminNav.tsx`

**Interfaces:**
- Consumes: `actions.schools.*`, `actions.categories.*`
- Produces: React island `<SettingsSection>` with create/delete UI for both schools and categories; Astro page at `/admin/settings`; Settings link in `AdminNav`

- [ ] **Step 1: Create SettingsSection component**

```typescript
// apps/web/src/components/admin/SettingsSection.tsx
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { actions } from 'astro:actions'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'

export interface LookupItem {
  id: string
  name: string
}

interface Props {
  initialSchools: LookupItem[]
  initialCategories: LookupItem[]
}

const createSchema = z.object({ name: z.string().min(1, 'Name is required') })
type CreateForm = z.infer<typeof createSchema>

function deriveSlug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '-')
}

function LookupSection({
  title,
  items,
  onAdd,
  onDelete,
  deleteError,
}: {
  title: string
  items: LookupItem[]
  onAdd: (name: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  deleteError: string
}) {
  const form = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '' },
  })
  const [addError, setAddError] = useState('')

  const handleSubmit = async (data: CreateForm) => {
    setAddError('')
    try {
      await onAdd(data.name)
      form.reset()
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className='space-y-4'>
        {items.length === 0 ? (
          <p className='text-sm text-slate-500'>No {title.toLowerCase()} yet.</p>
        ) : (
          <div className='divide-y divide-slate-100'>
            {items.map((item) => (
              <div key={item.id} className='flex items-center justify-between py-2'>
                <div>
                  <span className='text-sm font-medium text-slate-900'>{item.name}</span>
                  <span className='ml-2 text-xs text-slate-400 font-mono'>{item.id}</span>
                </div>
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => onDelete(item.id)}
                  aria-label={`Delete ${item.name}`}
                >
                  <Trash2 className='h-4 w-4 text-slate-500' />
                </Button>
              </div>
            ))}
          </div>
        )}

        {deleteError && <p className='text-xs text-red-600'>{deleteError}</p>}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className='flex items-end gap-2'>
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem className='flex-1'>
                  <FormLabel className='text-xs'>Add new</FormLabel>
                  <FormControl>
                    <Input placeholder={`e.g. ${title === 'Schools' ? 'CBT' : 'Anxiety'}`} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' disabled={form.formState.isSubmitting}>
              <Plus className='h-4 w-4' />
              Add
            </Button>
          </form>
        </Form>

        {addError && <p className='text-xs text-red-600'>{addError}</p>}
      </CardContent>
    </Card>
  )
}

export function SettingsSection({ initialSchools, initialCategories }: Props) {
  const [schools, setSchools] = useState<LookupItem[]>(initialSchools)
  const [categories, setCategories] = useState<LookupItem[]>(initialCategories)
  const [schoolDeleteError, setSchoolDeleteError] = useState('')
  const [categoryDeleteError, setCategoryDeleteError] = useState('')

  const handleAddSchool = async (name: string) => {
    const { data, error } = await actions.schools.create({ id: deriveSlug(name), name })
    if (error) throw new Error(error.message)
    setSchools((prev) => [...prev, data as LookupItem].sort((a, b) => a.name.localeCompare(b.name)))
  }

  const handleDeleteSchool = async (id: string) => {
    setSchoolDeleteError('')
    const { error } = await actions.schools.delete({ id })
    if (error) { setSchoolDeleteError(error.message); return }
    setSchools((prev) => prev.filter((s) => s.id !== id))
  }

  const handleAddCategory = async (name: string) => {
    const { data, error } = await actions.categories.create({ id: deriveSlug(name), name })
    if (error) throw new Error(error.message)
    setCategories((prev) => [...prev, data as LookupItem].sort((a, b) => a.name.localeCompare(b.name)))
  }

  const handleDeleteCategory = async (id: string) => {
    setCategoryDeleteError('')
    const { error } = await actions.categories.delete({ id })
    if (error) { setCategoryDeleteError(error.message); return }
    setCategories((prev) => prev.filter((c) => c.id !== id))
  }

  return (
    <div className='space-y-6'>
      <LookupSection
        title='Schools'
        items={schools}
        onAdd={handleAddSchool}
        onDelete={handleDeleteSchool}
        deleteError={schoolDeleteError}
      />
      <LookupSection
        title='Categories'
        items={categories}
        onAdd={handleAddCategory}
        onDelete={handleDeleteCategory}
        deleteError={categoryDeleteError}
      />
    </div>
  )
}
```

- [ ] **Step 2: Create settings Astro page**

```astro
---
// apps/web/src/pages/admin/settings.astro
import Base from '@/layouts/Base.astro'
import { DashboardLayout } from '@/components/admin/DashboardLayout'
import { SettingsSection, type LookupItem } from '@/components/admin/SettingsSection'

const API_BASE = import.meta.env.PUBLIC_BASE_API_URL ?? 'http://localhost:8787'
const cookie = Astro.request.headers.get('cookie') ?? ''

let initialSchools: LookupItem[] = []
let initialCategories: LookupItem[] = []

try {
  const [schoolsRes, categoriesRes] = await Promise.all([
    fetch(`${API_BASE}/api/admin/schools`, { headers: { cookie } }),
    fetch(`${API_BASE}/api/admin/categories`, { headers: { cookie } }),
  ])
  if (schoolsRes.ok) initialSchools = (await schoolsRes.json()).schools ?? []
  if (categoriesRes.ok) initialCategories = (await categoriesRes.json()).categories ?? []
} catch {}
---

<Base title="Admin Settings">
  <DashboardLayout client:load>
    <div class="space-y-6">
      <h1 class="text-3xl font-bold text-slate-900">Settings</h1>
      <SettingsSection
        initialSchools={initialSchools}
        initialCategories={initialCategories}
        client:load
      />
    </div>
  </DashboardLayout>
</Base>
```

- [ ] **Step 3: Add Settings link to AdminNav**

In `apps/web/src/components/admin/AdminNav.tsx`, add a Settings entry to the `links` array. Import `SlidersHorizontal` from lucide-react:

```typescript
import { BarChart3, Settings, Activity, SlidersHorizontal } from 'lucide-react'

const links = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: BarChart3 },
  { href: '/admin/tools', label: 'Tools', icon: Settings },
  { href: '/admin/analytics', label: 'Analytics', icon: Activity },
  { href: '/admin/settings', label: 'Settings', icon: SlidersHorizontal },
]
```

- [ ] **Step 4: Typecheck**

```bash
pnpm typecheck
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/admin/SettingsSection.tsx apps/web/src/pages/admin/settings.astro apps/web/src/components/admin/AdminNav.tsx
git commit -m "feat: add Settings page with school and category management"
```

---

## Task 7: Update MethodEditor

**Files:**
- Modify: `apps/web/src/components/admin/MethodEditor.tsx`
- Modify: `apps/web/src/pages/admin/tools.astro`

**Interfaces:**
- Consumes: `actions.schools.list()`, `actions.categories.list()`, updated `actions.methods.updateMeta` (schoolId, categoryIds)
- Produces: MethodEditor with dynamic school select and categories checkbox list

- [ ] **Step 1: Update MethodEditor**

Full replacement of `apps/web/src/components/admin/MethodEditor.tsx`:

```typescript
import { useEffect, useState } from 'react'
import { actions } from 'astro:actions'
import { ArrowLeft, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/toggle'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MarkdownPreview } from './MarkdownPreview'
import { ParameterTable, type MethodParam } from './ParameterTable'

interface Method {
  id: string
  name: string
  schoolId: string | null
  schoolName: string | null
  headline: string
  concept: string
  howItWorks: string
  whenToUse: string[]
  useCases: string[]
  examplePrompts: string[]
  notSuitableWhen?: string | null
  guide?: string | null
  intensity?: string | null
  sessionPhase?: string | null
  mcpDescription?: string | null
  enabled: number
  categoryIds: string[]
  parameters: MethodParam[]
}

interface LookupItem { id: string; name: string }

interface MethodEditorProps {
  methodId: string
  initialMethod?: Method
}

const INTENSITIES = ['low', 'medium', 'high']
const PHASES = ['opening', 'exploration', 'intervention', 'consolidation']

export function MethodEditor({ methodId, initialMethod }: MethodEditorProps) {
  const [method, setMethod] = useState<Method | null>(initialMethod ?? null)
  const [schools, setSchools] = useState<LookupItem[]>([])
  const [categories, setCategories] = useState<LookupItem[]>([])
  const [isLoading, setIsLoading] = useState(!initialMethod)
  const [error, setError] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const [metaSaving, setMetaSaving] = useState(false)
  const [guideSaving, setGuideSaving] = useState(false)
  const [metaError, setMetaError] = useState('')
  const [guideError, setGuideError] = useState('')

  useEffect(() => {
    const loadRefs = async () => {
      const [s, c] = await Promise.all([
        actions.schools.list(),
        actions.categories.list(),
      ])
      if (!s.error) setSchools((s.data as { schools: LookupItem[] }).schools ?? [])
      if (!c.error) setCategories((c.data as { categories: LookupItem[] }).categories ?? [])
    }
    loadRefs()

    if (initialMethod) return
    const loadMethod = async () => {
      const { data, error: err } = await actions.methods.get({ id: methodId })
      if (err) { setError('Failed to load method'); setIsLoading(false); return }
      setMethod(data as Method)
      setIsLoading(false)
    }
    loadMethod()
  }, [methodId])

  const patchMeta = async () => {
    if (!method) return
    setMetaSaving(true)
    setMetaError('')
    const { error: err } = await actions.methods.updateMeta({
      id: methodId,
      name: method.name,
      schoolId: method.schoolId,
      categoryIds: method.categoryIds,
      headline: method.headline,
      intensity: method.intensity,
      sessionPhase: method.sessionPhase,
      mcpDescription: method.mcpDescription,
      enabled: method.enabled === 1,
    })
    if (err) setMetaError('Failed to save metadata')
    setMetaSaving(false)
  }

  const patchGuide = async () => {
    if (!method) return
    setGuideSaving(true)
    setGuideError('')
    const { error: err } = await actions.methods.updateGuide({ id: methodId, guide: method.guide ?? null })
    if (err) setGuideError('Failed to save guide')
    setGuideSaving(false)
  }

  const toggleCategory = (catId: string) => {
    setMethod((m) => {
      if (!m) return null
      const has = m.categoryIds.includes(catId)
      return { ...m, categoryIds: has ? m.categoryIds.filter((c) => c !== catId) : [...m.categoryIds, catId] }
    })
  }

  if (isLoading) return <div className='text-slate-500 p-8'>Loading…</div>
  if (error || !method) return <div className='text-red-600 p-8'>{error || 'Method not found'}</div>

  return (
    <div className='space-y-6'>
      <div className='flex items-center gap-4'>
        <a href='/admin/tools' className='flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900'>
          <ArrowLeft className='h-4 w-4' />
          Back to Tools
        </a>
        <h1 className='text-2xl font-bold text-slate-900'>{method.name}</h1>
        <span className='text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded font-mono'>{method.id}</span>
      </div>

      <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
        {/* Left: Metadata */}
        <Card>
          <CardHeader>
            <CardTitle className='text-base'>Metadata</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Name</label>
              <Input
                value={method.name}
                onChange={(e) => setMethod((m) => m ? { ...m, name: e.target.value } : null)}
              />
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>School</label>
              <Select
                value={method.schoolId ?? ''}
                onValueChange={(v) => setMethod((m) => m ? { ...m, schoolId: v || null } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder='Select school…' />
                </SelectTrigger>
                <SelectContent>
                  {schools.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Categories</label>
              {categories.length === 0 ? (
                <p className='text-xs text-slate-400'>No categories yet. Add some in Settings.</p>
              ) : (
                <div className='space-y-1'>
                  {categories.map((cat) => (
                    <label key={cat.id} className='flex items-center gap-2 cursor-pointer'>
                      <input
                        type='checkbox'
                        checked={method.categoryIds.includes(cat.id)}
                        onChange={() => toggleCategory(cat.id)}
                        className='h-4 w-4 rounded border-slate-300'
                      />
                      <span className='text-sm text-slate-700'>{cat.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Intensity</label>
              <Select
                value={method.intensity ?? ''}
                onValueChange={(v) => setMethod((m) => m ? { ...m, intensity: v || null } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder='Select…' />
                </SelectTrigger>
                <SelectContent>
                  {INTENSITIES.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Session Phase</label>
              <Select
                value={method.sessionPhase ?? ''}
                onValueChange={(v) => setMethod((m) => m ? { ...m, sessionPhase: v || null } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder='Select…' />
                </SelectTrigger>
                <SelectContent>
                  {PHASES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>MCP Description</label>
              <textarea
                className='w-full text-sm border border-slate-200 rounded-md px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-slate-900'
                rows={4}
                value={method.mcpDescription ?? ''}
                onChange={(e) =>
                  setMethod((m) => m ? { ...m, mcpDescription: e.target.value || null } : null)
                }
              />
            </div>

            <div className='flex items-center gap-2'>
              <Switch
                checked={method.enabled === 1}
                onCheckedChange={(v) => setMethod((m) => m ? { ...m, enabled: v ? 1 : 0 } : null)}
              />
              <label className='text-sm text-slate-600'>Enabled</label>
            </div>

            {metaError && <p className='text-xs text-red-600'>{metaError}</p>}

            <Button onClick={patchMeta} disabled={metaSaving} className='w-full'>
              <Save className='h-4 w-4 mr-2' />
              {metaSaving ? 'Saving…' : 'Save Metadata'}
            </Button>
          </CardContent>
        </Card>

        {/* NOTE: The remaining two columns (Content card and Guide card) are unchanged from the original.
            Copy them verbatim from the existing MethodEditor.tsx lines 201–end. */}
      </div>
    </div>
  )
}
```

**Important:** The right two columns of the grid (Content card, Guide card, ParameterTable) are unchanged. Copy them from the existing file (lines ~200 to end) into this replacement.

- [ ] **Step 2: Fix tools.astro and ToolManagementSection to use schoolName**

In `apps/web/src/pages/admin/tools.astro`, update the initial server-side mapping:

```typescript
// Change:
category: m.school ?? undefined,
// To:
category: m.schoolName ?? undefined,
```

In `apps/web/src/components/admin/ToolManagementSection.tsx`, update the `fetchTools` client-side mapping (line ~33):

```typescript
// Change:
category: (m.school as string | undefined) ?? undefined,
// To:
category: (m.schoolName as string | undefined) ?? undefined,
```

- [ ] **Step 3: Typecheck**

```bash
pnpm typecheck
```

Expected: no errors.

- [ ] **Step 4: Manual verification**

```bash
pnpm dev
```

Open `http://localhost:4321/admin/settings` — verify Schools and Categories sections render with seeded schools.

Open a method editor (`/admin/tools/body-scan`) — verify School shows "Mindfulness" selected from the dropdown, and Categories shows the checkbox list.

Save metadata — verify school and categories persist on reload.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/admin/MethodEditor.tsx apps/web/src/pages/admin/tools.astro
git commit -m "feat: update MethodEditor with dynamic school select and categories checkboxes"
```
