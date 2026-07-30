import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { inviteWaitlistEntry } from "@repo/db/queries";

const DEV_WAITLIST_EMAIL = "dev-waitlist@local.test";

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not available in production" }, { status: 404 });
  }

  const entry = await prisma.waitlistEntry.upsert({
    where: { email: DEV_WAITLIST_EMAIL },
    create: { email: DEV_WAITLIST_EMAIL },
    update: {},
    include: { inviteCode: true },
  });

  if (entry.inviteCode && !entry.inviteCode.revokedAt) {
    return NextResponse.json({ email: entry.email, code: entry.inviteCode.code });
  }

  const { code, email } = await inviteWaitlistEntry(entry.id);
  return NextResponse.json({ email, code });
}
