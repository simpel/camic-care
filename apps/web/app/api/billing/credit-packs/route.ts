import { NextResponse } from "next/server";
import { prisma } from "@repo/db";

/**
 * The active `CreditPack` catalog — powers `BuyCreditsButton`'s dialog.
 * Mirrors `/api/billing/tiers`'s shape, but with no "current pack" concept:
 * a top-up isn't a subscription state, so there's nothing to compare against.
 */
export async function GET() {
	const packs = await prisma.creditPack.findMany({
		where: { active: true },
		orderBy: { unitAmountCents: "asc" },
		select: { id: true, name: true, unitAmountCents: true, credits: true },
	});

	return NextResponse.json({ packs });
}
