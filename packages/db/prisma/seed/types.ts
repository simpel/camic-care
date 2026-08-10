export type VariableType = "string" | "number" | "select" | "boolean";

export type VariableSeed = {
  name: string;
  label: string;
  type: VariableType;
  description: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
};

export type TechniqueSeed = {
  name: string;
  description: string;
  school: string;
  area: string;
  prompt: string;
  evidenceSource: string;
  indications: string;
  contraindications: string;
  triggerExamples: string[];
  tagline: string;
  benefitSummary: string;
  bestForSummary: string;
  safetyNote: string;
  icon: string;
  usageCount: number;
  completionCriteria: string;
  /** What the invented instrument for this technique should depict — see
   * `packages/ai/src/admin-image.ts`'s doc comment for how this feeds the
   * shared design-language template (technique kind: framed as something
   * picked up and used, not a decorative symbol). Same brief seeds all
   * three viewport prompts; an admin can differentiate them per viewport
   * from the edit form afterwards. */
  imagePrompt: string;
  variables: VariableSeed[];
};
