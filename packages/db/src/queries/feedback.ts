import { prisma } from "../index";

export async function createFeedback(
  profileId: string | null,
  content: string,
  url: string | null,
  userAgent: string | null,
  screenSize: string | null
) {
  return prisma.feedback.create({
    data: {
      profileId,
      content,
      url,
      userAgent,
      screenSize,
    },
  });
}

export async function getFeedbacks() {
  return prisma.feedback.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      profile: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });
}
