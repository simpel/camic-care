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
- Env vars live in `.env.local` — copy `env.example`, which lists them all. `DATABASE_URL` is duplicated here from `packages/db/.env` because Next.js only loads env files from the app directory, not the monorepo root.
- **`apps/web/vercel.json` is the only `vercel.json`** — cron schedules and any other Vercel config belong here, not at the repo root. Vercel reads exactly one `vercel.json`: the one inside the project's Root Directory, which is `apps/web`. A root-level `vercel.json` used to exist alongside this one; it was inert (every cron added to it never ran), the two silently drifted, and one commit had to reconcile them by hand before the root copy was deleted. Do not re-add it. Self-hosted, `scripts/run-crons.mjs` reads the same file, so schedules still go here (`docs/deployment-coolify.md`).
- Import shadcn primitives from `@repo/ui/shadcn/components/ui/*`, composed components from `@repo/ui/components/*`. Never edit `@repo/ui`'s `src/shadcn/` directly from this app.
- **Forms are always shadcn `Form` + react-hook-form + zod.** `useForm({ resolver: zodResolver(schema) })` with `FormField`/`FormItem`/`FormLabel`/`FormControl`/`FormDescription`/`FormMessage` — never `useState`-backed inputs with a hand-written validation branch, however small the form (`src/features/waitlist/join-waitlist-form.tsx` is the minimal reference, `src/features/profile/intake/` the save-on-blur one). The schema lives in its own module next to the form, **not** inside the client component, because the server action that receives the values re-parses it: the resolver is what makes the error land under the right field, the server parse is the actual check, and a server action is a public endpoint either way. Keep schemas non-transforming (`z.string()`, not `.transform(v => v === "" ? null : v)`) and normalize after parsing — a transforming schema makes react-hook-form's input and output types diverge, which then infects every generic in the component. Validation messages belong in `FormMessage`; the toast reports the *write*, not the validation.
- **Save-state UI flow** — one pattern for every user-triggered write (server action, form save, preference toggle, admin row action). Reference implementations: `src/features/profile/settings/*` (cadence/toggle pickers), `app/admin/users/users-table.tsx`. The rules:
  1. **Every write has a pending state.** There is no "this one saves too fast to need one" — the state exists for the slow network, not the fast one.
  2. **The toast is the only thing that says what is happening.** `toast.loading(…)` when the call starts, resolved into `toast.success(…)` or `toast.error(…)` when it lands — all three, never just the error. Do **not** also write the status as page text ("Saving…", "Saved"): the in-page affordances in rules 4-5 are non-verbal on purpose, and two status channels drift out of sync and disagree. The toast is also the only part of this that still works once the user has scrolled the control off screen, which is the common case in the main thread chat.
  3. **Every one of those toasts is the same UI**: sonner, through the single `Toaster` mounted in `app/layout.tsx` — never a bespoke banner, inline alert, or notification component. Each flow passes a **stable `id`** (a module-level `const`, e.g. `RATING_TOAST`) so repeating the action replaces its own toast instead of stacking a column of them. One id per *flow*, not per component: two flows on one screen that can legitimately overlap (the check-in widget's rating and its note/tags save) get separate ids; a per-row action keys the id by row id (`{ id: userId }`).
  4. **In the page, the control that did the work carries the spinner, and the fields it saves are disabled.** `Loader2` + `animate-spin` inside that button (swapping its icon, or added ahead of its label), `disabled` on every input and button the write covers. The **label stays put** — a button that relabels itself "Saving…" is rule 2's page text wearing a button, and it makes the control resize under the cursor. Disabled alone is not a pending state — it reads as "broken", not "working"; the spinner is what says the request is still in flight. On an optimistic control the flip is instant, but the pending state and the toast still run: the user has seen their own click, not the server's answer.
  5. **When there is no button to put a spinner in, `Shimmer` the text instead** (`@repo/ui/components/shimmer`) — for a control that disappears as part of the action (tapping a check-in rating swaps the whole grid out) or a surface with no acting control at all (the chat's streaming lines). Shimmer the text that is being produced or updated, not an added "Saving…" line — that sentence belongs to the toast, per rule 2.
  6. **A spinning icon may only ever appear inside a button.** Never next to a heading, in a card, in a table cell, or as a page-level loading state — those are Shimmer or a skeleton. The one exception is sonner's own loading toast, which draws its spinner itself (`packages/ui/src/shadcn/components/ui/sonner.tsx`).

  Rule 6 is absolute; the rest apply to **writes**. The auth forms (`sign-in-form.tsx`, `claim-form.tsx`, `logout-button.tsx`, `account-menu.tsx`) deliberately sit outside this pattern — they end in a redirect or an emailed link rather than a saved value, so there is no success state to toast (the new page *is* the success state) and their button labels carry the status instead. Streaming chat is its own thing too: it is rule 5 all the way down, since a token stream has no completion moment worth a toast.
- **Error pages are two files with one body.** `app/error.tsx` catches a failed *page*; `app/global-error.tsx` catches a failed *root layout* — the common outage here, since `app/layout.tsx` awaits `getSession()` and `getHeaderAccountData()` and so takes every route down at once when the database is unreachable. Both render `src/components/error-state.tsx`, the only place their copy lives, which shows `error.digest` and nothing else off the error — `error.message` on a server throw is a stack frame or a Prisma invocation in production (same rule as `src/features/chat/chat-errors.ts`). Both also `Sentry.captureException` (#239): `instrumentation.ts`'s `onRequestError` only sees errors that went through a request, so a client render error would otherwise go unreported. Three things about `global-error.tsx` are easy to get wrong. It replaces the layout, so it owns its `<html>`/`<body>`/`globals.css`/font (`lib/fonts.ts`, shared with the layout for this reason) and resolves next-themes' `theme` key itself. **It renders on the client** — Next answers a root-layout SSR throw with its own `__next_error__` shell and this appears only once that hydrates — so a `<script>` here would never run. Its "Try again" is `window.location.reload()`, because `reset()` alone re-renders the same failed payload and there is no healthy router above it to `refresh()`; `error.tsx` pairs `router.refresh()` with `reset()` for that reason.
- `lib/auth.ts` (server) and `lib/auth-client.ts` (browser) are the only places that construct Better Auth instances — import `auth`/`authClient` from there, don't re-instantiate.
- `app/api/[transport]/route.ts` (matches `mcp-handler`'s expected mount convention — URL is still `/api/mcp`) is auth-gated (Better Auth OAuth session via `withMcpAuth`, or `MCP_API_KEY` bearer token as a dev-only shortcut for non-browser clients like MCP Inspector's CLI) before delegating to `@repo/mcp`'s stateless handler — keep it that way when adding real tools.
- `proxy.ts` (Next 16's renamed `middleware.ts`) does two things: (1) answers CORS (incl. OPTIONS preflight) with `Access-Control-Allow-Origin: *` for the MCP OAuth + transport endpoints (`/api/auth/mcp/*`, `/api/mcp`) so browser-based MCP clients (claude.ai, Inspector's "Direct" mode) can reach them — these authenticate with a bearer token/PKCE, never cookies, so wildcard-origin is safe; Better Auth also sets `*` on the actual responses. (2) Injects an `x-pathname` request header on page routes so authed layouts can build redirect-after-login URLs. The credentialed session endpoints (`/api/auth/sign-in/*`, `get-session`) deliberately get **no** CORS — they must stay same-origin, which is why `lib/auth-client.ts` sets no `baseURL` (defaults to the current origin) and `auth.ts` trusts `VERCEL_URL` + `AUTH_TRUSTED_ORIGINS` for CSRF on preview deploys.

## Topic rules

Loaded automatically when you touch a matching file. Open one yourself if you are planning before editing.

- [`web/paid-tier-routes.md`](../../.agents/rules/web/paid-tier-routes.md): Stripe webhook, checkout, chat route
- [`web/crons.md`](../../.agents/rules/web/crons.md): every cron: schedule, auth, duplicate-send safety
- [`web/crons-retrieval.md`](../../.agents/rules/web/crons-retrieval.md): threshold calibration and cue drafting
- [`web/crons-decision.md`](../../.agents/rules/web/crons-decision.md): reward accrual and policy training
- [`web/main-thread-content.md`](../../.agents/rules/web/main-thread-content.md): home, technique and session routes, emails, library
- [`web/admin-cms.md`](../../.agents/rules/web/admin-cms.md): `/admin` models, content and images

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
