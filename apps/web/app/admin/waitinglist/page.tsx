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
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { InviteCodesTable } from "../../../src/features/admin/invite-codes/invite-codes-table";

export const metadata: Metadata = {
  title: "Admin: Waiting list",
};

export default async function AdminWaitinglistPage() {
  const [inviteCodes, waitlistEntries] = await Promise.all([
    listInviteCodes(),
    listWaitlistEntries(),
  ]);

  return (
    <div className="flex flex-col">
      <BreadcrumbPortal>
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
              <BreadcrumbPage className="text-accent-foreground">
                Waiting list
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Waiting list</PageIntro.Title>
          <PageIntro.Description>
            Every invite is bound to one email — signup itself is rejected for anyone without an
            active code.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <Section>
          <Section.Content>
            <InviteCodesTable initialCodes={inviteCodes} initialEntries={waitlistEntries} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
