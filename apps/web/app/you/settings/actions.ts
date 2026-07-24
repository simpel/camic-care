"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { REPORT_CADENCES, type ReportCadence } from "./cadence";
import { REMINDER_CADENCES, type CheckinReminderSetting } from "./reminder";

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

	revalidatePath("/you/settings");
	return { ok: true };
}

export type SetCheckinReminderResult = { ok: true } | { ok: false; error: string };

/**
 * Upserts the signed-in user's CheckinReminderPreference (enabled + cadence).
 * Like setReportCadence, it has *no* paid-plan check: a free user may set the
 * preference, it just sits inert until they subscribe — the cron
 * (apps/web/app/api/cron/checkin-reminders/route.ts) is the sole place that
 * gates sends on an active/trialing/past_due subscription.
 */
export async function setCheckinReminderPreference(
	setting: CheckinReminderSetting,
): Promise<SetCheckinReminderResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (typeof setting.enabled !== "boolean" || !REMINDER_CADENCES.includes(setting.cadence)) {
		return { ok: false, error: "invalid_setting" };
	}

	const profileId = await resolveProfileId(session.user.id);
	await prisma.checkinReminderPreference.upsert({
		where: { profileId },
		create: { profileId, enabled: setting.enabled, cadence: setting.cadence },
		update: { enabled: setting.enabled, cadence: setting.cadence },
	});

	revalidatePath("/you/settings");
	return { ok: true };
}

export type SetWeeklyCheckinEmailEnabledResult = { ok: true } | { ok: false; error: string };

/**
 * Upserts WeeklyCheckinPreference.enabled for the signed-in user.
 * Deliberately has no paid-plan check, same as setReportCadence: a free
 * user can opt in ahead of time, the preference just sits inert until the
 * checkin-prompts cron's paid-subscription filter starts including them
 * (apps/web/app/api/cron/checkin-prompts/route.tsx).
 */
export async function setWeeklyCheckinEmailEnabled(
	enabled: boolean,
): Promise<SetWeeklyCheckinEmailEnabledResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	const profileId = await resolveProfileId(session.user.id);
	await prisma.weeklyCheckinPreference.upsert({
		where: { profileId },
		create: { profileId, enabled },
		update: { enabled },
	});

	revalidatePath("/you/settings");
	return { ok: true };
}
