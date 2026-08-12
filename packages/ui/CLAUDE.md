# @repo/ui

## Purpose

Shared UI package. `src/shadcn/` is raw shadcn/Base UI CLI output — isolated so `shadcn add`/`shadcn update` never clobbers hand-written code. `src/components/` holds composed/custom components that build on top of `src/shadcn/`.

## Key commands

- `npx shadcn@latest add <component> -c apps/web` — add a new primitive (run from repo root; the `components.json` alias config routes output to `src/shadcn/`, not `apps/web`)
- `pnpm --filter @repo/ui check-types` — typecheck
- `pnpm --filter @repo/ui lint` — lint

## Conventions

- Never hand-edit files under `src/shadcn/` — re-run the CLI instead, or the next `shadcn update` will silently overwrite your changes.
- **Exception — `form.tsx` is hand-written.** It was added by hand (the `shadcn add` registry was unreachable from the environment it was created in), and it's adapted for this repo's **Base UI** setup: it wires `react-hook-form` to the native `Label` and replaces Radix's `Slot` (`FormControl`) with a minimal `React.cloneElement`. Do **not** run `shadcn add form` / let `shadcn update` overwrite it — the canonical CLI output is Radix-based and would break here. If you ever regenerate it, re-apply those Base UI adaptations.
- **Exception — `dialog.tsx`'s `Dialog` and `sheet.tsx`'s `Sheet` default `disablePointerDismissal` to `true`** (upstream default: `false`). Base UI's touch outside-press dismissal is "sloppy": a touchstart on the backdrop followed by >10px of touchmove closes the dialog — indistinguishable from a finger trying to scroll the page behind it. Since the backdrop covers the full viewport, that turned any attempt to scroll a page taller than the dialog into an accidental dismiss, after which the same drag scrolled the now-unlocked page (reported as "the dialog doesn't lock scroll" — join-waitlist dialog on `/` was the repro). Escape and the explicit close button are unaffected; only outside-press (click/tap/drag on the backdrop) is disabled by default. If you re-run `shadcn update` over these two files, re-apply this default — a call site can still opt back into outside-press dismissal with `disablePointerDismissal={false}`.
- Build composed components in `src/components/`, importing from `@repo/ui/shadcn/components/ui/*`.
- Base UI (not Radix) is the primitive library — components use the `render` prop pattern, not `asChild`.
- Exports are split by extension in `package.json` (`shadcn/lib/*` → `.ts`, `shadcn/components/*` → `.tsx`, fallback `./*` → `.tsx`) — if you add a new `.ts` file under `src/shadcn/`, add a matching export entry.
- Three of the components here are the pieces of the app's **save-state UI flow**, and the rules for using them live in `apps/web/CLAUDE.md` (read it before wiring a pending state): `shadcn/components/ui/sonner.tsx`'s `Toaster` is the *only* status channel for a write (one instance, mounted in the app's root layout — don't add a second, and don't build a competing banner/alert component here), `components/shimmer.tsx` is for in-progress **text** where no button exists to hold a spinner, and a spinner (`Loader2` + `animate-spin`) may only ever be rendered **inside a button**. The lone exception is sonner's own loading toast, which draws its spinner itself. Note `Shimmer` takes a single **string** child — it sizes its sweep from the label's length — so build the label first rather than interpolating JSX into it.
