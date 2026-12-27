import { z } from "zod";

/**
 * Validation for the technique edit form.
 *
 * In its own module because the server re-parses it — the resolver on the form
 * only places errors next to fields, and a server action is a public endpoint
 * either way. This used to live inside `technique-edit-form.tsx`, against the
 * documented convention.
 *
 * Non-transforming throughout: no `.transform(v => v === "" ? null : v)`. A
 * transforming schema diverges react-hook-form's input and output types and
 * infects every generic downstream, so empty-to-null normalisation happens after
 * parsing instead.
 */
export const techniqueFormSchema = z.object({
  description: z.string().min(1, "Description is required"),
  prompt: z.string().min(1, "Prompt is required"),
  evidenceSource: z.string(),
  indications: z.string(),
  contraindications: z.string(),
  tagline: z.string(),
  benefitSummary: z.string(),
  bestForSummary: z.string(),
  safetyNote: z.string(),
  differentiator: z.string(),
  imagePrompt: z.string(),
});

export type TechniqueFormValues = z.infer<typeof techniqueFormSchema>;

/**
 * The matching facets, as a partial patch.
 *
 * A patch rather than one action per column because intensity and duration are
 * *pairs* with an invariant — min must not exceed max — and that can't be checked
 * one field at a time. The `superRefine` runs only when both halves of a pair are
 * present, so editing one endpoint alone stays valid and is checked against the
 * stored value by the caller sending both.
 */
export const techniqueFacetPatchSchema = z
  .object({
    intensityMin: z.number().int().min(0).max(10),
    intensityMax: z.number().int().min(0).max(10),
    // No upper bound worth inventing: a multi-session protocol legitimately
    // runs long, and the field is documented as "typical", not a contract.
    durationMinutesMin: z.number().int().min(1).max(600),
    durationMinutesMax: z.number().int().min(1).max(600),
    modality: z.enum(["body", "thought", "behavior", "values", "relational", "narrative"]),
    effort: z.enum(["micro", "short", "structured", "course"]),
    proactiveTier: z.enum(["freely", "with_context", "on_request_only"]),
    requires: z.array(
      z.enum(["privacy", "writing", "multi_step_focus", "physical_movement", "quiet_space"]),
    ),
  })
  .partial()
  .superRefine((value, ctx) => {
    if (
      value.intensityMin !== undefined &&
      value.intensityMax !== undefined &&
      value.intensityMin > value.intensityMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["intensityMin"],
        message: "Minimum intensity can't exceed the maximum",
      });
    }
    if (
      value.durationMinutesMin !== undefined &&
      value.durationMinutesMax !== undefined &&
      value.durationMinutesMin > value.durationMinutesMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["durationMinutesMin"],
        message: "Shortest duration can't exceed the longest",
      });
    }
  });

export type TechniqueFacetPatch = z.infer<typeof techniqueFacetPatchSchema>;
