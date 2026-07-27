"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { isValidOverageCapCents } from "@repo/billing/plans";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";

export type SetOverageResult = { ok: true } | { ok: false; error: string };

/**
 * Sets whether usage beyond the included allowance may bill, and — when it
 * may — the subscriber's own limit on how much extra they'll be charged in a
 * period.
 *
 * The two move together on purpose. Turning extra usage on without a limit
 * authorizes an unbounded charge, so `capCents` is required whenever `optIn`
 * is true and has to be one of `OVERAGE_CAP_CHOICES_CENTS` — validated here
 * rather than trusted from the client, because this is the value that decides
 * how large an invoice may get. Turning it off clears the limit rather than
 * remembering it, so no stale authorization is left behind.
 *
 * A plain user preference as far as Stripe is concerned (the metered price
 * simply stops accruing once `canUseLlm` goes false), so this is a direct
 * Prisma write, not a Stripe API call.
 */
export async function setOverage(input: {
	optIn: boolean;
	capCents?: number | null;
}): Promise<SetOverageResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	if (input.optIn && !isValidOverageCapCents(input.capCents)) {
		return { ok: false, error: "invalid_cap" };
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
		data: {
			overageOptIn: input.optIn,
			overageCapCents: input.optIn ? (input.capCents as number) : null,
		},
	});

	revalidatePath("/you/billing");
	return { ok: true };
}
