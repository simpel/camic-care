import { z } from "zod";

export const MODEL_VALUES = ["imagen-4-ultra", "gpt-image-2"] as const;
export const CONTENT_KIND_VALUES = ["article", "technique"] as const;

export type ContentKind = (typeof CONTENT_KIND_VALUES)[number];

export const generateHeroImagesSchema = z.object({
  kind: z.enum(CONTENT_KIND_VALUES),
  id: z.string().min(1),
  model: z.enum(MODEL_VALUES),
});

export type GenerateHeroImagesValues = z.infer<typeof generateHeroImagesSchema>;
