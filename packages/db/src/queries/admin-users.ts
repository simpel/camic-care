import { prisma } from "../index";

export async function suspendUser({
  userId,
  banned,
  banReason = null,
}: {
  userId: string;
  banned: boolean;
  banReason?: string | null;
}) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      banned,
      banReason: banned ? banReason : null,
      banExpires: null,
    },
    select: {
      id: true,
      email: true,
      banned: true,
      banReason: true,
    },
  });

  if (banned) {
    // Revoke all active sessions immediately
    await prisma.session.deleteMany({
      where: { userId },
    });
  }

  return user;
}

export async function deleteUser({ userId }: { userId: string }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, profileId: true },
  });

  if (!user) {
    throw new Error("User not found");
  }

  // Deleting Profile cascade-deletes User and all profile-owned data
  await prisma.profile.delete({
    where: { id: user.profileId },
  });

  return { id: user.id, email: user.email };
}
