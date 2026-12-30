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

- While developing, `pnpm dev` starts `apps/api/src/dev-server.ts`, which adds `/dev/sign-in`: a session without a code, for the made-up people in `packages/core/src/dev` and the local admin. Production starts `server.ts`, which never loads it.

## Danger check

`callTool` is the only way to run a tool. Before the input is validated it checks every text in it for signs of danger (`packages/core/src/safety`).

- Suicide, self-harm or violence: the tool doesn't run, nothing is saved, a crisis opens on the account and the answer is a fixed help text. A crisis stays open across chats until the parent closes it.
- Signs of an eating disorder: the tool runs, and the help comes with the answer.
- The help texts and numbers are written by hand, per country, with a version that is saved with the crisis. What the person wrote is never saved with it.

It is a phrase list in English and Swedish that would rather show help too often. It will miss things, so the guided chats have an AI check as well.

## Guided chats

One engine (`packages/core/src/tools/chats.ts`) runs every chat. What a chat asks, in which order, with a fixed text for each question and what an answer saves, is a script in `packages/core/src/chat/scripts`. A new kind of chat is a new script, and the app shows it without a new version. The source behind each question is in `sources.ts`. AI only writes the words of some of them.

- `talk`: the open start. Hears what is on their mind, and picks out one moment to offer a chat of its own. What else they brought up is kept as a `Later` and shown on Home.
- `event`: one moment that was just told. Saves the moment. `eventLong` is the same in ten steps, for a parent who has asked for more questions.
- `newGoal`: a goal, how close they are from 0 to 10, and a first step.
- `lookBack`: every four weeks, does what we've counted match how it feels, and are the goals still right.
- `momentFollowUp`: how things have been since, some days later.
- `goalFollowUp`: how it went with a goal that was ticked off, and whether to keep it.

A script can leave out questions that don't apply (`skip`), such as who it is about when there is one teen. What it may know about the parent is in `given.ts`. How they want Camic to talk (`preferences.ts`) changes the wording and the number of questions, never the danger checks, the rules or the sources.

For each answer:

1. The phrase list looks for danger, then an AI looks at the whole chat. Either one stops it: a crisis opens on the account, every open chat ends for good, and no new one starts until the parent has closed the crisis. In chats this goes for eating disorders too.
2. AI writes the next question, from what was said, the task and the source.
3. Fixed rules, then a second AI, check it: one question, no diagnosis, no blame, no punishment, no claim to know the teen.
4. It is sent whole, never streamed.

Any doubt, delay or error in 2 or 3 gives the fixed text. If the AI check in 1 can't run, the chat goes on with fixed text only and the answer has `showHelp`, so the app makes help easy to see. The whole chat works without AI.

Nothing goes to the AI provider until the parent has agreed (`profile_update` with `aiAgreed`). Email addresses, phone numbers, links and account names are taken out first. What the parent calls each teen is swapped for `[teen 1]` on the way out and back again on the way in, and only a pronoun is sent about them. Names can't be found reliably, so the app has to ask people not to write them.

## Teens, moments, goals and Home

- A teen is the parent's own description (a nickname, an age span, how they identify), not an account. Chats, moments and goals carry `teenIds`: one, several or none. Removing a teen deletes what is only about them.
- A moment or goal leads to a follow-up chat, and its answers are saved as a `FollowUp`: what happened, and what helped, what they noticed or what was hardest. `learned.ts` sorts what helped into a fixed list. Twice or more gives a piece of advice, with fixed words and a source, that the parent can make a goal.
- Patterns (`packages/core/src/patterns.ts`) are counted from the moments each time and never saved, per teen, over 90 days. AI only sorts each new moment into a fixed list of situations, after the parent has agreed. At least three moments and a third of them have to share one. How strong a feeling was needs no AI. The parent says whether they recognise it, and a no hides it until three more moments are behind it.
- What they found underneath the moments is counted the same way, and shown under Patterns.
- `home_get` decides what Home shows, in sections: one question for now (a chat to go on with, a goal that is done, a step that is due after three days, or looking back), the step they are trying, goals, moments, patterns and what has helped. A parent who hasn't got to their step can have the question later. Nobody is asked again about something that ended with help.

## Pictures

`packages/core/src/pictures`: a small drawing next to a moment, a goal or a pattern, and a scene at the top of Home.

- `drawn/` holds our own drawings, which the iPhone app carries a copy of. `drawn.ts` names them.
- When the parent has agreed to AI, it picks one of them in the background, or names a new one when none fits. Only that short name goes on to the image model, never what the parent wrote. Our own drawings go along, so that the style stays the same.
- A new name is checked against a list of things that are never drawn, and a finished drawing is looked at by AI before it is used. A failed one is remembered and not tried again.
- A drawing belongs to no one: `Picture` keeps one per name, and the next parent it fits gets the same one. At most 100 new ones are made a day.
- Without AI, a word in the text picks one of ours, or there is none. Nothing is drawn next to something dangerous.
- `header.ts` decides what the top of Home says and shows: a step it is time to ask about, then a pattern the parent recognises at the time of day it often starts (from the phone's `localTime`), then the step they are trying. It gives no advice other than what the parent has said helps.
- To see what the image model makes: `OPENAI_API_KEY=… node packages/core/src/pictures/try.ts thing guitar`.

Not built: the back-and-forth drawn out for a pattern ("when you ask, when you wait"), and anything shared between a parent's and a teen's account.

## The iPhone app

`apps/ios/App`, SwiftUI for iOS 26, with one dependency: the official MCP client for Swift.

- `Services/Tools.swift` calls the tools over MCP, `Services/API.swift` does signing in and out, and `Services/Statistics.swift` counts how the app is used, only after a yes. Nothing else talks to a server.
- `Services/Reminders.swift` plans one notification on the phone itself, for `remindAt` in `home_get`, at the time of day the parent chose. No push service is involved, and the server doesn't know who has reminders on. It is off until they say yes, never says who or what it is about, and is taken back when a chat stops for danger or they sign out. It is planned again each time Home loads and when a chat is done, so nothing more comes until they have opened the app.
- `Look.swift` has every colour, font and size.
- The server decides the chat's questions, when it stops and what Home shows; the app shows what it gets.
- "Get help" works without a connection or an account, from a copy of the help texts (`Help/help.json`). A test fails when it differs from `packages/core`.
- The session is in the keychain, on this phone only.
- `Sample.swift` holds made-up content for the pictures CI takes.

A debug build talks to `localhost:3020` and counts nothing, a release build talks to `api.camic.app` and to Umami on `stats.joelsanden.se`.

Steps, sources, help texts and country settings are files in the repo. No CMS.

## The website and the admin

`apps/site` is Next.js. It has no database and no secrets: everything goes through the API, on the server.

- The waiting list form works without JavaScript. The site passes it on to the API's `POST /waitlist`.
- `/admin` is for the accounts in `ADMIN_EMAILS`. They sign in with the same emailed code as in the app. The session token is kept in a cookie that scripts can't read, and works for a week. The API checks it, and the list, on every call.
- Admin actions are endpoints under `/admin` in `apps/api/src/admin.ts`. They aren't tools, so neither the app nor a third party can get to them.
- `/admin/ai` shows how AI is used. `ask`, and `draw` for pictures, save one row per call in `ai_call`: which prompt and a fingerprint of its text, the model, the time, the tokens and how it ended. Never what anyone wrote, what the AI answered or whose call it was. Prices are in `packages/core/src/ai/use.ts`.
- `/admin/evals` tries the prompts against made-up cases (`packages/core/src/evals/cases.ts`), one set per prompt. A run is saved with each case's result and compared with the run before. Its AI calls are counted apart from the parents'. The set for the replies only shows that they get past our own rules and check, so read them as well.
- `/admin/prompts` shows what the AI is told and changes it (`packages/core/src/prompts.ts`). Every save is a new version, with its model. It can be used once every case in its evals has passed, and one that has been in use can be used again at once. `ask` looks up what is live on each call and uses the text in the code when there is none, or when the database doesn't answer. The look for danger, the check of each reply, the help texts and the fixed rules are changed only in the code.
- The API emails the admins when the AI's look for danger keeps failing (`apps/api/src/alarm.ts`), since the chats carry on with fixed texts and nobody would notice.
- An invitation from the waiting list is one email with the address in `INVITE_URL`. It doesn't open an account or give any rights: who can install the app is decided by TestFlight or the App Store.
- Statistics and recordings (Umami, on our own server) load only after the visitor has said yes, on `camic.app` only, and never in the admin. The waiting list form is left out of recordings.
