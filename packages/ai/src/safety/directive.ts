import { HOTLINE_TEXT } from "./hotlines";

/**
 * The per-turn system directive the chat route appends to CHAT_SYSTEM_PROMPT
 * for a SINGLE turn when {@link ./crisis-detection.detectCrisisSignal} fires
 * on the user's latest message. It is additive emphasis, not a replacement:
 * the full persona and ground rules still apply — this just makes it
 * impossible for the model to fail to lead with support resources this turn.
 *
 * The model still writes the actual reply. We are not hijacking the response
 * with a canned block; we are drawing the model's attention and giving it the
 * exact, verbatim resource list to open with. Tone stays warm and
 * non-clinical: we surface help, we do not diagnose or assert the user is in
 * crisis. Hotline text is sourced from the same table as everywhere else.
 */
export const CRISIS_SYSTEM_DIRECTIVE = `CRISIS SUPPORT — HIGHEST PRIORITY FOR THIS REPLY:
The user's most recent message contains language that may point to acute distress or thoughts of self-harm. Before anything else in your response, gently and warmly surface these support resources, exactly as written below, and make clear they can reach out any time — someone is there for them:

${HOTLINE_TEXT}

Do not skip these resources, do not bury them beneath other content, and lead with them. Do NOT diagnose, do NOT tell the user they are "in crisis," and do NOT sound clinical or alarmed — you are simply, proactively offering help. After surfacing the resources, continue the conversation with the same warmth and care as always, staying present with what they shared.`;
