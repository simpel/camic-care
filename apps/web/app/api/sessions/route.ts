import { NextResponse, after } from "next/server";
import { z } from "zod";
import { buildSessionContextBrief } from "@repo/ai/chat";
import {
  attachSessionContext,
  getSessionInvite,
  resolveOfferOutcome,
  resolveTechniqueRef,
  startPracticeSession,
  techniqueSessionOpener,
} from "@repo/db/queries";
import { notFoundResponse, readJson, requireApiUser } from "@/lib/api-route";
import type { StartSessionResponse } from "@/src/features/sessions/types";

const StartSchema = z.object({
  techniqueSlug: z.string().min(1).max(200),
  origin: z.enum(["main_chat", "technique_page"]),
  offerId: z.string().max(100).nullish(),
  inviteId: z.string().max(100).nullish(),
  fresh: z.boolean().optional(),
});

/**
 * Starts a practice session, or continues the unfinished one for the same
 * technique. The only way one ever begins, and only because someone pressed a
 * button: no chat tool and no link may call this.
 */
export async function POST(req: Request) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;
  const { userId } = user;
  const parsed = await readJson(req, StartSchema);
  if (!parsed.ok) return parsed.response;
  const { techniqueSlug, origin, offerId, inviteId, fresh } = parsed.body;

  const [technique, invite] = await Promise.all([
    resolveTechniqueRef(techniqueSlug),
    inviteId ? getSessionInvite(userId, inviteId) : null,
  ]);
  if (!technique) return notFoundResponse();

  // An invite only explains a session for the technique it named.
  const invited = invite?.technique?.id === technique.id ? invite : null;

  const started = await startPracticeSession(userId, {
    techniqueId: technique.id,
    techniqueName: technique.name,
    origin: invited ? "invite" : origin,
    opener: techniqueSessionOpener(technique.name),
    context: invited?.context,
    fresh,
  });

  if (offerId) {
    after(() =>
      resolveOfferOutcome({
        offerId,
        outcome: "started",
        startedThreadId: started.threadId,
        userId,
      }),
    );
  }

  // Costs a model call, so it runs while they read the first question. Without
  // it the session simply opens without knowing what led here.
  if (!started.resumed && !invited?.context) {
    after(async () => {
      try {
        const context = await buildSessionContextBrief({ userId, techniqueId: technique.id });
        if (context) await attachSessionContext(userId, started.id, context);
      } catch (err) {
        console.error("[sessions] failed to compose the context brief", err);
      }
    });
  }

  return NextResponse.json({
    id: started.id,
    resumed: started.resumed,
  } satisfies StartSessionResponse);
}
