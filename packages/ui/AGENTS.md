# @repo/ui

## Purpose

Shared UI package. `src/shadcn/` is raw shadcn/Base UI CLI output — isolated so `shadcn add`/`shadcn update` never clobbers hand-written code. `src/components/` holds composed/custom components that build on top of `src/shadcn/`.

## Key commands

- `npx shadcn@latest add <component> -c apps/web` — add a new primitive (run from repo root; the `components.json` alias config routes output to `src/shadcn/`, not `apps/web`)
- `pnpm --filter @repo/ui check-types` — typecheck
- `pnpm --filter @repo/ui lint` — lint

## Conventions

- **Brand, color tokens, and motion conventions** (e.g. `NumberFlow` for standalone metrics, hover/entrance-animation rules) live in root [`.design-system.md`](../../.design-system.md) — read it before building or reviewing a new component.
- Never hand-edit files under `src/shadcn/` — re-run the CLI instead, or the next `shadcn update` will silently overwrite your changes.
- **Exception — `form.tsx` is hand-written.** It was added by hand (the `shadcn add` registry was unreachable from the environment it was created in), and it's adapted for this repo's **Base UI** setup: it wires `react-hook-form` to the native `Label` and replaces Radix's `Slot` (`FormControl`) with a minimal `React.cloneElement`. Do **not** run `shadcn add form` / let `shadcn update` overwrite it — the canonical CLI output is Radix-based and would break here. If you ever regenerate it, re-apply those Base UI adaptations.
- Build composed components in `src/components/`, importing from `@repo/ui/shadcn/components/ui/*`.
- **A `"use client"` directive applies to every export in the file, so pure helpers do not live in one.** `src/chat-cards/format.ts` holds `shortDate`/`relativeTime`/`daysUntil` for exactly this reason: they were in `chat-card.tsx`, which is `"use client"`, which made a pure date formatter a *client reference* — importable from a server component and throwing at render the moment one called it ("Attempted to call shortDate() from the server but shortDate is on the client"). `/admin/decisions` is three read-only server components whose date cells all called it, and the page threw on every load in production. **Neither `tsc` nor `next build` catches this**; the boundary is enforced at runtime, so only loading the page does. Two rules follow. Put a helper with no client-side reason to exist in a directive-free module. And **re-export it from `src/chat-cards/index.ts` straight from that module, never through a `"use client"` one** — re-exporting through a marked module makes it a client reference again, which restores the bug while looking fixed. Same class as `@repo/ai/insights/kinds` and `@repo/ai/admin-image` (`.agents/rules/ai/subpath-exports.md`), one boundary over.

- **A chat card is data in, pixels out** (`src/chat-cards/`). It takes the loaded data as props, never a tool part, and does no fetching. `apps/web` decides which card draws what: `reply-library.tsx` for the main chat, `session-message.tsx` for sessions. `ChatCardPending` is the shared loading state. A card that starts or saves something takes a callback.
- Base UI (not Radix) is the primitive library — components use the `render` prop pattern, not `asChild`.
- Exports are split by extension in `package.json` (`shadcn/lib/*` → `.ts`, `shadcn/components/*` → `.tsx`, fallback `./*` → `.tsx`) — if you add a new `.ts` file under `src/shadcn/`, add a matching export entry.
- Three of the components here are the pieces of the app's **save-state UI flow**, and the rules for using them live in `apps/web/AGENTS.md` (read it before wiring a pending state): `shadcn/components/ui/sonner.tsx`'s `Toaster` is the *only* status channel for a write (one instance, mounted in the app's root layout — don't add a second, and don't build a competing banner/alert component here), `components/shimmer.tsx` is for in-progress **text** where no button exists to hold a spinner, and a spinner (`Loader2` + `animate-spin`) may only ever be rendered **inside a button**. The lone exception is sonner's own loading toast, which draws its spinner itself. Note `Shimmer` takes a single **string** child — it sizes its sweep from the label's length — so build the label first rather than interpolating JSX into it.
