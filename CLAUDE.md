@AGENTS.md

## Claude Code

- **Hooks** (`.claude/hooks/`): `guard-edits.sh` blocks edits on `app`, `main` and `old_site`, and to migrations already on `app` or `main`. `check-on-stop.sh` runs lint and typecheck before you hand back. If one blocks you, fix the cause; don't work around it with Bash.
