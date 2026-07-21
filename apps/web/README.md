# web

The Next.js 16 App Router app for the therapy monorepo: public pages
(`/`, `/pricing`, `/techniques`, `/learn`), the authed dashboard
(`/dashboard`, `/dashboard/{sessions,insights,chat,billing,settings}`),
the admin area, and all API routes (MCP at `/api/mcp`, Stripe, chat, cron,
unsubscribe).

```sh
pnpm --filter web dev   # dev server on port 3000
```

See `CLAUDE.md` in this directory for commands and conventions, the root
`README.md` for monorepo structure, and the root `FEATURES.md` for what the
app actually does.
