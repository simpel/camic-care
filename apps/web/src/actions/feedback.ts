"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@repo/db";
import { createFeedback, resolveProfileId } from "@repo/db/queries";

export async function submitFeedback(
  content: string,
  clientUrl: string,
  clientUserAgent: string,
  clientScreenSize: string,
  clientDevice: string,
  category: string | null,
  rating: number | null,
  shareData: boolean
) {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  
  if (!session) {
    throw new Error("Must be logged in to submit feedback");
  }

  const profileId = await resolveProfileId(session.user.id);
  
  // Save their preference for next time
  await prisma.feedbackPreference.upsert({
    where: { profileId },
    create: { profileId, shareData },
    update: { shareData },
  });

  await prisma.feedback.create({
    data: {
      profileId,
      content,
      url: clientUrl,
      userAgent: clientUserAgent,
      device: clientDevice,
      screenSize: clientScreenSize,
      category,
      rating,
    },
  });
}
