# How it fits together

Agreed with Joel on 29 December 2026.

## Tools

Everything a person can do in the app, except signing in, paying and deleting the account, is a tool in `packages/core/src/tools`. The API and the MCP service are both built from that one list, and a test compares them.

Each tool says who may use it. All three have to be filled in, so a tool can't be opened by forgetting something:

| Rule | Values | Comes from |
| --- | --- | --- |
| `channels` | `app`, `third_party` | The signed token |
| `roles` | `parent`, `teen` | The account |
| `markets` | country codes, or `"all"` | The account |

A caller who may not use a tool can't see it either, and calling it answers as if it didn't exist.

Third parties can list and add moments, and list and rate goals. They can't use guided sessions, Camic's AI chat, settings or crisis status, and nothing of a teen's.

## Sign-in

- The app signs in with an emailed code and gets a session token. `POST /v1/mcp-token` swaps it for a 15-minute token for the MCP service, with the claim `channel: "app"` that only our API can sign.
- A third-party client goes through OAuth on the API (`/sign-in`, `/consent`). Its token lacks the claim, so it is a third party. Only accounts in `THIRD_PARTY_EMAILS` may do this; when that is empty, clients can't even register.
- The account is looked up on every call, so deleting it, or taking it off the list, works at once.

## Danger check

`callTool` is the only way to run a tool. Before the input is validated it checks every text in it for signs of danger (`packages/core/src/safety`).

- Suicide, self-harm or violence: the tool doesn't run, nothing is saved, a crisis opens on the account and the answer is a fixed help text. A crisis stays open across chats until the parent closes it.
- Signs of an eating disorder: the tool runs, and the help comes with the answer.
- The help texts and numbers are written by hand, per country, with a version that is saved with the crisis. What the person wrote is never saved with it.

It is a phrase list in English and Swedish that would rather show help too often. It will miss things. Before any AI chat opens, an AI check has to run beside it.

## AI conversations (not built yet)

- The steps of a session are fixed in code. The server decides which comes next and the AI writes the words.
- A reply is checked, then sent whole. Never streamed.
- Steps, source cards, help texts and country settings are files in the repo. No CMS and no admin.
