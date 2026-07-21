"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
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

	const billingAccount = await prisma.billingAccount.findUnique({
		where: { userId: session.user.id },
	});
	if (!billingAccount) {
		return { ok: false, error: "no_billing_account" };
	}

	await prisma.billingAccount.update({
		where: { userId: session.user.id },
		data: { overageOptIn: optIn },
	});

	revalidatePath("/dashboard/billing");
	return { ok: true };
}
