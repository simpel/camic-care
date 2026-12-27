# packages/config

## Purpose

Shared config, nested as two workspace packages: `eslint-config/` (`@repo/eslint-config`) and `typescript-config/` (`@repo/typescript-config`).

## Key commands

None directly — these are consumed by other packages' `lint`/`check-types` scripts.

## Conventions

- `typescript-config` exposes `base.json`, `nextjs.json`, `react-library.json` — extend the one matching the consuming package's kind, don't duplicate compiler options locally.
- Packages that are bundled by Next.js/Turbopack (rather than run standalone via `tsc`/`ts-node`) should override `module`/`moduleResolution` to `ESNext`/`Bundler` in their own `tsconfig.json` — see `packages/db` and `packages/mcp` for the pattern. This avoids NodeNext's mandatory `.js` extension on relative imports, which Turbopack's resolver doesn't follow the same way `tsc` does.
- `eslint-config` exposes `base.js`, `next.js`, `react-internal.js` — same rule, extend rather than duplicate.
