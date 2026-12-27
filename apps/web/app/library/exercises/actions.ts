"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { saveExerciseSubmission } from "@repo/db/queries";
import { auth } from "@/lib/auth";

const submissionSchema = z.object({
  exerciseSlug: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
  summary: z.string().min(1),
  distressDrop: z.number().optional(),
});

export type SubmitExercisePayload = z.infer<typeof submissionSchema>;

/**
 * Saves one completed exercise submission — the standalone `/exercises/[slug]`
 * page's `onComplete` handler. Every `@repo/ui/exercises` widget awaits this
 * and shows its own toast off whether it throws, so this throws on failure
 * rather than returning a result object.
 */
export async function submitExerciseAction(payload: SubmitExercisePayload): Promise<void> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    throw new Error("You've been signed out. Sign in and try again.");
  }

  const parsed = submissionSchema.parse(payload);

  await saveExerciseSubmission({
    userId: session.user.id,
    exerciseSlug: parsed.exerciseSlug,
    threadId: null,
    data: parsed.data as unknown as Parameters<typeof saveExerciseSubmission>[0]["data"],
    summary: parsed.summary,
    distressDrop: parsed.distressDrop ?? null,
  });
}
