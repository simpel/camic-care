# apps/web

## Purpose

Next.js 16 App Router app — pages, API routes, the MCP route, and UI composition. Auth (Better Auth) lives here since sessions are request-scoped to this app.

## Key commands

- `pnpm --filter web dev` — dev server (port 3030 by default; `PORT=…` overrides)
- `pnpm --filter web build` — production build
- `pnpm --filter web check-types` — typecheck (also runs `next typegen`)
- `pnpm --filter web mcp:inspector` — launch MCP Inspector's UI (paste `http://localhost:3030/api/mcp`, transport Streamable HTTP, header `Authorization: Bearer <MCP_API_KEY>`); requires `pnpm dev` running
- `pnpm --filter web mcp:inspector:cli` — non-interactive `tools/list` check against the local MCP route via `MCP_API_KEY`

## Conventions

- Brand, color tokens, and motion conventions (e.g. `NumberFlow` for standalone metrics/stats) live in root [`.design-system.md`](../../.design-system.md) — read it before building or reviewing UI.
- Env vars live in `.env` (local) — see `.env.example` for the full list. `DATABASE_URL`/`DIRECT_URL` are duplicated here from `packages/db/.env` because Next.js only loads env files from the app directory, not the monorepo root.
- **`apps/web/vercel.json` is the only `vercel.json`** — cron schedules and any other Vercel config belong here, not at the repo root. Vercel reads exactly one `vercel.json`: the one inside the project's Root Directory, which is `apps/web`. A root-level `vercel.json` used to exist alongside this one; it was inert (every cron added to it never ran), the two silently drifted, and one commit had to reconcile them by hand before the root copy was deleted. Do not re-add it.
- Import shadcn primitives from `@repo/ui/shadcn/components/ui/*`, composed components from `@repo/ui/components/*`. Never edit `@repo/ui`'s `src/shadcn/` directly from this app.
- **Forms are always shadcn `Form` + react-hook-form + zod.** `useForm({ resolver: zodResolver(schema) })` with `FormField`/`FormItem`/`FormLabel`/`FormControl`/`FormDescription`/`FormMessage` — never `useState`-backed inputs with a hand-written validation branch, however small the form (`src/features/waitlist/join-waitlist-form.tsx` is the minimal reference, `src/features/profile/intake/` the save-on-blur one). The schema lives in its own module next to the form, **not** inside the client component, because the server action that receives the values re-parses it: the resolver is what makes the error land under the right field, the server parse is the actual check, and a server action is a public endpoint either way. Keep schemas non-transforming (`z.string()`, not `.transform(v => v === "" ? null : v)`) and normalize after parsing — a transforming schema makes react-hook-form's input and output types diverge, which then infects every generic in the component. Validation messages belong in `FormMessage`; the toast reports the *write*, not the validation.
- **Save-state UI flow** — one pattern for every user-triggered write (server action, form save, preference toggle, admin row action). Reference implementations: `src/features/profile/settings/*` (cadence/toggle pickers), `app/admin/users/users-table.tsx`. The rules:
  1. **Every write has a pending state.** There is no "this one saves too fast to need one" — the state exists for the slow network, not the fast one.
  2. **The toast is the only thing that says what is happening.** `toast.loading(…)` when the call starts, resolved into `toast.success(…)` or `toast.error(…)` when it lands — all three, never just the error. Do **not** also write the status as page text ("Saving…", "Saved"): the in-page affordances in rules 4-5 are non-verbal on purpose, and two status channels drift out of sync and disagree. The toast is also the only part of this that still works once the user has scrolled the control off screen, which is the common case in the main thread chat.
  3. **Every one of those toasts is the same UI**: sonner, through the single `Toaster` mounted in `app/layout.tsx` — never a bespoke banner, inline alert, or notification component. Each flow passes a **stable `id`** (a module-level `const`, e.g. `RATING_TOAST`) so repeating the action replaces its own toast instead of stacking a column of them. One id per *flow*, not per component: two flows on one screen that can legitimately overlap (the check-in widget's rating and its note/tags save) get separate ids; a per-row action keys the id by row id (`{ id: userId }`).
  4. **In the page, the control that did the work carries the spinner, and the fields it saves are disabled.** `Loader2` + `animate-spin` inside that button (swapping its icon, or added ahead of its label), `disabled` on every input and button the write covers. The **label stays put** — a button that relabels itself "Saving…" is rule 2's page text wearing a button, and it makes the control resize under the cursor. Disabled alone is not a pending state — it reads as "broken", not "working"; the spinner is what says the request is still in flight. On an optimistic control the flip is instant, but the pending state and the toast still run: the user has seen their own click, not the server's answer.
  5. **When there is no button to put a spinner in, `Shimmer` the text instead** (`@repo/ui/components/shimmer`) — for a control that disappears as part of the action (tapping a check-in rating swaps the whole grid out) or a surface with no acting control at all (`chat-client.tsx`'s streaming lines). Shimmer the text that is being produced or updated, not an added "Saving…" line — that sentence belongs to the toast, per rule 2.
  6. **A spinning icon may only ever appear inside a button.** Never next to a heading, in a card, in a table cell, or as a page-level loading state — those are Shimmer or a skeleton. The one exception is sonner's own loading toast, which draws its spinner itself (`packages/ui/src/shadcn/components/ui/sonner.tsx`).

  Rule 6 is absolute; the rest apply to **writes**. The auth forms (`sign-in-form.tsx`, `claim-form.tsx`, `logout-button.tsx`, `account-menu.tsx`) deliberately sit outside this pattern — they end in a redirect or an emailed link rather than a saved value, so there is no success state to toast (the new page *is* the success state) and their button labels carry the status instead. Streaming chat is its own thing too: `chat-client.tsx` is rule 5 all the way down, since a token stream has no completion moment worth a toast.
- `lib/auth.ts` (server) and `lib/auth-client.ts` (browser) are the only places that construct Better Auth instances — import `auth`/`authClient` from there, don't re-instantiate.
- `app/api/[transport]/route.ts` (matches `mcp-handler`'s expected mount convention — URL is still `/api/mcp`) is auth-gated (Better Auth OAuth session via `withMcpAuth`, or `MCP_API_KEY` bearer token as a dev-only shortcut for non-browser clients like MCP Inspector's CLI) before delegating to `@repo/mcp`'s stateless handler — keep it that way when adding real tools.
- `proxy.ts` (Next 16's renamed `middleware.ts`) does two things: (1) answers CORS (incl. OPTIONS preflight) with `Access-Control-Allow-Origin: *` for the MCP OAuth + transport endpoints (`/api/auth/mcp/*`, `/api/mcp`) so browser-based MCP clients (claude.ai, Inspector's "Direct" mode) can reach them — these authenticate with a bearer token/PKCE, never cookies, so wildcard-origin is safe; Better Auth also sets `*` on the actual responses. (2) Injects an `x-pathname` request header on page routes so authed layouts can build redirect-after-login URLs. The credentialed session endpoints (`/api/auth/sign-in/*`, `get-session`) deliberately get **no** CORS — they must stay same-origin, which is why `lib/auth-client.ts` sets no `baseURL` (defaults to the current origin) and `auth.ts` trusts `VERCEL_URL` + `AUTH_TRUSTED_ORIGINS` for CSRF on preview deploys.

## Paid-tier, admin, and main-thread routing

Split into separate files under `.agents/rules/web/` — each independently under Antigravity's ~12,000-character nested-file limit (root `AGENTS.md`'s "Monorepo structure" section explains why). Claude Code pulls all five in below; Antigravity loads them on its own, glob-scoped to the paths named in each.

@../../.agents/rules/web/paid-tier-routes.md
@../../.agents/rules/web/crons.md
@../../.agents/rules/web/crons-retrieval.md
@../../.agents/rules/web/main-thread-content.md
@../../.agents/rules/web/admin-cms.md
