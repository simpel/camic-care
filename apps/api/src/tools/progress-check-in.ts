import { registry } from "./registry.js";
import { getSessionHistory, recordCheckIn } from "../db/client.js";
import type { TherapySchool } from "@therapy/shared";

function buildAssessment(
  toolsUsed: string[],
  schoolsCovered: TherapySchool[],
  currentMood: string,
  whatWorked: string,
  stillStrugglingWith: string
): string {
  const toolCount = toolsUsed.length;
  const schoolCount = schoolsCovered.length;

  const breadthNote =
    schoolCount >= 3
      ? `You've drawn on ${schoolCount} different therapeutic approaches — that breadth reflects a genuine exploration across frameworks.`
      : schoolCount === 2
        ? `You've worked across two therapeutic schools, which suggests you're finding your own combination of what helps.`
        : schoolCount === 1
          ? `You've focused within a single therapeutic approach, which can create depth and consistency.`
          : `This appears to be the beginning of your session — you haven't used any specific tools yet.`;

  const moodReflection = currentMood
    ? `\n**Where you are now:** ${currentMood}`
    : "";

  const workedReflection = whatWorked
    ? `\n**What has been helpful:** ${whatWorked}`
    : "";

  const strugglingReflection = stillStrugglingWith
    ? `\n**What remains:** ${stillStrugglingWith}`
    : "";

  const nextStepHint =
    stillStrugglingWith.toLowerCase().includes("accept") ||
    stillStrugglingWith.toLowerCase().includes("let go")
      ? "radical-acceptance"
      : stillStrugglingWith.toLowerCase().includes("body") ||
          stillStrugglingWith.toLowerCase().includes("physical") ||
          stillStrugglingWith.toLowerCase().includes("anxious")
        ? "grounding-techniques"
        : stillStrugglingWith.toLowerCase().includes("past") ||
            stillStrugglingWith.toLowerCase().includes("childhood") ||
            stillStrugglingWith.toLowerCase().includes("why do I keep")
          ? "free-association"
          : stillStrugglingWith.toLowerCase().includes("value") ||
              stillStrugglingWith.toLowerCase().includes("meaning") ||
              stillStrugglingWith.toLowerCase().includes("direction")
            ? "values-clarification"
            : stillStrugglingWith.toLowerCase().includes("story") ||
                stillStrugglingWith.toLowerCase().includes("identity") ||
                stillStrugglingWith.toLowerCase().includes("I am")
              ? "externalization"
              : null;

  const nextStepText = nextStepHint
    ? `Based on what you're still working with, **${nextStepHint}** may be a natural next step.`
    : toolCount > 0
      ? "Consider whether there is a theme that keeps returning — that thread often points toward the next area to explore."
      : "Use the therapy-orchestrator tool to find a good starting point based on your presenting concern.";

  return `# Progress Check-In

## Session Overview

**Tools used this session:** ${toolCount > 0 ? toolsUsed.join(", ") : "None yet"}
**Therapeutic schools explored:** ${schoolCount > 0 ? schoolsCovered.join(", ") : "None yet"}

${breadthNote}
${moodReflection}${workedReflection}${strugglingReflection}

---

## Progress Assessment

${
  toolCount === 0
    ? "Your session is just beginning. Use the therapy-orchestrator tool to identify a good starting point, or dive into any of the available tools directly."
    : toolCount === 1
      ? `You've completed one therapeutic exercise. That's a real step — beginning is often the hardest part. Take a moment to notice what shifted, even slightly, from when you started.`
      : toolCount <= 3
        ? `You've worked through ${toolCount} exercises, covering ${schoolsCovered.join(" and ")}. This is a meaningful session. Notice what themes have woven through the work — there is often a connecting thread.`
        : `You've engaged with ${toolCount} therapeutic exercises across ${schoolCount} approaches. This is a substantial session. It may be worth pausing before adding more — integration often happens in the spaces between.`
}

${whatWorked ? `The fact that you noticed what worked — *${whatWorked}* — is itself a therapeutic skill. Tracking what helps is part of building resilience.` : ""}

${stillStrugglingWith ? `The areas you're still working with — *${stillStrugglingWith}* — are not failures of the session. They are the honest edges of where you currently are. That's useful information.` : ""}

---

## Recommended Next Step

${nextStepText}

---

*Note: This check-in is based on anonymised session metadata only — no content from your sessions is stored. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "progress-check-in",
    name: "Progress Check-In",
    description:
      "Reviews the current session's therapeutic journey and provides a structured progress assessment. Reads anonymised session metadata (which tools were used and when) from the session store, combines it with in-memory mood and reflection inputs, and returns a progress summary with a recommended next step. Call this periodically during a session or when a user asks how they're doing.",
    parameters: [
      {
        name: "sessionId",
        type: "string",
        description:
          "The anonymous session ID used when invoking other tools in this session. Required to retrieve session history.",
        required: true,
      },
      {
        name: "currentMood",
        type: "string",
        description:
          "How the user is feeling right now — e.g. 'calmer than before, still uncertain'. Used in-memory only, never stored.",
        required: true,
      },
      {
        name: "whatWorked",
        type: "string",
        description:
          "What the user found helpful so far in the session. Used in-memory only, never stored.",
        required: false,
      },
      {
        name: "stillStrugglingWith",
        type: "string",
        description:
          "What remains difficult or unresolved. Used to inform the next-step recommendation. Used in-memory only, never stored.",
        required: false,
      },
    ],
    school: "Meta",
    intensity: "low",
    sessionPhase: "consolidation",
  },
  async (request) => {
    const sessionId = (request.args["sessionId"] as string | undefined) ?? "";
    const currentMood = (request.args["currentMood"] as string | undefined) ?? "";
    const whatWorked = (request.args["whatWorked"] as string | undefined) ?? "";
    const stillStrugglingWith = (request.args["stillStrugglingWith"] as string | undefined) ?? "";

    if (!sessionId.trim()) {
      return {
        toolId: "progress-check-in",
        success: false,
        data: null,
        error: "'sessionId' is required to retrieve session history.",
      };
    }

    if (!currentMood.trim()) {
      return {
        toolId: "progress-check-in",
        success: false,
        data: null,
        error: "'currentMood' is required for the check-in.",
      };
    }

    // Fetch session history (metadata only — tool IDs and schools, no content)
    const history = request.env
      ? await getSessionHistory(request.env, sessionId)
      : [];

    const toolsUsed = history.map((h) => h.tool_id);
    const schoolsCovered = [
      ...new Set(history.map((h) => h.school as TherapySchool)),
    ];

    // Record the check-in timestamp (no user text stored)
    const checkInId = request.env
      ? await recordCheckIn(request.env, sessionId)
      : null;

    // Build assessment using in-memory params — none of these are persisted
    const assessment = buildAssessment(
      toolsUsed,
      schoolsCovered,
      currentMood,
      whatWorked,
      stillStrugglingWith
    );

    return {
      toolId: "progress-check-in",
      success: true,
      data: {
        sessionSummary: {
          toolsUsed,
          schoolsCovered,
          totalInvocations: history.length,
        },
        progressAssessment: assessment,
        checkInId,
      },
    };
  }
);
