# How it fits together

Agreed on 29 December 2026.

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

It is a phrase list in English and Swedish that would rather show help too often. It will miss things, so the guided chats have an AI check as well.

## Guided chats

One engine (`packages/core/src/tools/chats.ts`) runs every chat. What a chat asks, in which order, with a fixed text for each question and what an answer saves, is a script in `packages/core/src/chat/scripts`. A new kind of chat is a new script, and the app shows it without a new version. The source behind each question is in `sources.ts`. AI only writes the words of some of them.

- `event`: one moment that was just told. Saves the moment.
- `momentFollowUp`: how things have been since, some days later.
- `goalFollowUp`: how it went with a goal that was ticked off, and whether to keep it.

For each answer:

1. The phrase list looks for danger, then an AI looks at the whole chat. Either one stops it: a crisis opens on the account, every open chat ends for good, and no new one starts until the parent has closed the crisis. In chats this goes for eating disorders too.
2. AI writes the next question, from what was said, the task and the source.
3. Fixed rules, then a second AI, check it: one question, no diagnosis, no blame, no punishment, no claim to know the teen.
4. It is sent whole, never streamed.

Any doubt, delay or error in 2 or 3 gives the fixed text. If the AI check in 1 can't run, the chat goes on with fixed text only and the answer has `showHelp`, so the app makes help easy to see. The whole chat works without AI.

Nothing goes to the AI provider until the parent has agreed (`profile_update` with `aiAgreed`). Email addresses, phone numbers, links and account names are taken out first. What the parent calls each teen is swapped for `[teen 1]` on the way out and back again on the way in, and only a pronoun is sent about them. Names can't be found reliably, so the app has to ask people not to write them.

## Teens, moments, goals and Home

- A teen is the parent's own description (a nickname, an age span, how they identify), not an account. Chats, moments and goals carry `teenIds`: one, several or none. Removing a teen deletes what is only about them.
- A moment or goal leads to a follow-up chat, and its answers are saved as a `FollowUp`: what happened, and what helped, what they noticed or what was hardest. Advice is to be built on these.
- Patterns (`packages/core/src/patterns.ts`) are counted from the moments each time and never saved, per teen, over 90 days. AI only sorts each new moment into a fixed list of situations, after the parent has agreed. At least three moments and a third of them have to share one. How strong a feeling was needs no AI. The parent says whether they recognise it, and a no hides it until three more moments are behind it.
- `home_get` decides what Home shows and in which order: chats to go on with, at most two follow-ups that are due (a moment is due after three days, for a month), then the step they are trying and a pattern they haven't answered. It writes every word, so changing it needs no new version of the app. Nobody is asked again about something that ended with help.

## Pictures

`packages/core/src/pictures`: a small drawing next to a moment, a goal or a pattern, and a scene at the top of Home.

- `drawn/` holds our own drawings, which the iPhone app carries a copy of. `drawn.ts` names them.
- When the parent has agreed to AI, it picks one of them in the background, or names a new one when none fits. Only that short name goes on to the image model, never what the parent wrote. Our own drawings go along, so that the style stays the same.
- A new name is checked against a list of things that are never drawn, and a finished drawing is looked at by AI before it is used. A failed one is remembered and not tried again.
- A drawing belongs to no one: `Picture` keeps one per name, and the next parent it fits gets the same one. At most 100 new ones are made a day.
- Without AI, a word in the text picks one of ours, or there is none. Nothing is drawn next to something dangerous.
- `header.ts` decides what the top of Home says and shows: a step it is time to ask about, then a pattern the parent recognises at the time of day it often starts (from the phone's `localTime`), then the step they are trying. It gives no advice other than what the parent has said helps.
- To see what the image model makes: `OPENAI_API_KEY=… node packages/core/src/pictures/try.ts thing guitar`.

Not built: the open first chat, advice from patterns (each piece needs a source first), reminders, how the parent wants Camic to talk, and anything shared between a parent's and a teen's account.

## The iPhone app

`apps/ios/App`, SwiftUI for iOS 26, with one dependency: the official MCP client for Swift.

- `Services/Tools.swift` calls the tools over MCP, `Services/API.swift` does signing in and out, and nothing else talks to a server.
- `Look.swift` has every colour, font and size.
- The server decides the chat's questions, when it stops and what Home shows; the app shows what it gets.
- "Get help" works without a connection or an account, from a copy of the help texts (`Help/help.json`). A test fails when it differs from `packages/core`.
- The session is in the keychain, on this phone only.
- `Sample.swift` holds made-up content for the pictures CI takes.

A debug build talks to `localhost:3000`, a release build to `api.camic.app`.

Steps, sources, help texts and country settings are files in the repo. No CMS and no admin.
