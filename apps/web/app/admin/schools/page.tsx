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

export const metadata: Metadata = {
  title: "Admin: Schools",
};

export default async function AdminSchoolsPage() {
  const schools = await prisma.school.findMany({
    include: { _count: { select: { techniques: true } } },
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
                Schools
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Schools</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <Section>
          <Section.Heading>Schools</Section.Heading>
          <Section.Content>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Techniques</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schools.map((school) => (
                  <TableRow key={school.id}>
                    <TableCell className="font-medium">{school.name}</TableCell>
                    <TableCell className="max-w-md text-muted-foreground">
                      {school.description}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {school._count.techniques}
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
