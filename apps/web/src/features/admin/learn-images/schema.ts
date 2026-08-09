import { z } from "zod";

export const VIEWPORT_VALUES = ["desktop", "tablet", "mobile"] as const;
export const MODE_VALUES = ["light", "dark"] as const;
export const MODEL_VALUES = ["imagen-4-ultra", "gpt-image-2"] as const;

export const generateArticleImagesSchema = z.object({
  slug: z.string().trim().min(1, "Choose an article."),
  motif: z
    .string()
    .trim()
    .min(10, "Describe the motif in at least a few words.")
    .max(500, "Keep the motif under 500 characters."),
  viewports: z
    .array(z.enum(VIEWPORT_VALUES))
    .min(1, "Select at least one viewport."),
  modes: z.array(z.enum(MODE_VALUES)).min(1, "Select at least one mode."),
  model: z.enum(MODEL_VALUES),
});

export type GenerateArticleImagesValues = z.infer<typeof generateArticleImagesSchema>;
