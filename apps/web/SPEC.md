# Unified Authentication Experience Specification

## Overview

Consolidate admin and user pages into a single authenticated experience with unified navigation, group-based sidebar, and consistent table patterns across the application.

## Routes

### Public Routes
- `/` — Landing page
- `/login` — Sign in (redirects to `/info/privacy` query check)
- `/info/privacy` — Privacy policy
- `/signup` — Sign up
- `/connect` — OAuth connection flow
- `/onboarding` — Onboarding flow
- `/not-authorized` — Access denied page

### Authenticated Routes (Protected by middleware)
- `/home` — User home dashboard (replaces `/me/index`)
  - Shows basic usage statistics
  - Overview of sessions and tool usage
- `/history` — Session history (replaces `/me/history`)
  - Datatable of all past sessions
  - Pagination and sortable columns
  - Click rows to open details in a sheet/modal
  - Delete action in fixed right column
- `/admin` — Admin dashboard (replaces `/admin/dashboard`)
  - Shows overview cards and analytics
  - Sessions table
  - Charts
- `/admin/tools` — Tool management (unchanged)
- `/admin/tools/[id]` — Tool editor (unchanged)
- `/admin/schools` — School management (unchanged)
- `/admin/categories` — Category management (unchanged)
- `/admin/analytics` — Analytics page (unchanged)
- `/admin/settings` — Settings page (unchanged)

## Navigation Structure

### Sidebar Groups

**Personal**
- Home `/home` (Home icon)
- History `/history` (History icon)

**Admin** (visible only to `role === 'admin'`)
- Dashboard `/admin` (BarChart icon)
- Tools `/admin/tools` (Settings icon)
- Schools `/admin/schools` (GraduationCap icon)
- Categories `/admin/categories` (Tag icon)
- Analytics `/admin/analytics` (Activity icon)
- Settings `/admin/settings` (SlidersHorizontal icon)

Each group rendered as `SidebarGroup` with `SidebarGroupLabel` in the shared authenticated layout.

## Authentication Flow

- **Login redirect:** Any successful login leads to `/home` (not `/me/history`)
- **Admin check:** Middleware checks `user.role === 'admin'` for `/admin/*` routes; redirects to `/not-authorized` if not admin
- **Onboarding:** Redirect to `/onboarding` if user lacks `name` field
- **Session:** Validate session on every protected route; redirect to `/login` if missing

## Layout Components

### AuthenticatedLayout (new unified component)
Replaces both `MeLayout` and `DashboardLayout`. Props:
- `children: ReactNode`
- `isAdmin?: boolean`
- `userName?: string`
- `userEmail?: string`

Features:
- Top header with sidebar trigger, logout button
- Sidebar with grouped navigation
- User profile dropdown in footer with sign-out option
- Consistent padding/spacing across all authenticated pages

### AuthenticatedNav (new unified component)
Replaces both `MeNav` and `AdminNav`. Props:
- `isAdmin?: boolean`
- `userName?: string`
- `userEmail?: string`

Features:
- "Therapy" branding in header
- Personal group (always visible): Home, History
- Admin group (conditional on `isAdmin`): Dashboard, Tools, Schools, Categories, Analytics, Settings
- User profile in footer with dropdown menu

## Data Tables Pattern

All tables across the site follow this pattern:

### Features
- **Pagination:** Previous/Next buttons, page indicator
- **Sorting:** Click column headers to sort; show ↑/↓ indicator
- **Row selection:** Optional (TBD per table)
- **Details view:** Click row to open details in Sheet (for history/sessions)
- **Actions column:** Right-aligned, fixed to right on horizontal scroll
  - Delete icon button (no label, ghost variant)
  - Any other row-level actions in this column

### Implementation
- Use `@tanstack/react-table` (already used in `SessionsTable`)
- Wrap in `Card` with header
- Use custom `Table` component from `components/ui/table`
- Fixed actions column: CSS `position: sticky; right: 0; z-index: 10` with background

## History Page (`/history`)

### Data Structure
```
{
  id: string
  toolId: string
  toolName: string  // human-readable name (e.g., "My Tool" from tool registry)
  invokedAt: string  // ISO timestamp
  sessionId?: string  // link to session
  status?: 'success' | 'error'  // optional execution status
}
```

### Table Columns
1. Tool Name (text, sortable by toolId)
2. Invoked At (date + time, sortable)
3. Status (optional, if provided)
4. Actions (fixed right column)
   - Delete button (trash icon)

### Details Sheet
Click row to open right-side sheet showing:
- Tool name
- Invoked date/time
- Session ID (if available)
- Status
- Close button in header

## Home Page (`/home`)

### Content
- Welcome message: "Hi {firstName}, [usage sentence]"
- Usage statistics cards:
  - Total sessions
  - Total tool invocations
  - Most-used tool
  - Average tools per session
- Optional: Mini chart of usage over past 7 days

### Usage Sentence Logic
- No history: "Hi {firstName}, no tool history yet. Start a session with Claude to see it here."
- High usage (≥3 per day): "Hi {firstName}, you've been busy — averaging {N} tool uses per day since you joined."
- Medium usage (≥1 per day): "Hi {firstName}, you've used {N} tools over the past {X} days."
- Low usage: "Hi {firstName}, you've run {N} tool{s} since joining."

## Middleware Updates

Path patterns to protect:
- `/home` → requires auth, redirect to `/login`
- `/history` → requires auth, redirect to `/login`
- `/admin` and `/admin/*` → requires auth + admin role, redirect to `/not-authorized` if not admin
- `/onboarding` → if user has `name`, redirect to `/home`

Redirect on successful login: → `/home` (currently `/me/history`)

## Data API Endpoints

Assume API provides (no changes needed):
- `GET /api/me/history` — returns `{ history: [] }` with history entries
- `GET /api/me/overview` — returns usage stats for home page (TBD schema)
- `GET /api/auth/get-session` — returns `{ user, session }`
- `POST /api/auth/sign-out` — logs out user

## Migration Notes

- Delete `/pages/me/` directory (move content to root)
- Keep `/pages/admin/` structure unchanged
- Rename `MeLayout.tsx` → `AuthenticatedLayout.tsx` (refactor + enhance)
- Rename `MeNav.tsx` → `AuthenticatedNav.tsx` (refactor + enhance with groups)
- Create new `HistoryTable.tsx` component (datatable with details sheet)
- Create new `/pages/home.astro` (replaces `/pages/me/index.astro`)
- Create new `/pages/history.astro` (replaces `/pages/me/history.astro`)
- Update `middleware.ts` redirect logic
- Update any links in other pages/components that reference `/me/*`

## Accessibility & UX

- Sortable column headers: use `cursor-pointer` and focus styles
- Details sheet: slide from right, close on Escape or close button
- Pagination: disable buttons when at boundaries
- Action buttons: icon-only, use tooltips or aria-labels
- Active nav link: highlight current page in sidebar
- Mobile: sidebar triggers drawer on small screens (already handled by Sidebar component)
