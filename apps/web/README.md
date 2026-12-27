# web

The Next.js 16 App Router app for the Camic Health monorepo: public pages
(`/`, `/library`), the signed-in app (`/you` is the main chat, plus
`/techniques`, `/sessions/{id}` and `/account`), the admin area, and all API routes (MCP at
`/api/mcp`, Stripe, chat, cron, unsubscribe).

```sh
pnpm --filter web dev   # dev server on port 3030 (override with PORT=…)
```

See `CLAUDE.md` in this directory for commands and conventions, the root
`README.md` for monorepo structure, and the root `FEATURES.md` for what the
app actually does.
