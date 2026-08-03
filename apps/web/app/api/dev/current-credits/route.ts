import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";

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

  const credits = billingAccount?.creditsBalance ?? 0;
  const maxCredits = billingAccount?.profile.subscription?.tier.credits ?? 0;

  return NextResponse.json({ credits, maxCredits });
}
