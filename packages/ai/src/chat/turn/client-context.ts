import type { getIntakeState } from "@repo/db/queries";
import type { ClientContext } from "../system-prompt";

type Intake = Awaited<ReturnType<typeof getIntakeState>>;

/** Who the assistant is talking to, or null until there is something written
 * down. The age is whole years on purpose: a birthday never reaches a model. */
export function clientContextFrom(intake: Intake): ClientContext | null {
  if (!intake.formulation) return null;
  return {
    name: intake.name,
    age: intake.birthYear === null ? null : new Date().getFullYear() - intake.birthYear,
    pronouns: intake.pronouns,
    occupation: intake.occupation,
    formulation: intake.formulation,
  };
}
