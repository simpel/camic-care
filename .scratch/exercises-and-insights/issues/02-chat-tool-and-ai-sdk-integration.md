# Ticket 02: Chat Tool & Vercel AI SDK Integration

Type: task
Status: open
Blocked by: 01

## Question

How should Vercel AI SDK chat tools in `@repo/ai` (`exercises_list`, `exercise_present`, `exercise_save`) pass rich dynamic props to client components in `@repo/ui` and stream completed exercise data back to the LLM context seamlessly during active treatment sessions?

## Details

- **Owner**: AI & Chat Layer (`packages/ai`, `apps/web/src/features/chat`)
- **Key Requirements**:
  1. Define `exercise_present` tool in `packages/ai/src/chat/tools.ts`:
     - Arguments: `exerciseSlug`, `initialData` (optional prepopulated state, e.g. prompt or thought text), `instructions`.
  2. Implement client response card in `apps/web/src/features/chat/message-row.tsx`:
     - Map `tool-exercise_present` to the corresponding interactive React component.
  3. Seamless client-to-AI feedback loop:
     - On user submission inside the card, call `exercise_save` tool or server action to save submission and append a system message summarizing the client's results back to the LLM.
