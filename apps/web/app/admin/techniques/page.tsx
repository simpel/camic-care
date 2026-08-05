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
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { ReseedButton } from "../../../src/features/admin/techniques/reseed-button";

export const metadata: Metadata = {
  title: "Admin: Techniques",
};

export default async function AdminTechniquesPage() {
  const techniques = await prisma.technique.findMany({
    include: { school: true, area: true },
    orderBy: { name: "asc" },
  });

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
                Techniques
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Techniques</PageIntro.Title>
          <ReseedButton />
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <Section>
          <Section.Heading>Techniques</Section.Heading>
          <Section.Content>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>School</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead className="text-right">Uses</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {techniques.map((technique) => (
                  <TableRow key={technique.id}>
                    <TableCell>
                      <Link
                        href={`/techniques/${technique.slug}/edit`}
                        className="font-medium hover:underline"
                      >
                        {technique.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {technique.school.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {technique.area.name}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {technique.usageCount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
