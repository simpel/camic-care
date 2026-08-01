import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { createPortalSession } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

/**
 * Customer Portal session, scoped to cancel + payment method + invoice
 * history only — plan-switching is disabled in the Portal's own
 * configuration, since `/api/billing/switch-tier` already covers it with a
 * nicer in-app UI (docs/plans/credits-billing-migration.md, "Backend
 * endpoints" #3). Replaces the old unscoped `/api/stripe/portal` route.
 */
export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.isAnonymous) {
    return NextResponse.json(
      { error: "anonymous", message: "Create a real account first." },
      { status: 403 },
    );
  }

  const profileId = await resolveProfileId(session.user.id);
  const billingAccount = await prisma.billingAccount.findUnique({ where: { profileId } });
  if (!billingAccount) {
    return NextResponse.json({ error: "no_billing_account" }, { status: 404 });
  }

  const portalSession = await createPortalSession({
    stripeCustomerId: billingAccount.stripeCustomerId,
    returnUrl: `${appUrl()}/you/billing`,
  });

  return NextResponse.json({ url: portalSession.url });
}
