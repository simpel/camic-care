import { z } from "zod";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { grantAdminAdjustment, CREDIT_SUBUNITS } from "@repo/billing";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Admin manual credit grant/adjustment — the "hand out credits" counterpart
 * to `free-paid-tier/route.ts`'s subscription comp. Signed: a negative
 * `credits` corrects an over-grant. Writes a `CreditTransaction` row with
 * `type: "adjustment"` (reserved for exactly this since the credits
 * migration — see `grantAdminAdjustment` in `packages/billing/src/topup.ts`),
 * `note` prefixed with the acting admin's email for auditability.
 */

const bodySchema = z.object({
  credits: z.number().int(),
  note: z.string().max(500).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const adminSession = await requireAdmin();
    const { userId } = await params;

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: "invalid_body" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    const profileId = await resolveProfileId(userId);
    const milliCredits = parsed.data.credits * CREDIT_SUBUNITS;
    const note = `admin:${adminSession.user.email}${parsed.data.note ? `: ${parsed.data.note}` : ""}`;

    const { milliBalanceAfter } = await grantAdminAdjustment({ profileId, milliCredits, note });

    return Response.json({
      success: true,
      creditsBalance: Math.floor(milliBalanceAfter / CREDIT_SUBUNITS),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error granting admin credits:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
