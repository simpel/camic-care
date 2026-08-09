# Repo-wide instructions

## Branch strategy

- **`main` is production.** Deployed live; never target it directly with a feature PR.
- **`preview` is the default/integration branch.** It's the GitHub repo's default branch, and where all new work lands first.
- New branches fork from `preview`. Pull requests target `preview` (`gh pr create --base preview` — though `preview` being the repo default means this is now the default target anyway). `main` only receives merges from `preview` (a release/promotion step), never a feature branch directly.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`simpel/camic-health`), managed via `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Multi-context — root `CONTEXT-MAP.md` + per-package `CONTEXT.md`/`docs/adr/` under `apps/*` and `packages/*`. See `docs/agents/domain.md`.

## Testing

- **Browser testing:** Avoid using Claude in Chrome for automated testing. Manual testing is preferred. Only use browser automation for specific tasks that cannot be verified otherwise (e.g., reading page state, checking specific UI elements that need verification). Do not automate the full feature testing flow.

## Multi-agent & Worktree Conventions

- **Worktree Isolation**: When working alongside another agent (e.g., Antigravity), ALWAYS operate inside a dedicated git worktree (`git worktree add ../camic-health-claude -b feature/claude-<task>`). Do not make changes in the primary checkout if another agent is active there.
- **Branch Naming**: Use `claude/<feature-name>` for Claude Code branches.
- **PR Base Target**: Always target `preview` (`gh pr create --base preview`).
- **Concurrent Dev Servers**: Override ports if another dev server is active (e.g., `PORT=3001 pnpm --filter web dev`).
