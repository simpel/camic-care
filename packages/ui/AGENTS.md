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
- **Chat cards dispatch on a card id, never on a tool name** (`src/chat-cards/card-registry.ts`). `CHAT_CARDS` maps a card id to one component; `cardIdForPart(part)` is the single place that decides which card draws a given tool part. One card id owns one component, but a tool may map to several ids and several tools may map to the same id. This replaced a map keyed directly on the tool part's `type`, which made the chat tool surface un-mergeable — two tools differing only in the shape they return (a mood *trend* against a mood *list*) could not become one tool with a view parameter, because the second view had nowhere to dispatch from. **A multi-view tool must discriminate on its `input`, never its `output`**: a card is mounted as soon as the tool call appears so it can draw its own skeleton, which is long before any output exists. Adding a card means a tool in `packages/ai/src/chat/tools.ts`, one entry here, and — only for a multi-view tool — a line in `cardIdForPart`. `apps/web`'s `message-row.tsx` layers two app-local ids (`upgrade-required`, `session-reference`) on top of this map rather than adding them here, since both reach for app-only routes.
- Base UI (not Radix) is the primitive library — components use the `render` prop pattern, not `asChild`.
- Exports are split by extension in `package.json` (`shadcn/lib/*` → `.ts`, `shadcn/components/*` → `.tsx`, fallback `./*` → `.tsx`) — if you add a new `.ts` file under `src/shadcn/`, add a matching export entry.
- Three of the components here are the pieces of the app's **save-state UI flow**, and the rules for using them live in `apps/web/AGENTS.md` (read it before wiring a pending state): `shadcn/components/ui/sonner.tsx`'s `Toaster` is the *only* status channel for a write (one instance, mounted in the app's root layout — don't add a second, and don't build a competing banner/alert component here), `components/shimmer.tsx` is for in-progress **text** where no button exists to hold a spinner, and a spinner (`Loader2` + `animate-spin`) may only ever be rendered **inside a button**. The lone exception is sonner's own loading toast, which draws its spinner itself. Note `Shimmer` takes a single **string** child — it sizes its sweep from the label's length — so build the label first rather than interpolating JSX into it.
