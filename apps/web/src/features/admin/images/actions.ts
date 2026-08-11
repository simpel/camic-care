"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/require-admin";
import { generateAndStoreImage, loadSubject } from "@/src/features/admin/hero-images/generate-image";
import type { ContentKind } from "@/src/features/admin/hero-images/schema";
import { generateImagesBulkSchema } from "./schema";

export type BulkImageResult = {
  kind: ContentKind;
  id: string;
  status: "ok" | "error";
  message?: string;
};

export type GenerateImagesBulkResult = { results: BulkImageResult[] };

/**
 * Generates images across many articles/techniques in one submit — one
 * `loadSubject` per selected record, then every subject's generation runs
 * independently via `Promise.allSettled`, so one bad subject (no prompt
 * set, a moderation refusal) never loses the rest of a large batch.
 */
export async function generateImagesBulk(rawInput: unknown): Promise<GenerateImagesBulkResult> {
  const session = await requireAdmin();
  const input = generateImagesBulkSchema.parse(rawInput);

  const subjects = await Promise.all(
    input.subjects.map(async (s) => ({ kind: s.kind, id: s.id, subject: await loadSubject(s.kind, s.id) })),
  );

  const settled = await Promise.allSettled(
    subjects.map((s) =>
      generateAndStoreImage({
        kind: s.kind,
        subject: s.subject,
        model: input.model,
        createdBy: session.user.id,
      }),
    ),
  );

  const results: BulkImageResult[] = settled.map((outcome, i) => {
    const s = subjects[i]!;
    if (outcome.status === "fulfilled") {
      return { kind: s.kind, id: s.id, status: "ok" };
    }
    console.error(`[images] ${s.kind} ${s.subject.slug} failed`, outcome.reason);
    return {
      kind: s.kind,
      id: s.id,
      status: "error",
      message: outcome.reason instanceof Error ? outcome.reason.message : "Generation failed.",
    };
  });

  if (results.some((r) => r.status === "ok")) {
    revalidatePath("/admin/images");
    revalidatePath("/admin/content");
    revalidatePath("/library/articles");
    revalidatePath("/library/techniques");
    for (const s of subjects) {
      revalidatePath(`/admin/content/${s.kind}/${s.id}`);
      revalidatePath(`/admin/content/${s.kind}/${s.id}/preview`);
      if (s.kind === "article") {
        revalidatePath(`/library/articles/${s.subject.slug}`);
      } else {
        revalidatePath(`/library/techniques/${s.subject.slug}`);
      }
    }
  }

  return { results };
}
