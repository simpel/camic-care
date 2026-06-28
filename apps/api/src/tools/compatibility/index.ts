import type { TherapySchool, Relationship } from "@therapy/shared";
import { getSchoolRelationship } from "./school-rules.js";
import { TOOL_OVERRIDES } from "./tool-overrides.js";
import { registry } from "../registry.js";

export { getSchoolRelationship } from "./school-rules.js";

export interface RelationshipResult {
  type: Relationship;
  reason: string;
}

export function getRelationship(
  toolIdA: string,
  toolIdB: string
): RelationshipResult {
  // Tool-level override takes precedence
  const override = TOOL_OVERRIDES.find(
    (o) =>
      (o.tools[0] === toolIdA && o.tools[1] === toolIdB) ||
      (o.tools[0] === toolIdB && o.tools[1] === toolIdA)
  );
  if (override) return { type: override.type, reason: override.reason };

  // Fall back to school-level rule
  const toolA = registry.get(toolIdA);
  const toolB = registry.get(toolIdB);
  if (!toolA || !toolB) return { type: "neutral", reason: "" };

  const schoolA = (toolA.definition.school ?? "Meta") as TherapySchool;
  const schoolB = (toolB.definition.school ?? "Meta") as TherapySchool;
  return getSchoolRelationship(schoolA, schoolB);
}
