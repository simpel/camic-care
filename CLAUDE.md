@AGENTS.md

## Claude Code

- **Browser testing:** Avoid using Claude in Chrome for automated testing. Manual testing is preferred. Only use browser automation for specific tasks that cannot be verified otherwise (e.g., reading page state, checking specific UI elements that need verification). Do not automate the full feature testing flow.
- **Hooks** (`.claude/hooks/`): `guard-edits.sh` blocks edits on `main`, to migrations already on `main`, and to `packages/ui/src/shadcn/`. `check-on-stop.sh` runs lint and typecheck before you hand back. If one blocks you, fix the cause; don't work around it with Bash.
- **Worktrees**: `claude --worktree <name>` copies the env files listed in `.worktreeinclude`.
