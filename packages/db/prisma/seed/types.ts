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
  variables: VariableSeed[];
};
