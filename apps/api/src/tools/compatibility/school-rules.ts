import type { TherapySchool, Relationship } from "@therapy/shared";

export interface SchoolRule {
  type: Relationship;
  reason: string;
}

// Directed lookup — getSchoolRelationship() handles the symmetric fallback.
// Only define each pair once (the "stronger" school as the key).
export const SCHOOL_RULES: Partial<
  Record<TherapySchool, Partial<Record<TherapySchool, SchoolRule>>>
> = {
  CBT: {
    DBT: {
      type: "compatible",
      reason:
        "DBT is a CBT variant; both use cognitive-behavioural principles and structured skills training.",
    },
    Behavioral: {
      type: "compatible",
      reason:
        "Both are grounded in learning theory; behavioural techniques are foundational to CBT.",
    },
    ACT: {
      type: "compatible",
      reason:
        "ACT is third-wave CBT; the two frameworks complement each other despite philosophical differences around change vs. acceptance.",
    },
    Mindfulness: {
      type: "compatible",
      reason:
        "Mindfulness-Based Cognitive Therapy (MBCT) is an established CBT variant; both pair naturally.",
    },
    Psychodynamic: {
      type: "caution",
      reason:
        "CBT is present-focused and structured; psychodynamic work is past-focused and open-ended. Mixing without explicit framing can confuse therapeutic direction.",
    },
    SFBT: {
      type: "caution",
      reason:
        "CBT focuses on identifying and correcting problems; SFBT deliberately avoids problem-focus. Mixing can send conflicting messages about the goal of therapy.",
    },
  },
  ACT: {
    Mindfulness: {
      type: "compatible",
      reason:
        "ACT is fundamentally mindfulness-based; both cultivate present-moment awareness and non-judgmental observation.",
    },
    DBT: {
      type: "compatible",
      reason:
        "Both are third-wave CBT approaches with a shared emphasis on acceptance and mindfulness skills.",
    },
    Psychodynamic: {
      type: "caution",
      reason:
        "ACT focuses on present acceptance and values; psychodynamic work emphasises past insight. Mixing can dilute the effectiveness of both.",
    },
  },
  DBT: {
    Mindfulness: {
      type: "compatible",
      reason: "DBT explicitly incorporates mindfulness as a core skill module.",
    },
  },
  Mindfulness: {
    Somatic: {
      type: "compatible",
      reason:
        "Both cultivate body awareness and present-moment attention; they share overlapping neurobiological mechanisms.",
    },
  },
  Humanistic: {
    Psychodynamic: {
      type: "compatible",
      reason:
        "Both are insight- and depth-oriented, value the therapeutic relationship, and prioritise subjective experience.",
    },
    Narrative: {
      type: "compatible",
      reason:
        "Both respect client agency and subjective experience; both resist expert-driven diagnosis and labelling.",
    },
  },
  Psychodynamic: {
    Behavioral: {
      type: "incompatible",
      reason:
        "Psychodynamic theory holds that symptoms are meaningful communications from the unconscious; behaviourism holds they are learned responses to be extinguished without interpretation. These premises directly contradict each other.",
    },
    SFBT: {
      type: "incompatible",
      reason:
        "Psychodynamic work explicitly excavates past unconscious material; SFBT explicitly avoids the past and problem-focus. Mixing creates fundamental confusion about what therapy is for.",
    },
  },
  SFBT: {
    Narrative: {
      type: "compatible",
      reason:
        "Both are post-structural, collaborative, and strength-based; they share a future/preferred-story orientation.",
    },
    Humanistic: {
      type: "caution",
      reason:
        "Gestalt and person-centred work moves through difficult emotion; SFBT deliberately sidesteps it. Alternating can feel invalidating to the client.",
    },
  },
  Behavioral: {
    Somatic: {
      type: "caution",
      reason:
        "Exposure-based behavioural techniques deliberately induce anxiety to extinguish fear; somatic approaches aim to regulate the nervous system downward. Alternating without clinical framing risks confusing the body's threat response.",
    },
  },
};

export function getSchoolRelationship(
  a: TherapySchool,
  b: TherapySchool
): SchoolRule {
  if (a === b) return { type: "neutral", reason: "Same school of thought." };
  if (a === "Meta" || b === "Meta")
    return { type: "neutral", reason: "Meta tools work alongside any method." };

  const direct = SCHOOL_RULES[a]?.[b] ?? SCHOOL_RULES[b]?.[a];
  return direct ?? { type: "neutral", reason: "" };
}
