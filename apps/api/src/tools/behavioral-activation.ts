import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(currentMood: string, recentActivities: string): string {
  const activitiesSection = recentActivities
    ? `\n**What you've been doing lately:** ${recentActivities}\n`
    : "";

  return `# Behavioural Activation Session

## How You're Feeling Right Now
${currentMood}
${activitiesSection}
---

## Why We're Doing This

When we feel low, we tend to do less. Doing less removes the experiences that normally lift our mood — connection, achievement, pleasure, purpose. That drop in mood makes us want to do even less. This is the depression cycle.

Behavioural Activation breaks the cycle from the outside in: we change what we *do* first, and the mood follows. We don't wait to feel motivated before acting — we act, and motivation tends to come after.

---

## Step 1 — Notice the Pattern

Think about the past few days. Ask yourself:

- Which activities have I been avoiding or cutting back on?
- What used to give me pleasure, a sense of achievement, or connection that I'm no longer doing?
- Where am I spending most of my time? (Bed? Sofa? Alone?)

Write down two or three things you've been doing *less* of since your mood dropped.

---

## Step 2 — Build Your Activity Menu

Choose at least one activity from each category below. These don't need to be big. Small counts.

**Pleasure** — things that are simply enjoyable
> A warm drink, a walk, music you like, a film, cooking something you enjoy, time in nature

**Achievement** — things that give a sense of accomplishment
> Tidying one area, sending one message you've been putting off, finishing something half-done, a small creative task

**Social connection** — contact with other people
> A text to a friend, a short call, sitting in a café, a brief conversation, spending time with a pet

**Physical** — movement of any kind
> A five-minute walk, stretching, dancing in your kitchen, a slow cycle

**Meaningful** — things that align with your values or give a sense of purpose
> Helping someone, working on something you care about, a small act of self-care

---

## Step 3 — Schedule One Activity Right Now

Pick *one* activity from your menu. Make it concrete and small — something you could do in the next 24 hours.

> **Activity:** ___________________
> **When:** ___________________
> **Where:** ___________________
> **How long:** _______________ (start with 10–20 minutes)

The goal is *not* to feel better before you start. The goal is to show up and do it — even at 20% energy.

---

## Step 4 — Predict and Then Track

Before you do the activity, rate:
- How much pleasure do you *expect* to get? (0–10)
- How much achievement do you *expect* to feel? (0–10)

After doing it, rate:
- How much pleasure did you *actually* get? (0–10)
- How much achievement did you *actually* feel? (0–10)

Most people with low mood *underpredict* how activities will feel. Tracking this gap is one of the most powerful parts of the exercise.

---

## Step 5 — Build Gradually

Once you've done one activity, add one more the following day. You're not trying to fix everything at once — you're rebuilding momentum one action at a time.

Over a week, aim for:
- At least one pleasure activity per day
- At least one achievement activity per day
- At least one social contact every two to three days

---

*This session follows the Behavioural Activation model developed by Peter Lewinsohn and refined by Christopher Martell. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "behavioral-activation",
    name: "Behavioural Activation",
    description:
      "Guides the user through a Behavioural Activation session based on CBT principles. Use when a user describes low mood, withdrawal, loss of interest, or reduced activity. The tool explains the mood–behaviour cycle and leads the user to schedule one concrete activity from a structured menu of pleasure, achievement, social, physical, and meaningful categories.",
    parameters: [
      {
        name: "currentMood",
        type: "string",
        description:
          "How the user is feeling right now — e.g. 'flat and unmotivated, haven't left the house in days'",
        required: true,
      },
      {
        name: "recentActivities",
        type: "string",
        description:
          "What the user has been doing lately — e.g. 'mostly lying in bed, scrolling my phone'",
        required: false,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "CBT",
    intensity: "low",
    sessionPhase: "intervention",
  },
  async (request) => {
    const currentMood = (request.args["currentMood"] as string | undefined) ?? "";
    const recentActivities = (request.args["recentActivities"] as string | undefined) ?? "";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!currentMood.trim()) {
      return {
        toolId: "behavioral-activation",
        success: false,
        data: null,
        error: "'currentMood' is required to begin a Behavioural Activation session.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "behavioral-activation", "CBT");
    }

    return {
      toolId: "behavioral-activation",
      success: true,
      data: { guide: buildGuide(currentMood, recentActivities) },
    };
  }
);
