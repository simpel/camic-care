# Camic Care

An iPhone app for parents of teenagers: a guided AI chat that starts from something that happened, plus moments, patterns and goals over time. This branch replaces Camic Health, whose last version is commit `bf38da9`.

| Part | Address | What it does |
| --- | --- | --- |
| `apps/ios` | | The iPhone app, in SwiftUI |
| `apps/site` | camic.app | The website, in Next.js: front page with the waiting list, privacy, terms, support, and the admin at `/admin` |
| `apps/api` | api.camic.app | Sign-in, account deletion, and every tool over HTTP |
| `apps/mcp` | mcp.camic.app/mcp | The same tools over MCP. The iPhone app and third-party clients use this one |
| `packages/core` | | The tools with their access rules, the guided chat, the danger check and the help texts |
| `packages/db` | | Prisma schema, migrations and client |
| `packages/server` | | What the API and the MCP service share: errors, limits, Sentry |

## Run it

Needs Node 24, pnpm and Docker.

```sh
pnpm install
pnpm db:up && pnpm db:deploy
pnpm dev      # api :3000, mcp :3001, site :3002
pnpm check    # lint, types and tests, the same as CI
```

The iPhone app needs Xcode 27: open `apps/ios/CamicCare.xcodeproj` and run it in the simulator, with `pnpm dev` running. No Mac at hand: every pull request that touches the app has pictures of its screens, under Actions → iPhone app → *screens*.

`local.env` has settings that work as they are. Your own keys go in `.env`. The admin is at http://localhost:3002/admin, for `admin@example.com`. Without a Resend key, emails and sign-in codes are printed in the terminal.

- [How it fits together](docs/architecture.md)
- [Deploying, and moving over from Camic Health](docs/deployment.md)
- [Sending the iPhone app to TestFlight](docs/testflight.md)
