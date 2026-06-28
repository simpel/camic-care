import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(problemName: string, situation: string): string {
  return `# Externalization Session

## The Problem and Its Current Impact
**The problem:** ${problemName}
**Current situation:** ${situation}

---

## The Core Idea

In Narrative Therapy, we start from a deceptively simple premise:

**The person is not the problem. The problem is the problem.**

When we say "I am depressed" or "I am anxious" or "I am an addict," we fuse our identity with the problem. This makes change feel like self-erasure — as though to solve the problem, we would have to stop being ourselves.

Externalization separates the two. **${problemName}** is something that visits you, influences you, recruits you — but it is not you. Once it is outside of you, you can examine it, talk to it, and resist it.

---

## Part 1 — Naming and Describing the Problem

We already have a name: **${problemName}**.

But let's make it more vivid. Answer these questions as if describing a character or an entity, not a diagnosis:

**What does ${problemName} look like, if you imagine it as something with a form?**
> (It might be a shadow, a fog, a voice, a weight, a particular colour, a creature — whatever feels right to you)

**What does ${problemName} say to you? What is its favourite line?**
> e.g. "You'll never be enough." / "Don't try, you'll fail." / "Everyone is judging you."

**What does ${problemName} want? What is it trying to do to your life?**
>

**What conditions does ${problemName} like best — what makes it stronger?**
> e.g. Isolation, exhaustion, comparison, certain situations, certain people

---

## Part 2 — Mapping ${problemName}'s Influence

Let's trace how **${problemName}** has been operating in your life.

**What has ${problemName} convinced you of about yourself that you might not otherwise believe?**
>

**What has ${problemName} stopped you from doing, or talked you out of?**
>

**Who does ${problemName} affect most — who else in your life feels its effects?**
>

**What does ${problemName} cost you? What does it take from you?**
>

---

## Part 3 — Mapping Your Influence on ${problemName}

Now we turn the direction of inquiry. Not *what the problem does to you*, but *what you do to the problem*.

**When has ${problemName} tried to take over and you did not let it — even partially?**
Think of moments, however small, where you acted in spite of it, or differently from what it wanted.
>

**What do you know about yourself that ${problemName} does not want you to remember?**
Qualities, things you've survived, things you care about.
>

**When is ${problemName} weakest? What makes it lose its grip, even briefly?**
>

---

## Part 4 — Unique Outcomes

These exceptions — moments when **${problemName}** did not win — are called *unique outcomes* in Narrative Therapy. They are the seeds of an alternative story.

Choose one of the exceptions you named above. It doesn't have to be dramatic.

Ask yourself:
- What was happening that allowed this exception to occur?
- What does this exception say about you — what quality, what intention, what value?
- If this exception were the beginning of a new chapter — one where you are increasingly the author and ${problemName} is increasingly a background character — what would that story be called?

---

## Part 5 — The Alternative Story

You do not need to write the whole story today. But give it a title or a first line.

> *"The story where ___________________."*

This is not a story where the problem disappears. It is a story where you step more fully into your authorship of your own life, and where **${problemName}** has less and less of a central role.

---

*This session is based on Externalization, developed by Michael White and David Epston within Narrative Therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "externalization",
    name: "Externalization",
    description:
      "Guides the user through a Narrative Therapy externalization session — separating the person from the problem to reduce shame and enable agency. Use when a user identifies strongly with a problem ('I am depressed', 'I am an addict') in a way that feels fixed and totalising. Helps map the problem's influence, find exceptions, and begin an alternative story.",
    parameters: [
      {
        name: "problemName",
        type: "string",
        description:
          "What the user calls the problem — e.g. 'anxiety', 'depression', 'the voice that tells me I'm not enough', 'the anger'",
        required: true,
      },
      {
        name: "situation",
        type: "string",
        description:
          "How the problem is currently affecting the user's life — e.g. 'it stops me leaving the house and has been getting worse since my job ended'",
        required: true,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Narrative",
    intensity: "medium",
    sessionPhase: "exploration",
  },
  async (request) => {
    const problemName = (request.args["problemName"] as string | undefined) ?? "";
    const situation = (request.args["situation"] as string | undefined) ?? "";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (!problemName.trim() || !situation.trim()) {
      return {
        toolId: "externalization",
        success: false,
        data: null,
        error: "Both 'problemName' and 'situation' are required to begin an Externalization session.",
      };
    }

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "externalization", "Narrative");
    }

    return {
      toolId: "externalization",
      success: true,
      data: { guide: buildGuide(problemName, situation) },
    };
  }
);
