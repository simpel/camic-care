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
- Build composed components in `src/components/`, importing from `@repo/ui/shadcn/components/ui/*`.
- Base UI (not Radix) is the primitive library — components use the `render` prop pattern, not `asChild`.
- Exports are split by extension in `package.json` (`shadcn/lib/*` → `.ts`, `shadcn/components/*` → `.tsx`, fallback `./*` → `.tsx`) — if you add a new `.ts` file under `src/shadcn/`, add a matching export entry.
