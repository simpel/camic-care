# web

The Next.js 16 App Router app for the Camic Health monorepo: public pages
(`/`, `/pricing`, `/techniques`, `/learn`), the authed chat-first home
(`/` doubles as the signed-in main thread, plus `/sessions/{slug}` and
`/profile/{settings,billing}`), the admin area, and all API routes (MCP at
`/api/mcp`, Stripe, chat, cron, unsubscribe).

```sh
pnpm --filter web dev   # dev server on port 3000
```

See `CLAUDE.md` in this directory for commands and conventions, the root
`README.md` for monorepo structure, and the root `FEATURES.md` for what the
app actually does.
