import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { CREDIT_SUBUNITS } from "@repo/billing";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not available in production" }, { status: 404 });
  }

  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user?.id) {
    return NextResponse.json({ credits: 0, maxCredits: 0 });
  }

  const profileId = await resolveProfileId(session.user.id);

  const billingAccount = await prisma.billingAccount.findUnique({
    where: { profileId },
    include: { profile: { include: { subscription: { include: { tier: true } } } } },
  });

  // Display boundary: floor the raw millicredit balance down to whole
  // credits, same as `getEntitlements` — this dev-only route reads the
  // BillingAccount row directly rather than through that helper (it also
  // needs the tier's max), so the conversion has to happen here too.
  const credits = Math.floor((billingAccount?.creditMilliBalance ?? 0) / CREDIT_SUBUNITS);
  const maxCredits = billingAccount?.profile.subscription?.tier.credits ?? 0;

  return NextResponse.json({ credits, maxCredits });
}
