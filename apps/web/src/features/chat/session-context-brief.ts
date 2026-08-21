import { after } from "next/server";
import { buildSessionContextBrief } from "@repo/ai/chat";
import { attachSessionContextBrief, type SessionContextOrigin } from "@repo/db/queries";

export type ScheduleSessionContextBriefInput = {
	userId: string;
	/** The session thread that was just created. */
	threadId: string;
	/** Its technique, or null for a generic session. */
	techniqueId: string | null;
	origin: SessionContextOrigin;
	/** True when `launchSession` handed back an already-open session (#101).
	 * Nothing is composed then: the brief is a snapshot of what the main
	 * thread was about when the session *opened*, and that session already
	 * opened — possibly weeks ago, with its own transcript since. */
	resumed: boolean;
};

/**
 * Composes a session's context brief after the response has been sent, and
 * stores it on the thread.
 *
 * Deferred rather than awaited because it costs a model call, and every path
 * that creates a session is one a person is waiting on: a card tap that opens
 * the session sheet, or a server action behind a technique page's CTA. The
 * user reads the session's opener and types a first message in the meantime,
 * which is far longer than the compose takes — and if it somehow isn't, the
 * session's first turn simply runs without the block, exactly as it did
 * before this existed.
 *
 * Fail-open and fire-and-forget by construction. A session that opens without
 * a brief is the pre-existing behaviour; a session that fails to open because
 * its brief failed would be a regression. `buildSessionContextBrief`
 * deliberately doesn't swallow its own errors (see its doc comment), so the
 * try/catch belongs here.
 *
 * The invite path does **not** go through this: its brief is composed by the
 * session-invites cron at send time and copied onto the thread at creation
 * (`launchSession`'s `contextBrief`), so there's nothing to defer.
 */
export function scheduleSessionContextBrief({
	userId,
	threadId,
	techniqueId,
	origin,
	resumed,
}: ScheduleSessionContextBriefInput): void {
	if (resumed) return;

	after(async () => {
		try {
			const composed = await buildSessionContextBrief({ userId, techniqueId });
			if (!composed) return;
			await attachSessionContextBrief(userId, {
				threadId,
				brief: composed.brief,
				origin,
				topicAt: composed.topicAt,
			});
		} catch (err) {
			console.error("[chat] failed to compose the session context brief", err);
		}
	});
}
