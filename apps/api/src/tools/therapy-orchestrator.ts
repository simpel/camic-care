import { eq } from "drizzle-orm";
import { registry } from "./registry.js";
import { getSchoolRelationship } from "./compatibility/school-rules.js";
import { getDb, methods as methodsTable } from "@therapy/db";
import type { TherapySchool, ToolDefinition } from "@therapy/shared";

const SCHOOL_THEMES: Record<TherapySchool, string[]> = {
  CBT: [
    "thought", "thinking", "negative", "belief", "distortion", "automatic",
    "cognitive", "worry", "rumination", "anxious", "overthinking", "pattern",
    "mindset", "assumption", "interpret", "pros and cons", "cost benefit",
    "weigh", "data log", "evidence", "core belief",
  ],
  ACT: [
    "stuck", "avoidance", "values", "meaning", "purpose", "acceptance",
    "struggle with", "what matters", "committed", "fused", "defuse",
    "avoidant", "suppressing",
  ],
  DBT: [
    "emotion", "intense", "crisis", "overwhelmed", "self-harm", "regulate",
    "dysregulation", "borderline", "interpersonal", "impulsive", "rage",
    "emotional flood", "out of control", "wise mind", "dear man", "ask for",
    "set a limit", "assertive", "interpersonal",
  ],
  Mindfulness: [
    "present", "moment", "calm", "meditation", "awareness", "focus",
    "stress", "breathe", "peace", "scattered", "distracted", "racing mind",
    "can't slow down", "self-compassion", "compassion", "kind to myself",
    "harsh on myself",
  ],
  Somatic: [
    "body", "physical", "tense", "panic", "trauma", "grounded", "shake",
    "freeze", "nervous", "chest tight", "heart racing", "numb", "dissociat",
    "activated", "on edge", "safe place", "calm place", "resource",
  ],
  Psychodynamic: [
    "childhood", "past", "pattern", "relationship", "unconscious",
    "attachment", "parent", "early", "history", "repeat", "always end up",
    "why do I keep", "deep", "roots", "inner child", "younger self",
    "wound", "early wound", "reparent",
  ],
  Humanistic: [
    "authentic", "growth", "potential", "genuine", "unfinished",
    "something left unsaid", "never told", "gestalt", "who I am",
    "conflict inside", "dialogue", "my real self", "life review",
    "looking back", "inner critic", "self-critical", "two chair",
  ],
  Behavioral: [
    "habit", "fear", "phobia", "avoid", "compulsion", "exposure",
    "desensitize", "reinforce", "trigger", "response", "specific fear",
    "can't stop", "rituals",
  ],
  Narrative: [
    "story", "identity", "problem", "dominant", "who I am", "label",
    "told me", "narrative", "externalize", "the depression says",
    "I'm just", "defined by",
  ],
  SFBT: [
    "goal", "future", "solution", "hope", "small step", "exception",
    "what works", "miracle", "better", "moving forward", "where do I start",
    "hopeless", "can't see a way", "strengths", "what am I good at",
    "resources", "what I bring",
  ],
  Meta: [],
};

function scoreSchool(school: TherapySchool, problemLower: string): number {
  return (SCHOOL_THEMES[school] ?? []).filter((theme) =>
    problemLower.includes(theme)
  ).length;
}

registry.register(
  {
    id: "therapy-orchestrator",
    name: "Therapy Orchestrator",
    description:
      "Analyses the user's presenting problem and recommends the most suitable therapeutic method from the available toolkit. Also checks compatibility with any tools already used in the session to avoid mixing theoretically incompatible approaches. Use this as the starting point when a user first describes what they're struggling with, or when deciding what to try next.",
    parameters: [
      {
        name: "presentingProblem",
        type: "string",
        description:
          "The user's presenting problem in their own words — e.g. 'I keep spiralling into negative thoughts about my job performance'",
        required: true,
      },
      {
        name: "toolsAlreadyUsed",
        type: "array",
        description:
          "IDs of tools already used in this session — e.g. ['reframing', 'body-scan']. Used to check compatibility before recommending the next step.",
        required: false,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Meta",
    intensity: "low",
    sessionPhase: "opening",
  },
  async (request) => {
    const presentingProblem = (request.args["presentingProblem"] as string | undefined) ?? "";
    const toolsAlreadyUsed = (request.args["toolsAlreadyUsed"] as string[] | undefined) ?? [];

    if (!presentingProblem.trim()) {
      return {
        toolId: "therapy-orchestrator",
        success: false,
        data: null,
        error: "'presentingProblem' is required.",
      };
    }

    const problemLower = presentingProblem.toLowerCase();

    // All registered therapy tools (exclude Meta tools)
    const registryTools = registry.list().filter((t) => t.school && t.school !== "Meta");

    // DB-driven methods with guide templates
    let dbTools: ToolDefinition[] = [];
    const db = request.env?.["DB"] as D1Database | undefined;
    if (db) {
      try {
        const rows = await getDb(db)
          .select({
            id: methodsTable.id,
            name: methodsTable.name,
            schoolId: methodsTable.schoolId,
            intensity: methodsTable.intensity,
            sessionPhase: methodsTable.sessionPhase,
            mcpDescription: methodsTable.mcpDescription,
            enabled: methodsTable.enabled,
            guide: methodsTable.guide,
          })
          .from(methodsTable)
          .where(eq(methodsTable.enabled, 1));
        dbTools = rows
          .filter((r) => r.guide && r.schoolId && r.schoolId !== "meta")
          .filter((r) => !registryTools.some((rt) => rt.id === r.id))
          .map((r) => ({
            id: r.id,
            name: r.name,
            description: r.mcpDescription ?? r.name,
            school: (r.schoolId ?? '') as TherapySchool,
            intensity: (r.intensity ?? undefined) as ToolDefinition["intensity"],
            sessionPhase: (r.sessionPhase ?? undefined) as ToolDefinition["sessionPhase"],
            parameters: [],
          }));
      } catch {
        // DB unavailable — continue with registry tools only
      }
    }

    const allTools = [...registryTools, ...dbTools];

    // Determine schools that have already been used
    const usedToolDefs = allTools.filter((t) => toolsAlreadyUsed.includes(t.id));
    const usedSchools = [
      ...new Set(usedToolDefs.map((t) => t.school as TherapySchool)),
    ];

    // Score each school
    const schoolScores = new Map<TherapySchool, number>();
    for (const tool of allTools) {
      const school = tool.school as TherapySchool;
      if (!schoolScores.has(school)) {
        schoolScores.set(school, scoreSchool(school, problemLower));
      }
    }

    const compatibilityWarnings: string[] = [];

    // Filter eligible tools: not already used, not incompatible with used schools
    const eligible = allTools.filter((tool) => {
      if (toolsAlreadyUsed.includes(tool.id)) return false;
      const candidateSchool = tool.school as TherapySchool;
      for (const usedSchool of usedSchools) {
        const rel = getSchoolRelationship(candidateSchool, usedSchool);
        if (rel.type === "incompatible") {
          compatibilityWarnings.push(
            `Skipped ${tool.name} (${candidateSchool}): incompatible with ${usedSchool} already used. ${rel.reason}`
          );
          return false;
        }
      }
      return true;
    });

    // Add caution warnings for tools that are not excluded but warrant care
    for (const tool of eligible) {
      const candidateSchool = tool.school as TherapySchool;
      for (const usedSchool of usedSchools) {
        const rel = getSchoolRelationship(candidateSchool, usedSchool);
        if (rel.type === "caution") {
          const warning = `Note: ${tool.name} (${candidateSchool}) can work alongside ${usedSchool}, but use intentionally. ${rel.reason}`;
          if (!compatibilityWarnings.includes(warning)) {
            compatibilityWarnings.push(warning);
          }
        }
      }
    }

    // Rank eligible tools by school score, then by sessionPhase order
    const phaseOrder: Record<string, number> = {
      opening: 0,
      exploration: 1,
      intervention: 2,
      consolidation: 3,
    };

    const ranked = [...eligible].sort((a, b) => {
      const scoreA = schoolScores.get(a.school as TherapySchool) ?? 0;
      const scoreB = schoolScores.get(b.school as TherapySchool) ?? 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      // Tie-break: prefer opening/exploration phases when session is fresh
      const phaseA = phaseOrder[a.sessionPhase ?? "intervention"] ?? 2;
      const phaseB = phaseOrder[b.sessionPhase ?? "intervention"] ?? 2;
      return phaseA - phaseB;
    });

    if (ranked.length === 0) {
      return {
        toolId: "therapy-orchestrator",
        success: true,
        data: {
          recommendation: null,
          alternative: null,
          compatibilityWarnings,
          suggestedFlow:
            "All available tools have been used or are incompatible with the current session. Consider a progress check-in to review what has been covered.",
        },
      };
    }

    const primary = ranked[0]!;
    const alternative = ranked[1] ?? null;

    const primaryScore = schoolScores.get(primary.school as TherapySchool) ?? 0;
    const primaryReason =
      primaryScore > 0
        ? `The ${primary.school} approach matches the themes in your presenting problem (${primaryScore} keyword match${primaryScore === 1 ? "" : "es"}).`
        : `The ${primary.school} approach is a strong general fit for this stage of the session.`;

    const suggestedFlow = alternative
      ? `Start with **${primary.name}** to ${primary.sessionPhase === "opening" ? "open the session and orient" : primary.sessionPhase === "exploration" ? "explore the underlying material" : primary.sessionPhase === "intervention" ? "work directly with the presenting issue" : "consolidate and integrate"}. If more depth is needed afterward, **${alternative.name}** (${alternative.school}) would complement this well.`
      : `Use **${primary.name}** for this session.`;

    return {
      toolId: "therapy-orchestrator",
      success: true,
      data: {
        recommendation: {
          toolId: primary.id,
          name: primary.name,
          school: primary.school,
          reason: primaryReason,
        },
        alternative: alternative
          ? {
              toolId: alternative.id,
              name: alternative.name,
              school: alternative.school,
              reason: `A ${alternative.school} approach as a follow-up or alternative direction.`,
            }
          : null,
        compatibilityWarnings,
        suggestedFlow,
      },
    };
  }
);
