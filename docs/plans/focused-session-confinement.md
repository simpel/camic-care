# Wayfinder Map: Focused Technique Session Confinement

## Destination

Strictly confined, single-focus practice sessions with in-chat context & variable initialization, complete tool isolation (stripping check-ins, goals, insights, and historical tools from session threads), active off-topic redirection & abandonment detection, and post-session main-thread check-in handoffs.

## Notes

- **Primary Source Files**:
  - `packages/ai/src/chat/tools.ts` — `buildChatTools` tool set scoping
  - `packages/ai/src/chat/system-prompt.ts` — `buildSessionSystemPrompt` & `buildGenericSessionSystemPrompt`
  - `packages/ai/src/chat/execute.ts` — Technique query & system prompt injection
  - `packages/db/src/queries/sessions.ts` — `completeSessionThread`, `createSessionThread`, thread statuses
  - `apps/web/src/features/chat/session-sheet.tsx` — UI container for session thread
  - `apps/web/src/features/chat/chat-client.tsx` — Main chat client rendering & handoff
- **Key Architectural Rules**:
  - A check-in must never occur inside a session thread; check-ins belong in the main thread (see `docs/decisions/checkin-vs-session.md`).
  - Sessions must only have access to session-execution tools (`session_complete`, `present_choices`, `billing_status`).
  - Distractions/off-topic user inputs during a session trigger active prompts asking if the user wants to leave/discard the session.

## Decisions so far

- [Ticket 1: Tool Isolation Gating](file:///Users/joel.sanden/Code/privat/camic-health/packages/ai/src/chat/tools.ts#L823) — `buildChatTools` when `threadKind === "session"` returns strictly `session_complete` and `present_choices`. All check-ins, goals, insights, billing, historical browsing, and technique searching tools are stripped.
- [Ticket 2: In-Chat Context & Variable Gathering in System Prompt](file:///Users/joel.sanden/Code/privat/camic-health/packages/ai/src/chat/system-prompt.ts#L160) — Updated `buildSessionSystemPrompt` & `buildGenericSessionSystemPrompt` to instruct the model to collect missing technique variables/context on Turn 1 before starting step 1, and to enforce active off-topic redirection via `present_choices` exit buttons ("End session & return to main thread" vs "Continue exercise"). Also updated [execute.ts](file:///Users/joel.sanden/Code/privat/camic-health/packages/ai/src/chat/execute.ts) to select technique `variables`.
- [Ticket 3: Session Abandonment & Discard Handling](file:///Users/joel.sanden/Code/privat/camic-health/packages/db/src/queries/sessions.ts#L666) — Handled early exits in `completeSessionThread` (recording early stop without generating false wrap-ups) and updated `SessionSheet` to pass `completed` state back on dismissal.
- [Ticket 4: Post-Session Main Thread Check-In Nudge](file:///Users/joel.sanden/Code/privat/camic-health/apps/web/src/features/chat/chat-client.tsx#L464) — Updated `dismissSessionSheet` in `chat-client.tsx` to automatically trigger a main-thread post-session check-in turn when returning from a completed session.

## Frontier Tickets

*(All tickets on the frontier have been resolved!)*

## Not yet specified

- Technique variable validation & UI pre-fill if starting from a specific technique detail page CTA.

## Out of scope

- Multi-technique nested sessions (sessions nested inside another session).
- Conducting step-by-step exercises in the main thread.
