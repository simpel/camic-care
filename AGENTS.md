# Camic Care: instructions for agents

An iPhone app for parents of teenagers, and the services behind it. [`README.md`](README.md) lists the parts, [`docs/architecture.md`](docs/architecture.md) says how they fit together. Read the second before you touch tools, sign-in or safety.

## Commands

```sh
pnpm install
pnpm db:up         # local Postgres, which the tests need too
pnpm check         # lint + types + tests, the same as CI
pnpm vitest run packages/core/src/safety   # one part
pnpm db:migrate --name <what-changed>      # after editing packages/db/prisma/schema
pnpm dev
```

## Boundaries

- **Run tools through `callTool` only.** It holds the access rules and the danger check. Never call `tool.run` or query a person's data from a service directly.
- **A new action is a tool in `packages/core`**, never an endpoint in just one service. Keep `access` as narrow as it can be, and leave `third_party` out unless the owner has said otherwise.
- **The admin is never a tool.** What the owner does there are endpoints in `apps/api/src/admin.ts`, behind `ADMIN_EMAILS`, and they show nothing people wrote in the app. `apps/site` has no database access.
- **Nothing is loaded from the statistics server before a yes** (`apps/site/components/consent.tsx`), and never in the admin. Change the privacy page with it.
- **Help texts and help lines are never written or changed by AI at runtime.** Check a number on the organisation's own site before changing it, and bump `HELP_VERSION`. The iPhone app has a copy, which `help.test.ts -u` rewrites.
- **Never save, log or report what someone wrote** outside the table it belongs in. Not in errors, Sentry or crises.
- **Every call to an AI model goes through `ask`** (`packages/core/src/ai/ask.ts`), with a name from `PROMPTS`, only after the person has agreed, and never with a name, nickname, email or id we know (`chat/teens.ts` hides nicknames).
- **Read [`DESIGN.md`](DESIGN.md) before you change how anything looks**, and remove something before you add something. Colours, fonts and sizes come from `apps/ios/App/Look.swift` and `:root` in `apps/site/app/style.css` only. `design.test.ts` checks it: fix the screen, never the test.
- **Try a changed prompt against its evals** in the admin before it is merged. A text put live in the admin wins over the one in the code. The look for danger and the check of each reply can never be changed there (`EDITABLE` in `packages/core/src/ai/live.ts`). Cases are made up by hand, in `packages/core/src/evals/cases.ts`, and never taken from a real person.
- **No question without a source** in `packages/core/src/chat/sources.ts`, and no AI text without a fixed one to fall back on. A chat is a script in `packages/core/src/chat/scripts`: bump its `version` when you change it.
- **Never call the app therapy**, and never claim that it treats, diagnoses or is clinically approved.
- **What a person saves belongs to `Profile`** and is deleted with it. `User` is only the sign-in.
- **Never edit a migration that is on `main`.** Write a new one.
- **Never run this branch's migrations on Camic Health's database**, and never wipe the waiting list (`waitlist_entry`).
- **Never push to `main` or `old_site`**, or edit files on them.

## Code

- Node runs the TypeScript as it is: import with the `.ts` ending, and use nothing that needs compiling (no enums, no parameter properties).
- No `any`, no lint warnings. A disable comment says why after `--`.
- A bug fix comes with a test that fails without it. Don't write tests for coverage.
- Keep the diff to the task, and delete what you replace.
- Look for an existing helper first. Add a dependency only when the alternative is worse.
- The owner tests features personally; don't automate the whole flow in a browser.

## Git

- `main` is Camic Care. `old_site` is Camic Health's last version, which is what runs live until the switch.
- Branch from `main` as `claude/<feature>` or `<tool>/<feature>`, and open pull requests against `main`. Check for an existing one first ([`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)).
- Pull request titles are Conventional Commits (`feat: …`, `fix: …`, `chore: …`; `!` for a breaking change). They are squash-merged and become the changelog, so never edit the version or `CHANGELOG.md`.
- Don't merge until CI is green. Merging to `main` deploys nothing. Merging the release PR does, once the new server is in place ([`docs/deployment.md`](docs/deployment.md)).
