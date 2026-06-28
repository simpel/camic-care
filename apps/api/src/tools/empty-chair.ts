import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(personOrPart: string, situation: string): string {
  return `# Empty Chair Session

## The Setup

**In the empty chair:** ${personOrPart}
**What remains unfinished:** ${situation}

---

## Before You Begin

The Empty Chair is a Gestalt technique for working with *unfinished business* — things left unsaid, unresolved, or unintegrated. It creates a container in which you can have the conversation that was never fully had, with a person, a past version of yourself, or a part of yourself.

This is not about arriving at a resolution or a tidy ending. It is about allowing the feelings that have been waiting to be expressed, witnessed, and heard — by you.

Find a quiet space. If possible, place an actual empty chair across from where you are sitting. If not, hold the image clearly in your mind.

Take three slow breaths.

---

## Part 1 — Speaking to ${personOrPart}

Imagine **${personOrPart}** is sitting in the chair across from you right now.

Look at them. Notice what arises in your body before you even speak.

Now, begin to speak to them directly — not about them, *to* them. Use "you." Say what has never been said, or what has never been said fully.

Some prompts to help you begin:

- *"What I've never told you is…"*
- *"What I needed from you that I didn't get was…"*
- *"I've been carrying _____ because of what happened between us."*
- *"I'm angry / hurt / afraid / sad because…"*
- *"What I want you to know is…"*

Take your time. Let pauses be part of it.

---

## Part 2 — Switching Chairs

Now physically move to the other chair — or shift your position and imagine yourself as **${personOrPart}**.

Sit with this for a moment. You are not playing them perfectly; you are reaching for whatever understanding you can access from inside yourself.

From their position, respond to what you just said. Let whatever comes emerge — it may surprise you.

- *What do they feel, hearing you?*
- *What would they want to say back?*
- *What do they carry that you may not have seen?*

---

## Part 3 — Returning to Yourself

Move back to your original chair.

You are yourself again. You have heard what **${personOrPart}** might say.

Respond from your own place:

- *"Hearing that, I feel…"*
- *"What I want to hold onto from this is…"*
- *"What I want to let go of is…"*
- *"What I still need to say — and mean — is…"*

---

## Part 4 — Closing the Dialogue

When you feel ready to close:

1. **What shifted?** What feels different in your body, even slightly, from when you began?
2. **What are you taking with you?** A word, a feeling, an image.
3. **What are you leaving behind?** Even partially, even for now.
4. **Is there anything you want to say — a final sentence — to ${personOrPart} before closing?**

---

## After the Session

Gestalt work can be deceptively powerful. Material that surfaces in an empty chair session may continue to settle and clarify for hours or days. Give yourself time to integrate.

If this has opened something very large — grief, rage, or a memory you weren't expecting — it may be worth exploring this with a trained Gestalt or humanistic therapist.

---

*This session is based on the Empty Chair technique developed by Fritz Perls within Gestalt therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "empty-chair",
    name: "Empty Chair",
    description:
      "Guides the user through a Gestalt empty chair dialogue session. Use when a user has unresolved feelings toward another person, a past version of themselves, or an internal part (e.g. an inner critic). Helps surface unexpressed emotions and work through unfinished interpersonal or intrapersonal business.",
    parameters: [
      {
        name: "personOrPart",
        type: "string",
        description:
          "Who or what sits in the empty chair — e.g. 'my father', 'my inner critic', 'my younger self', 'the part of me that is afraid'",
        required: true,
      },
      {
        name: "situation",
        type: "string",
        description:
          "What remains unfinished or unresolved — e.g. 'I never told him I was angry about how he left', 'I keep judging myself for every mistake'",
        required: true,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Humanistic",
    intensity: "high",
    sessionPhase: "intervention",
  },
  async (request) => {
    const personOrPart = (request.args["personOrPart"] as string | undefined) ?? "";
    const situation = (request.args["situation"] as string | undefined) ?? "";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!personOrPart.trim() || !situation.trim()) {
      return {
        toolId: "empty-chair",
        success: false,
        data: null,
        error: "Both 'personOrPart' and 'situation' are required to begin an Empty Chair session.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "empty-chair", "Humanistic");
    }

    return {
      toolId: "empty-chair",
      success: true,
      data: { guide: buildGuide(personOrPart, situation) },
    };
  }
);
