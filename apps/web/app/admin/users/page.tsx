import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { HeaderNav } from "../../header-nav";
import { UsersTable } from "./users-table";

export const metadata: Metadata = {
  title: "Admin: Users",
};

export default async function AdminUsersPage() {
  const [session, users] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    prisma.user.findMany({
      // techniqueUsages and freePaidTier live on the user's Profile now, so
      // reach them through the relation and flatten back to the shape the
      // table expects.
      include: {
        profile: {
          select: {
            _count: { select: { techniqueUsages: true } },
            freePaidTier: { select: { id: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const usersWithFreePaidTier = users.map((user) => ({
    ...user,
    _count: { techniqueUsages: user.profile._count.techniqueUsages },
    freePaidTier: !!user.profile.freePaidTier,
  }));

  return (
    <div className="flex flex-col">
      <PageHeader>
        <PageHeader.Breadcrumb>
          <PageHeader.Brand>
            <Link href="/admin">
              <WordMark>Atarasia</WordMark>
            </Link>
          </PageHeader.Brand>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink
                  render={<Link href="/" />}
                  className="text-accent-foreground/70 hover:text-accent-foreground"
                >
                  Home
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="text-accent-foreground/50" />
              <BreadcrumbItem>
                <BreadcrumbLink
                  render={<Link href="/admin" />}
                  className="text-accent-foreground/70 hover:text-accent-foreground"
                >
                  Admin
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="text-accent-foreground/50" />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-accent-foreground">Users</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <PageHeader.BreadcrumbActions>
            <HeaderNav loggedIn />
          </PageHeader.BreadcrumbActions>
        </PageHeader.Breadcrumb>

        <PageHeader.Body>
          <PageHeader.Main>
            <PageHeader.Eyebrow>Admin</PageHeader.Eyebrow>
            <PageHeader.Title>Users</PageHeader.Title>
            <PageHeader.Description>
              Right-click on a row to manage free paid tier access.
            </PageHeader.Description>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-16">
        <UsersTable
          initialUsers={usersWithFreePaidTier}
          currentUserId={session!.user.id}
        />
      </div>
    </div>
  );
}
