import { NextResponse } from "next/server";
import { z } from "zod";
import { getPracticeSession, saveExerciseSubmission } from "@repo/db/queries";
import { notFoundResponse, readJson, requireApiUser } from "@/lib/api-route";

const SubmissionSchema = z.object({
  sessionId: z.string().min(1).max(100),
  exerciseSlug: z.string().min(1).max(200),
  data: z.record(z.string(), z.json()),
  summary: z.string().min(1).max(4_000),
  distressDrop: z.number().optional(),
});

/** Saves an interactive exercise finished inside a session. Saved by the tap,
 * so the record never depends on the assistant. */
export async function POST(req: Request) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;
  const parsed = await readJson(req, SubmissionSchema);
  if (!parsed.ok) return parsed.response;
  const { sessionId, exerciseSlug, data, summary, distressDrop } = parsed.body;

  const session = await getPracticeSession(user.userId, sessionId);
  if (!session?.threadId) return notFoundResponse();

  await saveExerciseSubmission({
    userId: user.userId,
    exerciseSlug,
    threadId: session.threadId,
    data: data as Parameters<typeof saveExerciseSubmission>[0]["data"],
    summary,
    distressDrop,
  });
  return NextResponse.json({ ok: true });
}
