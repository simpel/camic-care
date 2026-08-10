import { z } from "zod";
import { CONTENT_KIND_VALUES, MODEL_VALUES } from "@/src/features/admin/hero-images/schema";

export { CONTENT_KIND_VALUES, MODEL_VALUES };

export const bulkSubjectSchema = z.object({
  kind: z.enum(CONTENT_KIND_VALUES),
  id: z.string().min(1),
});

export const generateImagesBulkSchema = z.object({
  subjects: z.array(bulkSubjectSchema).min(1, "Select at least one item."),
  model: z.enum(MODEL_VALUES),
});

export type BulkSubject = z.infer<typeof bulkSubjectSchema>;
export type GenerateImagesBulkValues = z.infer<typeof generateImagesBulkSchema>;
