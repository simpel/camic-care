import { NextResponse } from "next/server";
import { prisma } from "@repo/db";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not available in production" }, { status: 404 });
  }

  // Fetch all dev users with their subscription/tier info
  const devUsers = await prisma.user.findMany({
    where: {
      id: {
        startsWith: "dev-seed-",
      },
    },
    include: {
      profile: {
        include: {
          subscription: {
            include: {
              tier: true,
            },
          },
        },
      },
    },
  });

  const users = devUsers.map((user) => ({
    id: user.id,
    name: user.name || "Unknown",
    email: user.email,
    isAdmin: user.role === "admin",
    tierName: user.profile.subscription?.tier.name,
  }));

  return NextResponse.json({ users });
}
