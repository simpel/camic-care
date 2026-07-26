import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getStripe } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Same rule as checkout: anonymous users have real sessions but must never
  // reach billing. Harmless today (an anonymous user can't have a
  // BillingAccount) but the two routes shouldn't disagree about the rule.
  if (session.user.isAnonymous) {
    return NextResponse.json(
      {
        error: "anonymous",
        message: "Create a real account first.",
      },
      { status: 403 },
    );
  }

  const profileId = await resolveProfileId(session.user.id);
  const billingAccount = await prisma.billingAccount.findUnique({
    where: { profileId },
  });
  if (!billingAccount) {
    return NextResponse.json({ error: "no_billing_account" }, { status: 404 });
  }

  const stripe = getStripe();
  const portalSession = await stripe.billingPortal.sessions.create({
    customer: billingAccount.stripeCustomerId,
    return_url: `${appUrl()}/you/billing`,
  });

  return NextResponse.json({ url: portalSession.url });
}
