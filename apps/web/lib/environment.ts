/**
 * Whether this is a *local developer machine* — the only environment where
 * developer-only affordances (the dev user switcher, the debug-data copy
 * button, magic-link token capture) may exist.
 *
 * **Why this is not `!isProduction()`.** It used to be, and that was a hole.
 * `isProduction()` answers "is this the live site", so it is false on Vercel
 * Preview — and Preview is not a sandbox here: Vercel's Neon integration
 * assigns each preview deployment a branch *cloned from `production`* (see
 * packages/db/AGENTS.md), and `seed-if-preview.mjs` then seeds the
 * `dev-seed-*` accounts into that clone. Gating dev tooling on
 * `!isProduction()` therefore published an unauthenticated "become
 * dev-seed-admin" button, over real production rows, to anyone who could
 * open a preview URL.
 *
 * Keyed on VERCEL_ENV being *unset*, which is true only off-platform. Every
 * Vercel environment — production, preview, and `vercel dev` — reads as
 * not-development, so a new environment name can never opt itself in by
 * accident. `NODE_ENV` is deliberately not consulted: `next build && next
 * start` locally is still a local machine, and the affordances should work
 * there.
 *
 * Callers that gate *server* behaviour must check this in the action or
 * handler body, not only where the UI renders — a Server Action is reachable
 * by its id whether or not a button for it was drawn (CVE-2026-64643).
 */
export function isDevEnvironment(): boolean {
  return !(process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV);
}
