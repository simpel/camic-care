import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(currentChallenge: string): string {
  return `# Miracle Question Session

## What You're Currently Dealing With
${currentChallenge}

---

## The Miracle Question

I'm going to ask you a question that may seem unusual. Take your time with it — don't rush toward an answer. Let yourself really imagine it.

---

> **Suppose that tonight, while you are asleep, a miracle happens. The miracle is that the problem you've been dealing with — *${currentChallenge}* — is solved. Not partially, not managed, but genuinely resolved.**
>
> **But because you were asleep, you don't know the miracle has happened.**
>
> **When you wake up tomorrow morning, what would be the first small sign that something is different? What would you notice first?**

Take your time. Write or say whatever comes.

---

## Going Deeper Into the Miracle

Now let's build the picture in more detail.

**When you first wake up — what's different?**
> (Something small and specific: how you feel in your body, what your first thoughts are, what you do or don't do in the first few minutes)

**As you move through your morning — what's different?**
> (How do you get ready? What do you have for breakfast? How do you feel about the day ahead?)

**The first conversation you have — what's different about it?**
> (Who are you speaking to? What do you say? How do they respond? What do they notice about you?)

**By midday — what are you doing that you're not doing now?**
>

**What would the people closest to you notice about you on this day-after-the-miracle?**
>

**What would you notice about *yourself* that would tell you — this is not a normal day?**
>

---

## Part 2 — Looking for Exceptions

Here's the thing: miracles rarely come from nowhere. Often the seeds of the solution already exist.

Think about your answers above — the version of you in the miracle.

**When, even briefly, have you already been a little like that person?**
Think carefully. It doesn't need to be dramatic or complete. A moment, an hour, a day when things were slightly better than usual.

> When: ___________________
> What was different: ___________________
> What were you doing: ___________________

These are called *exceptions* — moments when the problem was less present. They are not accidents. Something allowed them to happen. That something is already in your life.

---

## Part 3 — The Scaling Question

On a scale of 0 to 10:
- **0** = the problem at its absolute worst
- **10** = the morning after the miracle

**Where are you right now?** ___

**What got you to that number and not lower?**
> (This is important — you are somewhere above 0. What has kept you there? What have you been doing, however small?)

**What would one point higher look like?**
> Not ten points. Not the miracle. Just one point. What would be slightly different?

**What's one thing you could do in the next 24 hours that might move you one point in that direction?**
>

---

## Part 4 — Your Next Small Step

Choose one small, specific, achievable action from your reflection above.

> **I will:** ___________________
> **When:** ___________________

This step doesn't solve everything. It doesn't need to. It is simply a move in the direction of the life you described in the miracle — and that is enough.

---

*This session is based on the Miracle Question developed by Steve de Shazer and Insoo Kim Berg within Solution-Focused Brief Therapy (SFBT). It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "miracle-question",
    name: "Miracle Question",
    description:
      "Guides the user through a Solution-Focused Brief Therapy miracle question session. Use when a user is stuck in problem-focus and needs help envisioning a preferred future, finding existing exceptions to the problem, and identifying the next small actionable step. Particularly effective when a user feels hopeless or cannot see a way forward.",
    parameters: [
      {
        name: "currentChallenge",
        type: "string",
        description:
          "What the user is currently struggling with — e.g. 'I feel stuck in my career and don't know how to move forward'",
        required: true,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "SFBT",
    intensity: "low",
    sessionPhase: "opening",
  },
  async (request) => {
    const currentChallenge = (request.args["currentChallenge"] as string | undefined) ?? "";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!currentChallenge.trim()) {
      return {
        toolId: "miracle-question",
        success: false,
        data: null,
        error: "'currentChallenge' is required to begin a Miracle Question session.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "miracle-question", "SFBT");
    }

    return {
      toolId: "miracle-question",
      success: true,
      data: { guide: buildGuide(currentChallenge) },
    };
  }
);
