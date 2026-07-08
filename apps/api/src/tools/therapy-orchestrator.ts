 import { eq } from "drizzle-orm";
import { registry } from "./registry.js";
import { getSchoolRelationship } from "./compatibility/school-rules.js";
import { getDb, tools as toolsTable } from "@therapy/db";
import { therapyOrchestratorContract, type TherapySchool, type ToolDefinition, type TopicTag } from "@therapy/shared";
import { getRecentHistory } from "../db/history.js";
import type { Identity } from "../middleware/identity.js";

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
    "avoidant", "suppressing", "hooked", "hooked on", "can't let go of thought",
    "thought keeps coming back", "the thought that", "unhook", "distance from",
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
    "I'm just", "defined by", "alternative story", "re-author",
    "who I am beyond", "not just my diagnosis", "more to me than",
  ],
  SFBT: [
    "goal", "future", "solution", "hope", "small step", "exception",
    "what works", "miracle", "better", "moving forward", "where do I start",
    "hopeless", "can't see a way", "strengths", "what am I good at",
    "resources", "what I bring",
  ],
  Meta: [],
};

const TOPIC_THEMES: Record<TopicTag, string[]> = {
  'work-stress': ['work', 'job', 'boss', 'colleague', 'career', 'workplace', 'office', 'deadline', 'manager', 'professional'],
  'anxiety': ['anxious', 'anxiety', 'worry', 'panic', 'fear', 'nervous', 'overwhelm', 'dread', 'racing thoughts'],
  'relationships': ['partner', 'relationship', 'friend', 'family', 'conflict', 'breakup', 'divorce', 'marriage', 'trust', 'betrayal'],
  'grief': ['grief', 'loss', 'death', 'died', 'mourning', 'missing', 'bereavement', 'gone', 'passed away'],
  'self-worth': ['shame', 'confidence', 'worth', 'comparison', 'failure', 'not good enough', 'impostor', 'self-esteem', 'inadequate'],
  'trauma': ['trauma', 'abuse', 'ptsd', 'flashback', 'nightmare', 'triggered', 'unsafe', 'attacked', 'violated'],
  'depression': ['sad', 'hopeless', 'empty', 'motivation', 'joy', 'depressed', 'numb', 'pointless', 'can\'t get up', 'exhausted'],
  'life-direction': ['purpose', 'meaning', 'direction', 'goal', 'future', 'decision', 'stuck', 'what to do', 'path'],
  'anger': ['angry', 'anger', 'rage', 'frustrated', 'irritated', 'furious', 'resentful', 'bitter', 'explosive'],
  'other': [],
}

export function classifyTopic(problem: string): TopicTag {
  const lower = problem.toLowerCase()
  let best: TopicTag = 'other'
  let bestScore = 0
  for (const [tag, keywords] of Object.entries(TOPIC_THEMES) as [TopicTag, string[]][]) {
    if (tag === 'other') continue
    const score = keywords.filter((k) => lower.includes(k)).length
    if (score > bestScore) { bestScore = score; best = tag }
  }
  return best
}

function scoreSchool(school: TherapySchool, problemLower: string): number {
  return (SCHOOL_THEMES[school] ?? []).filter((theme) =>
    problemLower.includes(theme)
  ).length;
}

registry.registerHandler(therapyOrchestratorContract.id, async (request) => {
    const parsed = therapyOrchestratorContract.schema.safeParse(request.args);
    if (!parsed.success) {
      return {
        toolId: therapyOrchestratorContract.id,
        success: false,
        data: null,
        error: parsed.error.issues[0]?.message ?? "Invalid arguments.",
      };
    }
    const { presentingProblem, toolsAlreadyUsed = [] } = parsed.data;
    const identity = request.env?.["identity"] as Identity | undefined;
    const topicTag = classifyTopic(presentingProblem);

    if (!presentingProblem.trim()) {
      return {
        toolId: therapyOrchestratorContract.id,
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
            id: toolsTable.id,
            name: toolsTable.name,
            schoolId: toolsTable.schoolId,
            intensity: toolsTable.intensity,
            sessionPhase: toolsTable.sessionPhase,
            mcpDescription: toolsTable.mcpDescription,
            enabled: toolsTable.enabled,
            prompt: toolsTable.prompt,
          })
          .from(toolsTable)
          .where(eq(toolsTable.enabled, 1));
        dbTools = rows
          .filter((r) => r.prompt && r.schoolId && r.schoolId !== "meta")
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

    // Build a per-tool history map from the user's last 30 days
    type HistoryEntry = { uses: number; avgRating: number | null; lastUsedAt: string | null }
    const toolHistoryMap = new Map<string, HistoryEntry>()
    if (db && identity) {
      const recent = await getRecentHistory(db, identity, 30)
      for (const row of recent) {
        const existing = toolHistoryMap.get(row.toolId) ?? { uses: 0, avgRating: null, lastUsedAt: null }
        const newUses = existing.uses + 1
        const ratings = [existing.avgRating, row.ratingAfter].filter((r): r is number => r !== null)
        const newAvg = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null
        toolHistoryMap.set(row.toolId, {
          uses: newUses,
          avgRating: newAvg,
          lastUsedAt: existing.lastUsedAt ?? row.invokedAt,
        })
      }
    }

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

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    const ranked = [...eligible]
      .filter((tool) => {
        const hist = toolHistoryMap.get(tool.id)
        if (!hist) return true
        // Drop tools rated poorly (1-2) that were also used recently
        if (hist.avgRating !== null && hist.avgRating <= 2 && hist.lastUsedAt && hist.lastUsedAt > sevenDaysAgo) return false
        return true
      })
      .sort((a, b) => {
        const scoreA = schoolScores.get(a.school as TherapySchool) ?? 0;
        const scoreB = schoolScores.get(b.school as TherapySchool) ?? 0;

        // Boost tools rated 4+ by the user; penalise tools used in last 7 days
        const histA = toolHistoryMap.get(a.id)
        const histB = toolHistoryMap.get(b.id)
        const ratingBoostA = histA?.avgRating !== null && (histA?.avgRating ?? 0) >= 4 ? 1 : 0
        const ratingBoostB = histB?.avgRating !== null && (histB?.avgRating ?? 0) >= 4 ? 1 : 0
        const recentPenaltyA = histA?.lastUsedAt && histA.lastUsedAt > sevenDaysAgo ? -1 : 0
        const recentPenaltyB = histB?.lastUsedAt && histB.lastUsedAt > sevenDaysAgo ? -1 : 0

        const finalA = scoreA + ratingBoostA + recentPenaltyA
        const finalB = scoreB + ratingBoostB + recentPenaltyB
        if (finalB !== finalA) return finalB - finalA;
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
          topicTag,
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
        topicTag,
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
  },
  {
    name: therapyOrchestratorContract.name,
    description: therapyOrchestratorContract.description,
  }
);
