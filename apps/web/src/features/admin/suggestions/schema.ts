import { z } from "zod";

/**
 * Bounds on the suggestion policy, shared by the form resolver and the route.
 *
 * In its own module because the route re-parses it: the resolver on the form
 * only exists to put errors next to fields, and the route is a public endpoint
 * that has to validate regardless. Non-transforming throughout — a transforming
 * schema diverges react-hook-form's input and output types and infects every
 * generic downstream.
 *
 * The ranges are not arbitrary. Each one is where the value stops meaning
 * anything:
 *
 * - `minPersistence` above 1 can never be met, since persistence is a ratio.
 * - `minDiversity` above 5 exceeds the number of `AffectCategory` values, so the
 *   gate could never clear on diversity at all.
 * - `minMatchSimilarity` at 0 makes every vector query a hit and destroys the
 *   "nothing in the catalogue fits" outcome the empty-search path depends on;
 *   at 1 only an exact duplicate matches.
 * - `maxOffersPerWindow` at 0 disables offers entirely, which should be done by
 *   raising the thresholds rather than by a setting that looks like a count.
 */
export const policyPatchSchema = z
  .object({
    minPersistence: z.number().min(0).max(1),
    minQualifyingTurns: z.number().int().min(1).max(20),
    minDiversity: z.number().int().min(1).max(5),
    minMatchSimilarity: z.number().min(0.01).max(1),
    maxResults: z.number().int().min(1).max(50),
    maxOffersPerWindow: z.number().int().min(1).max(10),
    reofferCooldownDays: z.number().int().min(0).max(365),
    proactiveTierFloor: z.enum(["freely", "with_context", "on_request_only"]),
    useUnreviewedCues: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "No policy fields to update",
  });

export type PolicyPatch = z.infer<typeof policyPatchSchema>;
