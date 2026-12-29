---
trigger: glob
glob: apps/web/app/**
paths:
  - "apps/web/app/**"
  - "apps/web/src/features/chat/**"
description: "apps/web home, technique and session routes, how the chat and sessions share their UI, emails and /library/articles."
---

# apps/web — main thread & content

  - `emails/` — React Email templates (inline styles only; every report email carries the non-clinical disclaimer and a `List-Unsubscribe` header).
  - `/library/articles` — MDX articles via `@next/mdx` (`page.mdx` per slug); article metadata lives in `lib/articles.ts` (`ARTICLE_SLUGS`, `articleUrl`, `ARTICLE_CATEGORY_VALUES`; article content itself is DB-backed via `@repo/db/queries`) and is shared by the articles index, homepage cards, insights UI, and report emails.
  - **`/you` is home, and the main chat.** A signed-in visitor to `/` is sent there, with whatever they typed on the front page. It shows the visit still going on (`src/features/chat/visit.ts`: no pause over 30 minutes), or the day's opening (`getOpening`, `@repo/ai/chat`) when there isn't one. Older messages load above, paged on message **id** (`GET /api/chat/history`).
  - **Everything about someone's data is drawn in the chat**, by the reply's own components (`src/features/chat/reply-library.tsx`), which load their values from `GET /api/chat/blocks`. There is no dashboard and no `/history` or `/sessions` index.
  - **`/techniques` and `/techniques/{slug}`** are the signed-in technique pages: start or continue, past sessions, before and after. `/library/techniques/{slug}` is the public one, for search engines; its start button leads a signed-in visitor to the other.
  - **`/sessions/{id}`** is one practice session, live or finished. An old `/sessions/{slug}` link redirects, or shows a conversation saved from Claude read-only.
  - A check-in email's score button lands on `/you`. A session invite lands on the technique's page with its reason shown (`/techniques/{slug}?invite=…`), and the person taps to start.
  - `/account/settings` and `/account/billing` hold email cadence, the MCP connector and the subscription.

## Chat and sessions share their plumbing

- `useConversation` owns sending, errors and retry for both; `ConversationShell` owns the layout and scrolling. `MainMessage` and `SessionMessage` draw the messages, and are the only parts that differ.
- `SessionClient` is the same component on the page and in `SessionPanel` over the main chat. Don't fork it.
- **Only a tap starts a session**: `useStartSession` is the one caller of `POST /api/sessions`. No link, effect or page load may call it.
- "Try again" sends `retry`, so the server answers the message it already stored. A plain resend of the same id is a duplicate and gets a 409.
- Cards from tools that no longer exist are still in old threads. They are drawn as a line or skipped, never as a broken card.
