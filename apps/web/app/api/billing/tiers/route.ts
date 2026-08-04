import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";

/**
 * Powers every upgrade/switch-plan dialog (see `UpgradeButton`) — the tier
 * catalog plus the caller's current tier, if any, so a dialog opened from
 * anywhere in the app (not just a page that already fetched this
 * server-side, like `/profile/billing`) can render the same picker. `null`
 * `currentTierId` covers both a signed-out visitor and a signed-in one with
 * no active subscription; `UpgradeCard` treats both the same (Checkout, not
 * switch-tier).
 */
export async function GET() {
	const session = await auth.api.getSession({ headers: await headers() });

	const [tiers, subscription] = await Promise.all([
		prisma.priceTier.findMany({
			where: { active: true },
			orderBy: { unitAmountCents: "asc" },
			select: { id: true, name: true, unitAmountCents: true, credits: true },
		}),
		session
			? prisma.subscription.findUnique({ where: { profileId: await resolveProfileId(session.user.id) } })
			: null,
	]);

	const currentTierId = subscription && subscription.status !== "canceled" ? subscription.tierId : null;

	return NextResponse.json({ tiers, currentTierId });
}
