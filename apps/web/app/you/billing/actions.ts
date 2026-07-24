"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";

export type SetOverageOptInResult = { ok: true } | { ok: false; error: string };

/**
 * Toggles BillingAccount.overageOptIn for the signed-in user. This is a
 * plain user preference (not something Stripe needs to know about ahead of
 * time — the metered price just stops accruing usage once entitlements.
 * canUseLlm goes false), so it's a direct Prisma write rather than a Stripe
 * API call.
 */
export async function setOverageOptIn(optIn: boolean): Promise<SetOverageOptInResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	const profileId = await resolveProfileId(session.user.id);

	const billingAccount = await prisma.billingAccount.findUnique({
		where: { profileId },
	});
	if (!billingAccount) {
		return { ok: false, error: "no_billing_account" };
	}

	await prisma.billingAccount.update({
		where: { profileId },
		data: { overageOptIn: optIn },
	});

	revalidatePath("/you/billing");
	return { ok: true };
}
