import { registry } from "./registry.js";

const COGNITIVE_DISTORTIONS: Array<{ name: string; pattern: RegExp }> = [
  {
    name: "All-or-nothing thinking",
    pattern: /\b(always|never|every time|all the time|no one|nobody|everyone|everything|nothing|completely|totally|absolutely|entirely)\b/i,
  },
  {
    name: "Catastrophizing",
    pattern: /\b(terrible|awful|horrible|disaster|catastrophe|worst|end of the world|unbearable|ruined|destroyed|devastating)\b/i,
  },
  {
    name: "Mind reading",
    pattern: /\b(they think|he thinks|she thinks|everyone thinks|must think|probably thinks|they believe|must believe)\b/i,
  },
  {
    name: "Fortune telling",
    pattern: /\b(will fail|will never|won't work|going to fail|will always|definitely going to|it's going to|i know it will)\b/i,
  },
  {
    name: "Emotional reasoning",
    pattern: /\b(i feel like i am|i feel like i'm|i feel that i|it feels like i must be|i just feel)\b/i,
  },
  {
    name: "Labeling",
    pattern: /\b(i am a failure|i'm such a|i'm a loser|i'm worthless|i'm stupid|i'm an idiot|i'm hopeless|i'm broken)\b/i,
  },
  {
    name: "Should statements",
    pattern: /\b(should have|shouldn't have|must have|must not|ought to have|i have to|i need to be|i'm supposed to)\b/i,
  },
  {
    name: "Personalization",
    pattern: /\b(my fault|i caused|because of me|i made this happen|i ruined|it's my fault|i'm to blame)\b/i,
  },
  {
    name: "Magnification",
    pattern: /\b(huge mistake|massive failure|enormous|the biggest|so incredibly|way too|completely wrong|total disaster)\b/i,
  },
  {
    name: "Minimization",
    pattern: /\b(doesn't matter|doesn't count|not a big deal|who cares|so what|it was nothing|it was just luck|barely)\b/i,
  },
];

function detectDistortions(thought: string): string[] {
  const detected = new Set<string>();
  for (const distortion of COGNITIVE_DISTORTIONS) {
    if (distortion.pattern.test(thought)) {
      detected.add(distortion.name);
    }
  }
  return Array.from(detected);
}

function buildReframingGuide(
  situation: string,
  automaticThought: string,
  emotions: string,
  distortions: string[]
): string {
  const emotionLine = emotions ? `\n**Emotions:** ${emotions}\n` : "";

  const distortionSection =
    distortions.length > 0
      ? `\n**Thinking patterns that may be worth examining:**\n${distortions.map((d) => `- ${d}`).join("\n")}\n\nNoticing a pattern is not a judgment — it's the first step toward seeing more clearly.\n`
      : "";

  return `# Cognitive Reframing Session

## Your Situation
${situation}

## Your Automatic Thought
> "${automaticThought}"
${emotionLine}
---

## Step 1 — Pause and Acknowledge

Your feelings make complete sense given how this thought feels. The goal here is not to dismiss what you feel or force positivity. It is to slow down and examine whether this thought reflects the full, accurate picture — because our automatic thoughts are fast, and sometimes incomplete.
${distortionSection}
---

## Step 2 — Examine the Evidence

### Evidence that SUPPORTS this thought
Look for actual facts, not feelings:

- What specifically happened that led to this thought?
- What concrete evidence supports it?
- Is there a kernel of truth here worth acknowledging honestly?

### Evidence AGAINST this thought
Now look for what the thought might be leaving out or distorting:

- What facts contradict or complicate this interpretation?
- Have there been times when things turned out differently than this thought predicts?
- What would you tell a close friend who had this exact thought about themselves?
- What has this thought chosen to ignore, minimize, or overlook?

---

## Step 3 — Explore Alternative Perspectives

Consider the situation through several different lenses. You do not have to accept any of them — just try them on:

**Meaning:** What else could this situation mean — about you, others, or the future?
> "What if this means something different from what I first assumed?"

**Context:** Are there specific contexts where this situation or your response would actually be understandable, or even a strength?
> "Is this thought accurate in every situation, or mainly in this one?"

**Outcome:** Beyond what feels lost or wrong, what might still be possible?
> "What could this open up, even if it is hard right now?"

**Another person's view:** How might someone who knows and cares about you see this situation?
> "What would they notice that I might be missing?"

**Time:** How will you see this in a week, a month, or a year?
> "Is this thought treating something temporary as though it is permanent?"

**Decatastrophizing:** If the worst-case scenario happened — what would you actually do?
> "Could I cope? Have I handled hard things before?"

---

## Step 4 — Build a Balanced Thought

A balanced thought is not blindly positive. It holds both what is genuinely difficult AND what the fuller evidence shows. Try one of these as a starting point:

> "It's true that [acknowledge the kernel of truth]… and it's also true that [add the broader evidence or perspective]."

> "This is genuinely hard because [validate the difficulty]. At the same time, [what the fuller picture shows]."

Write your own version in your own words — it will feel more real that way.

---

## Step 5 — Check In

- How intense does the original emotion feel now, compared to when you started? (0–100%)
- What is one small thing you could carry with you from this reflection?
- Is there anything here that would be worth exploring further — with a therapist, a trusted friend, or in a journal?

---

*This session follows the Cognitive Behavioral Therapy (CBT) thought record framework, grounded in the work of Aaron Beck and Albert Ellis. It is a self-reflection tool and is not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "reframing",
    name: "Cognitive Reframing",
    description:
      "Guides the user through a structured cognitive reframing session based on CBT principles. Helps examine automatic negative thoughts, identify cognitive distortions, challenge distorted thinking with evidence, and develop a more balanced perspective. Based on the 7-column Thought Record and Socratic questioning.",
    parameters: [
      {
        name: "situation",
        type: "string",
        description:
          "Description of the situation or event that triggered the distressing thought",
        required: true,
      },
      {
        name: "automaticThought",
        type: "string",
        description:
          "The automatic negative or distressing thought the user is having about the situation",
        required: true,
      },
      {
        name: "emotions",
        type: "string",
        description:
          "The emotion(s) the user is feeling and optionally their intensity, e.g. 'anxious 80%, sad 60%'",
        required: false,
      },
    ],
    school: "CBT",
    intensity: "medium",
    sessionPhase: "intervention",
  },
  async (request) => {
    const situation = (request.args["situation"] as string | undefined) ?? "";
    const automaticThought =
      (request.args["automaticThought"] as string | undefined) ?? "";
    const emotions = (request.args["emotions"] as string | undefined) ?? "";

    if (!situation.trim() || !automaticThought.trim()) {
      return {
        toolId: "reframing",
        success: false,
        data: null,
        error:
          "Both 'situation' and 'automaticThought' are required to begin a reframing session.",
      };
    }

    const detectedDistortions = detectDistortions(automaticThought);
    const guide = buildReframingGuide(
      situation,
      automaticThought,
      emotions,
      detectedDistortions
    );

    return {
      toolId: "reframing",
      success: true,
      data: {
        guide,
        detectedDistortions,
      },
    };
  }
);
