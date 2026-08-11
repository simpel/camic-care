// PROTOTYPE — schema lives in its own module per this repo's form
// convention (apps/web/CLAUDE.md), re-parsed server-side in the real
// implementation's server action. No server action exists yet here — the
// prototype only exercises the client-side resolver.
import { z } from "zod";

export const presetSchema = z.object({
  name: z.string().min(1, "Name is required"),
  gatewayModelId: z.string().min(1, "Model is required"),
  marginPercent: z.number(),
  isDefault: z.boolean(),
});

export type PresetFormValues = z.infer<typeof presetSchema>;
