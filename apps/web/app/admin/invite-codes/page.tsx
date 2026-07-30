import { APP_NAME } from "@/lib/app-name";
import Link from "next/link";
import type { Metadata } from "next";
import { listInviteCodes, listWaitlistEntries } from "@repo/db/queries";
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
import { HeaderNav } from "../../../src/components/header-nav";
import { InviteCodesTable } from "../../../src/features/admin/invite-codes/invite-codes-table";
import { WaitlistTable } from "../../../src/features/admin/invite-codes/waitlist-table";

export const metadata: Metadata = {
  title: "Admin: Invite codes",
};

export default async function AdminInviteCodesPage() {
  const [inviteCodes, waitlistEntries] = await Promise.all([
    listInviteCodes(),
    listWaitlistEntries(),
  ]);

  return (
    <div className="flex flex-col">
      <PageHeader>
        <PageHeader.Breadcrumb>
          <PageHeader.Brand>
            <Link href="/admin">
              <WordMark>{APP_NAME}</WordMark>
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
                <BreadcrumbPage className="text-accent-foreground">Invite codes</BreadcrumbPage>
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
            <PageHeader.Title>Invite codes</PageHeader.Title>
            <PageHeader.Description>
              The site is gated behind /waitlist until a visitor redeems a code.
            </PageHeader.Description>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
        <InviteCodesTable initialCodes={inviteCodes} />
        <WaitlistTable initialEntries={waitlistEntries} />
      </div>
    </div>
  );
}
