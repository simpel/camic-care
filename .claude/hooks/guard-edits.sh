#!/usr/bin/env bash
# PreToolUse (Edit|Write): enforces the file boundaries in AGENTS.md. Exit 2 blocks and shows stderr to Claude.
file=$(jq -r '.tool_input.file_path // empty')
[ -n "$file" ] || exit 0

dir=$(dirname "$file")
while [ ! -d "$dir" ]; do dir=$(dirname "$dir"); done
cd "$dir" 2>/dev/null || exit 0

# Only this repo and its worktrees; edits elsewhere are none of our business.
common() { git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null; }
[ -n "$(common .)" ] && [ "$(common .)" = "$(common "$CLAUDE_PROJECT_DIR")" ] || exit 0

root=$(git rev-parse --show-toplevel)
rel=$(git rev-parse --show-prefix)${file#"$dir"/}

if [ "$(git branch --show-current)" = main ]; then
  echo "On main. Create a branch first: git switch -c claude/<feature-name>" >&2
  exit 2
fi

case "$rel" in
  packages/db/prisma/migrations/*)
    if git -C "$root" cat-file -e "origin/main:$rel" 2>/dev/null; then
      echo "$rel is already on main, so it may be applied. Write a new migration instead (.agents/rules/db/migrations.md)." >&2
      exit 2
    fi ;;
  packages/ui/src/shadcn/*/form.tsx) ;;
  packages/ui/src/shadcn/*)
    echo "$rel is overwritten by 'shadcn update'. Compose or wrap it outside src/shadcn/ (packages/ui/AGENTS.md)." >&2
    exit 2 ;;
esac
