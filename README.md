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
pnpm db:seed  # made-up parents to look around as
pnpm dev      # api :3020, mcp :3021, site :3022
pnpm check    # lint, types and tests, the same as CI
```

The iPhone app needs Xcode 27 installed, but not open. Start a simulator (**iOS Simulator** in the Claude app, or Device Hub), and with `pnpm dev` running, run `pnpm ios` in another terminal. It builds the app onto the simulator that is open, and again each time a Swift file is saved. You stay signed in, but start from Home. No Mac at hand: every pull request that touches the app has pictures of its screens, under Actions → iPhone app → *screens*.

`local.env` has settings that work as they are. Your own keys go in `.env`. The admin is at http://localhost:3022/admin, for `admin@example.com`. Without a Resend key, emails and sign-in codes are printed in the terminal.

`pnpm db:seed` makes five made-up parents, from just signed up to three months in, and puts them back as they were when it is run again. **Switch person (debug)** on the first screen and under You signs in as them, in debug builds only. The admin has a button of its own for `admin@example.com`.

- [How it fits together](docs/architecture.md)
- [Deploying, and moving over from Camic Health](docs/deployment.md)
- [Sending the iPhone app to TestFlight](docs/testflight.md)
