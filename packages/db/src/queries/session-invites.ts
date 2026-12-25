import { prisma } from "../index";
import type { SessionInvitePatternKind } from "../index";
import { resolveProfileId } from "./profile";

export type SessionInviteDetail = {
  id: string;
  kind: SessionInvitePatternKind;
  /** The line written when the pattern was found: why this person was invited. */
  reason: string;
  technique: { id: string; slug: string } | null;
  /** What they were talking about when the invite was written. */
  context: { brief: string; topicAt: Date } | null;
};

/** One of the caller's own invites. An id that isn't theirs reads as missing:
 * it arrives in a URL. */
export async function getSessionInvite(
  userId: string,
  id: string,
): Promise<SessionInviteDetail | null> {
  const profileId = await resolveProfileId(userId);
  const invite = await prisma.sessionInvite.findFirst({
    where: { id, profileId },
    select: {
      id: true,
      kind: true,
      sessionOpener: true,
      contextBrief: true,
      contextBriefTopicAt: true,
      technique: { select: { id: true, slug: true } },
    },
  });
  if (!invite) return null;
  return {
    id: invite.id,
    kind: invite.kind,
    reason: invite.sessionOpener,
    technique: invite.technique,
    context:
      invite.contextBrief && invite.contextBriefTopicAt
        ? { brief: invite.contextBrief, topicAt: invite.contextBriefTopicAt }
        : null,
  };
}
