"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { CHECKIN_TAGS, resolveProfileId, saveMoodCheckin, type CheckinTag } from "@repo/db/queries";
import { MAX_MOOD_RATING, MIN_MOOD_RATING } from "@repo/db/constants";
import { auth } from "@/lib/auth";

function isValidTagList(tags: string[] | undefined): tags is CheckinTag[] | undefined {
	if (!tags) return true;
	const allowed: readonly string[] = CHECKIN_TAGS;
	return tags.every((tag) => allowed.includes(tag));
}

export type SubmitCheckinInput = {
	rating: number;
	note?: string;
	tags?: string[];
};

export type SubmitCheckinResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Records a new mood check-in for the signed-in user. Deliberately has no
 * paid-plan check: `checkins` is a *free* feature (see the `FEATURE_TIER`
 * doc comment in packages/billing/src/features.ts) — check-ins are the
 * product's free habit loop, so both tiers can write and read their own
 * recent history. Only insights/sessions/chat stay paid.
 */
export async function submitCheckin({ rating, note, tags }: SubmitCheckinInput): Promise<SubmitCheckinResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (!Number.isInteger(rating) || rating < MIN_MOOD_RATING || rating > MAX_MOOD_RATING) {
		return { ok: false, error: "invalid_rating" };
	}

	if (!isValidTagList(tags)) {
		return { ok: false, error: "invalid_tag" };
	}

	const trimmedNote = note?.trim();
	const checkin = await saveMoodCheckin(session.user.id, {
		rating,
		note: trimmedNote ? trimmedNote : undefined,
		tags,
	});

	revalidatePath("/you");
	return { ok: true, id: checkin.id };
}

export type AnnotateCheckinInput = {
	note?: string;
	tags?: string[];
};

export type AnnotateCheckinResult = { ok: true } | { ok: false; error: string };

/**
 * Updates the note/tags on an already-saved check-in — used by the check-in
 * widget's "done" state on /you, and by the /you/checkin/[promptId] confirm
 * page's note/tags form (checkin-detail-form.tsx), kept general (an id + a
 * patch, no page-specific assumptions) so both can reuse it. Scoped to the
 * caller's own Profile via a `where: { id, profileId }` update: a checkinId
 * belonging to another profile matches zero rows and comes back as a
 * "not_found" error rather than ever writing to it. Like submitCheckin, no
 * paid-plan check — check-ins are free.
 */
export async function annotateCheckin(
	checkinId: string,
	{ note, tags }: AnnotateCheckinInput,
): Promise<AnnotateCheckinResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (!isValidTagList(tags)) {
		return { ok: false, error: "invalid_tag" };
	}

	const profileId = await resolveProfileId(session.user.id);

	const data: { note?: string | null; tags?: CheckinTag[] } = {};
	if (note !== undefined) {
		const trimmed = note.trim();
		data.note = trimmed.length > 0 ? trimmed : null;
	}
	if (tags !== undefined) {
		data.tags = tags;
	}

	const updated = await prisma.moodCheckin.updateMany({
		where: { id: checkinId, profileId },
		data,
	});

	if (updated.count === 0) {
		return { ok: false, error: "not_found" };
	}

	revalidatePath("/you");
	// This action doesn't know which prompt (if any) led to this checkinId, so
	// revalidate the whole dynamic template rather than one promptId's path —
	// the "page" type tells Next this pattern covers every /you/checkin/*
	// route rather than the literal string.
	revalidatePath("/you/checkin/[promptId]", "page");
	return { ok: true };
}
