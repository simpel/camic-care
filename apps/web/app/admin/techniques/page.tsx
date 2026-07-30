import { APP_NAME } from "@/lib/app-name";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { HeaderNav } from "../../../src/components/header-nav";
import { ReseedButton } from "../../../src/features/admin/techniques/reseed-button";

export const metadata: Metadata = {
  title: "Admin: Techniques",
};

export default async function AdminTechniquesPage() {
  const techniques = await prisma.technique.findMany({
    include: { school: true, category: true },
    orderBy: { name: "asc" },
  });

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
                <BreadcrumbPage className="text-accent-foreground">Techniques</BreadcrumbPage>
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
            <PageHeader.Title>Techniques</PageHeader.Title>
            <ReseedButton />
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-16">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>School</TableHead>
              <TableHead>Category</TableHead>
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
                <TableCell className="text-muted-foreground">{technique.school.name}</TableCell>
                <TableCell className="text-muted-foreground">
                  {technique.category.name}
                </TableCell>
                <TableCell className="text-right tabular-nums">{technique.usageCount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
