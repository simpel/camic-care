import { z } from "zod";

/**
 * `ModelPreset` create/edit form schema (issue #164/#160) — its own module
 * per this repo's mandatory Form convention (apps/web/CLAUDE.md), re-parsed
 * server-side by the API routes that receive these values (the resolver is
 * a convenience, the server parse is the check). `marginPercent` is
 * deliberately unbounded (issue #160: "unbounded, including negative — soft
 * app-level bounds only"), so no `.min()`/`.max()` here.
 */
export const presetSchema = z.object({
  name: z.string().min(1, "Name is required"),
  gatewayModelId: z.string().min(1, "Model is required"),
  marginPercent: z.number(),
  isDefault: z.boolean(),
});

export type PresetFormValues = z.infer<typeof presetSchema>;
