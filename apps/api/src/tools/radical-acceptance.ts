import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(situation: string, resistanceLevel: number): string {
  const resistanceLabel =
    resistanceLevel >= 8
      ? "very high"
      : resistanceLevel >= 5
        ? "significant"
        : resistanceLevel >= 3
          ? "moderate"
          : "low";

  return `# Radical Acceptance Session

## What You're Struggling to Accept
${situation}

**Current resistance level:** ${resistanceLevel}/10 (${resistanceLabel})

---

## What Radical Acceptance Is — and Is Not

**Radical Acceptance is not:**
- Approving of what happened
- Agreeing that it was okay or fair
- Giving up or resigning yourself to a bad situation
- Saying it doesn't matter or doesn't hurt

**Radical Acceptance is:**
- Fully acknowledging that something has happened — that this is reality, right now
- Stopping the fight with what *is* in order to respond to what *is*, rather than what you wish were true
- The recognition that suffering comes not only from pain, but from our *resistance* to pain

Pain is inevitable in life. Suffering is pain multiplied by resistance.

The formula: **Suffering = Pain × Non-Acceptance**

When we rail against reality — "this shouldn't be happening," "it's not fair," "I can't accept this" — we add a second layer of suffering on top of the first. Radical Acceptance removes the second layer. It does not remove the pain.

---

## The Recognition Step

Before acceptance is possible, we have to be precise about *what* we are resisting.

Look at your situation:
> *${situation}*

What specifically are you refusing to accept? Try to name it as concretely as possible:

- Is it that this *happened at all*?
- Is it that it happened *to you*?
- Is it that other people don't see it the way you do?
- Is it that *you* acted in a way you didn't want to?
- Is it that things cannot go back to how they were?

Name the specific reality your mind keeps fighting:
> "I am refusing to accept that ___________________."

---

## Turning the Mind

Radical Acceptance is not a feeling — it is a decision, made repeatedly. Marsha Linehan called this "turning the mind."

The mind turns away from acceptance constantly. Each time it does, you notice it and turn it back — not with force, but with intention.

Try this now:

1. Say to yourself (aloud if possible): **"This is what is true right now."**
   Not "this is fine" — just: *this is true*.

2. Notice the resistance rise. Let it be there without fighting it.

3. Say: **"I can be willing to accept this, even though I do not like it."**
   Willingness is not the same as approval. You can be willing to feel something without endorsing it.

4. Take one slow breath in, and as you exhale, imagine releasing just a small amount of the fight.

Repeat as many times as needed. This is not a once-and-done exercise. The mind will turn away again. Turn it back.

---

## Body-Based Acceptance

Resistance to reality often lives in the body — a clenched jaw, a tight chest, a held breath, braced shoulders.

Try this:

- Find where you are holding the resistance in your body right now.
- Place your hand there, gently.
- Breathe into that place — not to make it go away, but to soften around it.
- As you exhale, try the phrase: *"It is what it is — and I can be with this."*

You are not collapsing. You are becoming porous enough to let reality in, rather than spending energy blocking it.

---

## Self-Compassion Anchor

Acceptance is easier when it is held alongside self-compassion. You are not being asked to accept this because you deserve the pain. You are being asked to accept it because fighting reality hurts more.

Offer yourself this:

> *"This is a moment of suffering. Suffering is part of life. May I be kind to myself in this moment. May I give myself what I need to get through."*
> *(Adapted from Kristin Neff's self-compassion practice)*

---

## After the Session

Radical Acceptance is rarely a one-session event. You may accept something, and then find yourself unaccepting it an hour later — especially if the resistance level is high. This is normal. Each turn back is not a failure; it is the practice.

Notice over the next few days: are there moments where the fighting softens, even briefly? Those moments are the practice working.

---

*This session is based on Radical Acceptance, a core DBT (Dialectical Behaviour Therapy) skill developed by Marsha Linehan. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "radical-acceptance",
    name: "Radical Acceptance",
    description:
      "Guides the user through a DBT Radical Acceptance session. Use when a user is caught in a cycle of fighting against an unchangeable reality — a loss, a past event, a limitation, or an outcome they cannot control. Helps distinguish acceptance from approval and teaches the 'turning the mind' practice.",
    parameters: [
      {
        name: "situation",
        type: "string",
        description:
          "The reality the user is struggling to accept — e.g. 'my relationship ended and I can't change it', 'I made a mistake that cost me the job'",
        required: true,
      },
      {
        name: "resistanceLevel",
        type: "number",
        description: "How strongly the user is resisting acceptance, on a scale of 0–10",
        required: false,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "DBT",
    intensity: "medium",
    sessionPhase: "consolidation",
  },
  async (request) => {
    const situation = (request.args["situation"] as string | undefined) ?? "";
    const resistanceLevel = Math.min(10, Math.max(0, Number(request.args["resistanceLevel"] ?? 5)));
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!situation.trim()) {
      return {
        toolId: "radical-acceptance",
        success: false,
        data: null,
        error: "'situation' is required to begin a Radical Acceptance session.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "radical-acceptance", "DBT");
    }

    return {
      toolId: "radical-acceptance",
      success: true,
      data: { guide: buildGuide(situation, resistanceLevel) },
    };
  }
);
