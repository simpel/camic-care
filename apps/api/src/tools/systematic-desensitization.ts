import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(fearTarget: string, currentAnxietyLevel: number): string {
  return `# Systematic Desensitisation Session

## Your Fear Target
${fearTarget}

**Current anxiety when thinking about it:** ${currentAnxietyLevel}/10

---

## How Anxiety Is Learned — and Can Be Unlearned

Anxiety is a protective system. At some point, your nervous system learned to associate **${fearTarget}** with danger. The response — racing heart, tension, urge to escape — is your body trying to protect you.

The problem is that the association was learned, which means it can be *unlearned*. This is what Systematic Desensitisation does: it pairs the feared stimulus with deep relaxation, repeatedly, until the fear response weakens.

**The key principle:** You cannot be deeply relaxed and highly anxious at the same time. Relaxation and anxiety are physiologically incompatible. We use that fact deliberately.

---

## Step 1 — Build Your Relaxation Response

Before we approach the fear, we establish a strong relaxation anchor. This is abbreviated Progressive Muscle Relaxation (PMR). Do this now:

1. Sit or lie comfortably. Close your eyes.
2. **Hands and forearms** — clench your fists tightly for 5 seconds. Release and notice the difference for 10 seconds.
3. **Upper arms** — flex your biceps for 5 seconds. Release and notice.
4. **Shoulders** — shrug them up toward your ears for 5 seconds. Release and notice.
5. **Face** — scrunch your face tightly for 5 seconds. Release completely.
6. **Stomach** — pull it in and tighten for 5 seconds. Release.
7. **Legs** — tense your thighs and calves for 5 seconds. Release.
8. **Full body** — take one slow breath in. As you exhale, let any remaining tension drain out.

Notice the state of deep relaxation in your body. You can return to this state deliberately — just by remembering it and breathing into it.

**Rate your relaxation now (0–10, where 10 = completely at ease):** ___

Aim to reach at least a 7 before proceeding. Repeat the PMR sequence if needed.

---

## Step 2 — Build Your Anxiety Hierarchy

We will create a 10-step ladder — from the least anxiety-provoking situation involving **${fearTarget}** to the most. Rate each step on a 0–10 anxiety scale (we call this a SUDS score — Subjective Units of Distress).

Use these as starting points and adapt them to your specific situation:

| Step | Description | SUDS (0–10) |
|------|-------------|-------------|
| 1 | Thinking very briefly about ${fearTarget} from a distance | ___ |
| 2 | Thinking about ${fearTarget} for 30 seconds | ___ |
| 3 | Reading or hearing about ${fearTarget} | ___ |
| 4 | Looking at a picture or description related to ${fearTarget} | ___ |
| 5 | Imagining being near ${fearTarget} | ___ |
| 6 | Imagining a mild encounter with ${fearTarget} | ___ |
| 7 | Imagining a more direct encounter | ___ |
| 8 | Being in a situation adjacent to ${fearTarget} in real life | ___ |
| 9 | A more direct real-life encounter | ___ |
| 10 | Full direct contact with ${fearTarget} | ___ |

Adjust these descriptions to fit your specific fear. The steps should feel gradual — each step only slightly more anxiety-provoking than the one before.

---

## Step 3 — The Desensitisation Process

Work through the hierarchy one step at a time. **Do not skip steps.**

For each step:

1. **Return to your relaxation state** (PMR or slow diaphragmatic breathing) until you reach at least 7/10 relaxation.
2. **Imagine the step clearly** — vividly, in as much detail as possible. Hold it for 20–30 seconds.
3. **Rate your SUDS.** If it rises above 4, stop the image and return to relaxation until SUDS drops back to 1 or 2.
4. **Repeat** the same step until you can hold it clearly with a SUDS of 2 or less on two consecutive trials.
5. **Move to the next step.**

This process is not rushed. Some people spend multiple sessions on a single step. That is correct.

---

## Step 4 — Pacing and Safety

**Important:** This work is genuinely demanding. A few principles:

- **Never force through panic.** If SUDS hits 8 or above, return to relaxation immediately. Flooding without support can reinforce rather than reduce fear.
- **One step per session** is a reasonable pace, especially early on.
- **Between sessions**, you may notice that the anxiety has reduced slightly — this is the desensitisation working.
- **Real-life exposure** (in vivo) follows the same hierarchy once you've completed it imaginally. Move to real-life only when your imaginal hierarchy is complete.

If your fear is severe, clinically debilitating, or involves trauma, this self-guided approach should be supplemented with a trained CBT or exposure therapist.

---

*This session is based on Systematic Desensitisation developed by Joseph Wolpe, and is a foundational technique of behavioural therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "systematic-desensitization",
    name: "Systematic Desensitisation",
    description:
      "Guides the user through a Behavioural Therapy systematic desensitisation session for anxiety and phobias. Use when a user has a specific fear or anxiety trigger they want to reduce through graduated exposure paired with relaxation. Builds a 10-step anxiety hierarchy and teaches the Progressive Muscle Relaxation anchor.",
    parameters: [
      {
        name: "fearTarget",
        type: "string",
        description:
          "What triggers the anxiety — e.g. 'spiders', 'social situations', 'flying', 'being evaluated at work'",
        required: true,
      },
      {
        name: "currentAnxietyLevel",
        type: "number",
        description: "Current anxiety level when thinking about the fear target (0–10)",
        required: false,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Behavioral",
    intensity: "high",
    sessionPhase: "intervention",
  },
  async (request) => {
    const fearTarget = (request.args["fearTarget"] as string | undefined) ?? "";
    const currentAnxietyLevel = Math.min(10, Math.max(0, Number(request.args["currentAnxietyLevel"] ?? 5)));
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!fearTarget.trim()) {
      return {
        toolId: "systematic-desensitization",
        success: false,
        data: null,
        error: "'fearTarget' is required to begin a Systematic Desensitisation session.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "systematic-desensitization", "Behavioral");
    }

    return {
      toolId: "systematic-desensitization",
      success: true,
      data: { guide: buildGuide(fearTarget, currentAnxietyLevel) },
    };
  }
);
