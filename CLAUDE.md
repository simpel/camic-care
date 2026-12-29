@AGENTS.md

## Claude Code

- **Hooks** (`.claude/hooks/`): `guard-edits.sh` blocks edits on `main` and to migrations that are already there. `check-on-stop.sh` runs lint and typecheck before you hand back. If one blocks you, fix the cause; don't work around it with Bash.
