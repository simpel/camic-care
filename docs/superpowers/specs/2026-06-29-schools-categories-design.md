# Schools & Categories — Design Spec

**Date:** 2026-06-29  
**Status:** Approved

## Overview

Add admin-managed `schools` (therapeutic orientation, e.g. CBT, Mindfulness) and `categories` (presenting problem, e.g. Anxiety, Depression) as first-class DB entities. Methods reference one school (1:1) and many categories (many-to-many). Both are manageable from a new `/admin/settings` page.

---

## Data Layer

### New tables

#### `schools`
| column | type | notes |
|--------|------|-------|
| `id` | `text` PK | slug, e.g. `"cbt"` |
| `name` | `text NOT NULL` | display name, e.g. `"CBT"` |
| `createdAt` | `text NOT NULL` | `datetime('now')` default |

#### `categories`
| column | type | notes |
|--------|------|-------|
| `id` | `text` PK | slug, e.g. `"anxiety"` |
| `name` | `text NOT NULL` | display name, e.g. `"Anxiety"` |
| `createdAt` | `text NOT NULL` | `datetime('now')` default |

#### `method_categories` (join table)
| column | type | notes |
|--------|------|-------|
| `methodId` | `text` FK → `methods.id` CASCADE DELETE | |
| `categoryId` | `text` FK → `categories.id` CASCADE DELETE | |
| composite PK | `(methodId, categoryId)` | |

### Migration for `methods.school`

Current: `school text NOT NULL` (free text).

Steps:
1. Create `schools` table; seed from distinct `methods.school` values (use slug = lowercase name).
2. Create `categories` and `method_categories` tables.
3. Add `school_id text` column to `methods` (nullable FK → `schools.id`).
4. Backfill: `UPDATE methods SET school_id = school` (slugs match after seeding).
5. Drop old `school` column from `methods`.

`toolInvocations.school` stays denormalized text — no change.

---

## API Layer

All routes are admin-guarded (existing auth middleware).

### Schools routes

```
GET    /api/admin/schools          → { schools: School[] }
POST   /api/admin/schools          body: { id, name } → School
PUT    /api/admin/schools/:id      body: { name } → School
DELETE /api/admin/schools/:id      → 409 if any method references it, else 200
```

### Categories routes

```
GET    /api/admin/categories       → { categories: Category[] }
POST   /api/admin/categories       body: { id, name } → Category
PUT    /api/admin/categories/:id   body: { name } → Category
DELETE /api/admin/categories/:id   → 200 (cascades via method_categories)
```

### Updated method routes

`GET /api/admin/methods/:id` — response gains `schoolId: string | null` and `categories: string[]` (array of category IDs).

`PUT /api/admin/methods/:id` — accepts `schoolId?: string | null` and `categoryIds?: string[]`. Updating `categoryIds` replaces the full set: delete all existing `method_categories` for the method, then insert new rows.

---

## Web Layer

### Architecture

Uses Astro server-side actions + React islands. Forms use shadcn/ui components with Zod validation via `react-hook-form` + `@hookform/resolvers/zod`.

### New page: `/admin/settings`

`apps/web/src/pages/admin/settings.astro` — server-rendered shell, loads initial schools + categories via fetch to API, passes as props to React island.

#### `SettingsSection` React component

Two sub-sections rendered as `<Card>` each:

**Schools section**
- Table: name, slug, delete button (row action, icon-only)
- Inline add form: name input (auto-derives slug: `name.toLowerCase().replace(/\s+/g, '-')`), submit button with `<Plus>` icon
- Delete blocked if referenced → show inline error toast
- shadcn `<Form>` + `<Input>` + zod schema: `z.object({ name: z.string().min(1) })`

**Categories section**
- Same pattern
- Delete cascades silently; no block needed

### Admin nav

Add "Settings" link to `AdminNav` pointing to `/admin/settings`.

### `MethodEditor` changes

`apps/web/src/components/admin/MethodEditor.tsx`:

- Remove hardcoded `SCHOOLS` array
- **School field**: `<Select>` populated from `GET /api/admin/schools` (loaded on mount). Value stored as `schoolId`. Saved with existing meta save flow.
- **Categories field**: new multi-select below school. Checkbox list or `<Combobox>` populated from `GET /api/admin/categories`. Stores array of selected category IDs. Saved together with `schoolId` in the meta save call.

### Actions

`apps/web/src/actions/index.ts` gains two new action groups:

```ts
schools: { list, create, update, delete }
categories: { list, create, update, delete }
```

`methods.updateMeta` gains `schoolId: z.string().nullable().optional()` and `categoryIds: z.array(z.string()).optional()`.

---

## Out of scope

- Assigning categories to in-memory registry tools (TypeScript tool files). Those remain code-only and don't appear in the admin editor.
- Public-facing filtering by school/category on the landing page.
- Reordering schools or categories.
