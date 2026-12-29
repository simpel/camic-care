#!/usr/bin/env bash
# Stop: lint and typecheck before Claude hands back, if there are uncommitted code changes.
# Turbo caches passing results, so an unchanged tree costs about a second.
input=$(cat)
# Already sent back once for this: let Claude stop rather than loop.
[ "$(jq -r '.stop_hook_active // false' <<<"$input")" = true ] && exit 0

cd "$(jq -r '.cwd // empty' <<<"$input")" 2>/dev/null || cd "$CLAUDE_PROJECT_DIR" || exit 0
cd "$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
[ -f turbo.json ] && [ -d node_modules ] || exit 0
[ -n "$(git status --porcelain -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.prisma')" ] || exit 0

if ! out=$(pnpm exec turbo run lint check-types --output-logs=errors-only 2>&1); then
  { echo "Lint or typecheck failed. Fix what your changes caused; if it was already broken, say so and stop."
    tail -n 60 <<<"$out"; } >&2
  exit 2
fi
