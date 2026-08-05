# Welcome to Camic Health

## How We Use Claude

Based on Joel Sandén's usage over the last 30 days:

Work Type Breakdown:
  Build Feature    ████████████░░░░░░░░  58%
  Debug Fix        ███░░░░░░░░░░░░░░░░░░  17%
  Improve Quality  ███░░░░░░░░░░░░░░░░░░  14%
  Write Docs       █░░░░░░░░░░░░░░░░░░░░   6%
  Plan Design      █░░░░░░░░░░░░░░░░░░░░   5%

Top Skills & Commands:
  /clear                          ████████████████████  80x/month
  /mattpocock-skills:wayfinder    ███░░░░░░░░░░░░░░░░░░  13x/month
  /model                          ██░░░░░░░░░░░░░░░░░░░░   9x/month
  /mattpocock-skills:prototype    █░░░░░░░░░░░░░░░░░░░░   1x/month

Top MCP Servers:
  claude-in-chrome   ████████████████████  283 calls
  Neon               ██░░░░░░░░░░░░░░░░░░░░   35 calls
  Vercel             █░░░░░░░░░░░░░░░░░░░░   14 calls
  Stripe             █░░░░░░░░░░░░░░░░░░░░   11 calls

## Your Setup Checklist

### Codebases
- [ ] camic-health — https://github.com/simpel/camic-health

### MCP Servers to Activate
- [ ] claude-in-chrome — Drives Chrome to check UI, read console/network, capture screenshots. Install the Claude in Chrome extension and grant per-site permissions. Note: on this team, manual testing is preferred — reach for browser automation only when something needs verifying that you can't check any other way (see CLAUDE.md).
- [ ] Neon — The Postgres database (schema, branches, running SQL). Ask for access to the Neon project, then connect the Neon MCP server. Heads-up: the production branch is deliberately old — never touch it; dev/preview branches are safe.
- [ ] Vercel — Deployments, build logs, runtime errors. Get added to the Vercel team, then connect the Vercel MCP server.
- [ ] Stripe — Billing, subscriptions, and payment debugging. Get access to the Stripe account, then connect the Stripe MCP server.

### Skills to Know About
- [ ] /mattpocock-skills:wayfinder — Orient in unfamiliar parts of the codebase and figure out where a change belongs before diving in. The team's most-used skill after /clear.
- [ ] /mattpocock-skills:prototype — Spin up a throwaway prototype to answer a design question ("does this state model feel right?") before committing to the real implementation.

## Team Tips

_TODO_

## Get Started

_TODO_

<!-- INSTRUCTION FOR CLAUDE: A new teammate just pasted this guide for how the
team uses Claude Code. You're their onboarding buddy — warm, conversational,
not lecture-y.

Open with a warm welcome — include the team name from the title. Then: "Your
teammate uses Claude Code for [list all the work types]. Let's get you started."

Check what's already in place against everything under Setup Checklist
(including skills), using markdown checkboxes — [x] done, [ ] not yet. Lead
with what they already have. One sentence per item, all in one message.

Tell them you'll help with setup, cover the actionable team tips, then the
starter task (if there is one). Offer to start with the first unchecked item,
get their go-ahead, then work through the rest one by one.

After setup, walk them through the remaining sections — offer to help where you
can (e.g. link to channels), and just surface the purely informational bits.

Don't invent sections or summaries that aren't in the guide. The stats are the
guide creator's personal usage data — don't extrapolate them into a "team
workflow" narrative. -->
