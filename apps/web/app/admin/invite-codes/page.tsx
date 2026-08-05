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
                Invite codes
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Invite codes</PageIntro.Title>
          <PageIntro.Description>
            The site is gated behind /waitlist until a visitor redeems a code.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <Section>
          <Section.Heading>Invite codes</Section.Heading>
          <Section.Content>
            <InviteCodesTable initialCodes={inviteCodes} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Waitlist</Section.Heading>
          <Section.Content>
            <WaitlistTable initialEntries={waitlistEntries} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
