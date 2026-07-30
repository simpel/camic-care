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

export const metadata: Metadata = {
  title: "Admin: Categories",
};

export default async function AdminCategoriesPage() {
  const categories = await prisma.category.findMany({
    include: { _count: { select: { techniques: true } } },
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
                <BreadcrumbPage className="text-accent-foreground">Categories</BreadcrumbPage>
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
            <PageHeader.Title>Categories</PageHeader.Title>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-16">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Techniques</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="font-medium">{category.name}</TableCell>
                <TableCell className="max-w-md text-muted-foreground">
                  {category.description}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {category._count.techniques}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
