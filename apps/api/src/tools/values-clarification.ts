import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(lifeArea: string): string {
  const areaFocus =
    lifeArea.toLowerCase() === "all areas" || !lifeArea.trim()
      ? "across all areas of your life"
      : `in the area of **${lifeArea}**`;

  return `# Values Clarification Session

## Focus Area
${areaFocus}

---

## Values, Goals, and Rules — What's the Difference?

Before we begin, a distinction that matters:

**Values** are directions, not destinations. They describe *how you want to move through life* — with courage, with kindness, with creativity, with honesty. You can never fully arrive at a value; you can only act in accordance with it, or not.

**Goals** are outcomes — things you can achieve and then tick off. Finishing a degree. Finding a partner. Getting fit. Goals are useful, but they don't replace values. Once the goal is reached, what remains?

**Rules** are the "shoulds" we've absorbed — from family, culture, fear, or past pain. They often masquerade as values but feel compulsory, rigid, and shameful when broken. Rules say *"I must."* Values say *"I care about."*

This session is about values — not what you think you *should* care about, but what you *genuinely* do.

---

## Part 1 — Explore What Matters

Answer these questions honestly. There are no right answers. Write whatever arrives first.

**1. When do you feel most alive?**
Not just happy — *alive*. What are you doing, who are you with, what are you like in those moments?

**2. Think of someone you deeply admire — real or fictional.**
What qualities do they have that move you? (These qualities often point toward your own values.)

**3. Imagine you're at the end of your life, looking back.**
What would you need to have done, been, or stood for in order to feel that your life was well-lived?

**4. When have you felt most like yourself?**
Not performing, not managing, not people-pleasing — genuinely yourself. What was happening?

**5. What makes you angry?**
Often, what violates us most deeply is what we care about most. The inverse of your anger is often a value.

---

## Part 2 — Name Your Values ${areaFocus.includes("all areas") ? "" : `(${lifeArea})`}

From your reflections above, try to name three to five values that feel genuinely yours — not borrowed, not imposed.

Write them in your own words. "Adventure" and "a sense of discovery in daily life" are both valid. Use language that resonates for you.

> 1. ___________________
> 2. ___________________
> 3. ___________________
> 4. ___________________
> 5. ___________________

---

## Part 3 — Values in Action vs. Values on Paper

For each value you named, ask:

- On a scale of 0–10, how consistently am I *acting* in accordance with this value right now?
- What would a 1-point increase look like in practice — what would I do *differently* tomorrow?

A value you're not acting on is still a value — but it's also a source of low-level pain. Noticing the gap between values and behaviour (without self-judgment) is the first step toward closing it.

---

## Part 4 — One Committed Action

Choose the value that feels most alive or most neglected right now.

Name one small, specific, concrete action you could take in the next 48 hours that would be an expression of that value — even a tiny one.

> **Value:** ___________________
> **Action:** ___________________
> **When:** ___________________

This is not a goal to achieve. It is a step taken *because it matters to you* — regardless of outcome.

---

*This session is based on the Values Clarification process in Acceptance and Commitment Therapy (ACT), developed by Steven Hayes. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "values-clarification",
    name: "Values Clarification",
    description:
      "Guides the user through an ACT-based values clarification session. Use when a user feels directionless, disconnected from what matters, or stuck between choices. Helps distinguish genuine values from goals and 'should' rules, and identifies one committed action aligned with a core value.",
    parameters: [
      {
        name: "lifeArea",
        type: "string",
        description:
          "The area of life to explore — e.g. 'work', 'relationships', 'health', 'family', 'creativity'. Use 'all areas' for a broad exploration.",
        required: true,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "ACT",
    intensity: "medium",
    sessionPhase: "opening",
  },
  async (request) => {
    const lifeArea = (request.args["lifeArea"] as string | undefined) ?? "all areas";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "values-clarification", "ACT");
    }

    return {
      toolId: "values-clarification",
      success: true,
      data: { guide: buildGuide(lifeArea) },
    };
  }
);
