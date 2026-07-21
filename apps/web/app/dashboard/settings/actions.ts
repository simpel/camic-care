"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { auth } from "@/lib/auth";

export const REPORT_CADENCES = ["weekly", "monthly", "off"] as const;
export type ReportCadence = (typeof REPORT_CADENCES)[number];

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

	await prisma.reportPreference.upsert({
		where: { userId: session.user.id },
		create: { userId: session.user.id, cadence },
		update: { cadence },
	});

	revalidatePath("/dashboard/settings");
	return { ok: true };
}
