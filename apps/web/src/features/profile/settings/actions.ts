"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { REPORT_CADENCES, type ReportCadence } from "./cadence";
import { CHECKIN_EMAIL_CADENCES, type CheckinEmailSetting } from "./checkin-email";

export type SetReportCadenceResult = { ok: true } | { ok: false; error: string };

/**
 * Upserts ReportPreference.cadence for the signed-in user. Deliberately
 * has no paid-plan check: a free user is allowed to set a preference even
 * though the cron route (apps/web/app/api/cron/reports/route.ts) only
 * ever sends to users with an active/trialing/past_due Subscription — the
 * preference just sits inert until they subscribe, same as any other
 * account setting.
 */
export async function setReportCadence(cadence: ReportCadence): Promise<SetReportCadenceResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (!REPORT_CADENCES.includes(cadence)) {
		return { ok: false, error: "invalid_cadence" };
	}

	const profileId = await resolveProfileId(session.user.id);
	await prisma.reportPreference.upsert({
		where: { profileId },
		create: { profileId, cadence },
		update: { cadence },
	});

	revalidatePath("/profile/settings");
	return { ok: true };
}

export type SetCheckinEmailPreferenceResult = { ok: true } | { ok: false; error: string };

/**
 * Upserts the signed-in user's CheckinEmailPreference (enabled + cadence).
 * Deliberately has no paid-plan check, same as setReportCadence: a free
 * user can opt in ahead of time, the preference just sits inert until the
 * checkin-prompts cron's paid-subscription filter starts including them
 * (apps/web/app/api/cron/checkin-prompts/route.tsx).
 */
export async function setCheckinEmailPreference(
	setting: CheckinEmailSetting,
): Promise<SetCheckinEmailPreferenceResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (typeof setting.enabled !== "boolean" || !CHECKIN_EMAIL_CADENCES.includes(setting.cadence)) {
		return { ok: false, error: "invalid_setting" };
	}

	const profileId = await resolveProfileId(session.user.id);
	await prisma.checkinEmailPreference.upsert({
		where: { profileId },
		create: { profileId, enabled: setting.enabled, cadence: setting.cadence },
		update: { enabled: setting.enabled, cadence: setting.cadence },
	});

	revalidatePath("/profile/settings");
	return { ok: true };
}

export type SetSessionInviteEnabledResult = { ok: true } | { ok: false; error: string };

/**
 * Upserts the signed-in user's SessionInvitePreference.enabled. Deliberately
 * has no paid-plan check, same as the other preference setters here: a free
 * user can opt in ahead of time, the preference just sits inert until the
 * session-invites cron's paid-subscription filter starts including them
 * (apps/web/app/api/cron/session-invites/route.tsx). No cadence to
 * validate here (unlike report/check-in preferences) — this is a plain
 * on/off switch, since the pattern detector (not a schedule) decides
 * whether an invite ever fires.
 */
export async function setSessionInviteEnabled(enabled: boolean): Promise<SetSessionInviteEnabledResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (typeof enabled !== "boolean") {
		return { ok: false, error: "invalid_setting" };
	}

	const profileId = await resolveProfileId(session.user.id);
	await prisma.sessionInvitePreference.upsert({
		where: { profileId },
		create: { profileId, enabled },
		update: { enabled },
	});

	revalidatePath("/profile/settings");
	return { ok: true };
}

