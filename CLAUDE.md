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
