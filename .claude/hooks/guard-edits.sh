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

branch=$(git branch --show-current)
case "$branch" in
  main|app|old_site)
    echo "On $branch. Create a branch from app first: git switch -c claude/<feature-name> origin/app" >&2
    exit 2 ;;
esac

case "$rel" in
  packages/db/prisma/migrations/*)
    for base in main app; do
      if git -C "$root" cat-file -e "origin/$base:$rel" 2>/dev/null; then
        echo "$rel is already on $base, so it may be applied. Write a new migration instead." >&2
        exit 2
      fi
    done ;;
esac
