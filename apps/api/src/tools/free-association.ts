import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(startingPoint: string): string {
  return `# Free Association Session

## Your Starting Point
> "${startingPoint}"

---

## The Ground Rule

There is only one rule for this session: **say — or write — whatever comes to mind, without editing, censoring, or judging it.**

Not what you *think* you should say. Not what makes sense. Not what sounds intelligent or appropriate. Whatever arrives — images, memories, fragments of sentences, feelings, seemingly random words, bodily sensations, contradictions — all of it belongs here.

The part of you that wants to stay in control, to make things coherent, to protect yourself from certain places — that part will try to intervene. Notice it, and keep going anyway.

---

## Begin

Start with your starting point:

> **"${startingPoint}"**

Now: what comes immediately after? Don't think about it. Don't decide. Just notice what appears — and write it down, or say it aloud.

---

## Continuing the Association

Each time you feel yourself slow down or arrive somewhere uncomfortable, use one of these prompts to push through:

- *What image comes with this?*
- *What does this remind me of?*
- *What is the feeling underneath the thought?*
- *If I were not allowed to stop here, where would I go next?*
- *What am I not saying? Why am I not saying it?*

Keep the stream going. The goal is not to arrive at a conclusion. The goal is movement.

---

## What to Notice

As you associate freely, pay attention to:

**Blockages** — moments where you suddenly go quiet, change subject, or feel a strong urge to stop. These are significant. What is there?

**Repetitions** — the same word, person, feeling, or image that keeps surfacing. Repetition is the unconscious asking for attention.

**Surprises** — things that emerge that you did not expect, did not know you were carrying, or that feel embarrassingly private. These are usually the most important.

**Strong reactions** — sudden laughter, tears, heat, a feeling of *that's nothing* (especially when it clearly is something).

---

## Reflecting on What Emerged

When you feel ready to pause, sit with what came up:

1. **What surprised you most?** What appeared that you weren't expecting?
2. **What did you keep almost-saying but redirect?** What was the edge you kept circling?
3. **What themes kept returning?** A person, a time, a feeling, a situation?
4. **What is the feeling you're left with now — in your body?**

There is no right answer. The material belongs to you. This session does not interpret it for you — interpretation is your work, often over time.

---

## A Closing Thought

Free association is not about solving anything in a single session. It is about creating a space where the parts of your inner life that normally stay out of view are allowed, briefly, to move. What you have surfaced may become clearer over days and weeks — in dreams, in conversations, in moments of stillness.

If significant material has emerged that feels too large to hold alone, this is a good sign that working with a trained psychodynamic or psychoanalytic therapist would be valuable.

---

*This session is based on the technique of free association introduced by Sigmund Freud as the foundational method of psychoanalysis. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "free-association",
    name: "Free Association",
    description:
      "Guides the user through a psychodynamic free association session — uncensored verbal or written stream of consciousness to surface unconscious material. Use when a user wants to explore what lies beneath a recurring feeling, relationship pattern, or sense of being stuck without knowing why. Requires a starting word, image, feeling, or dream fragment.",
    parameters: [
      {
        name: "startingPoint",
        type: "string",
        description:
          "A word, image, feeling, memory, or dream fragment to begin associating from — e.g. 'my mother', 'falling', 'not enough', a recent dream image",
        required: true,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Psychodynamic",
    intensity: "high",
    sessionPhase: "exploration",
  },
  async (request) => {
    const startingPoint = (request.args["startingPoint"] as string | undefined) ?? "";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!startingPoint.trim()) {
      return {
        toolId: "free-association",
        success: false,
        data: null,
        error: "'startingPoint' is required — a word, image, or feeling to begin associating from.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "free-association", "Psychodynamic");
    }

    return {
      toolId: "free-association",
      success: true,
      data: { guide: buildGuide(startingPoint) },
    };
  }
);
