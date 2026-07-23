import { prisma } from "@repo/db";
import { UsersTable } from "./users-table";

export default async function AdminUsersPage() {
  const users = await prisma.user.findMany({
    include: {
      _count: { select: { techniqueUsages: true } },
      freePaidTier: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const usersWithFreePaidTier = users.map((user) => ({
    ...user,
    freePaidTier: !!user.freePaidTier,
  }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Users</h1>
        <p className="text-sm text-muted-foreground">
          Right-click on a row to manage free paid tier access
        </p>
      </div>
      <UsersTable initialUsers={usersWithFreePaidTier} />
    </div>
  );
}
