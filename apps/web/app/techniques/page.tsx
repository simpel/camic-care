import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import Link from "next/link";
import type { Metadata } from "next";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Heading } from "@repo/ui/components/heading";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { HeaderNav } from "../../src/components/header-nav";
import { FeaturedTechniqueCard } from "../../src/features/techniques/featured-technique-card";
import { TechniqueMiniCard } from "../../src/features/techniques/technique-mini-card";

export const metadata: Metadata = publicPageMetadata({
  title: "Techniques",
  description:
    "Browse every therapeutic technique in Camic Health's library — evidence-based methods from CBT, ACT, DBT and beyond, each with when it helps most.",
  path: "/techniques",
});

const FEATURED_COUNT = 3;

export default async function TechniquesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const techniques = await prisma.technique.findMany({
    include: { school: true, category: true },
    orderBy: { name: "asc" },
  });

  const featured = [...techniques]
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, FEATURED_COUNT);
  const featuredIds = new Set(featured.map((technique) => technique.id));
  const rest = techniques.filter((technique) => !featuredIds.has(technique.id));

  return (
    <div className="flex flex-col">
      <PageHeader>
        <PageHeader.Breadcrumb>
          <PageHeader.Brand>
            <Link href="/"><WordMark>{APP_NAME}</WordMark></Link>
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
                <BreadcrumbPage className="text-accent-foreground">
                  Techniques
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <PageHeader.BreadcrumbActions>
            <HeaderNav loggedIn={!!session} />
          </PageHeader.BreadcrumbActions>
        </PageHeader.Breadcrumb>

        <PageHeader.Body>
          <PageHeader.Main>
            <PageHeader.Title>A technique for every moment</PageHeader.Title>
            <PageHeader.Description>
              A library of evidence-based techniques from CBT, ACT, DBT and
              beyond &mdash; each one guides a real conversation, not just a
              worksheet.
            </PageHeader.Description>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
        {featured.length > 0 && (
          <section className="flex flex-col gap-6">
            <Heading>Most used</Heading>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {featured.map((technique) => (
                <FeaturedTechniqueCard
                  key={technique.id}
                  technique={technique}
                />
              ))}
            </div>
          </section>
        )}

        {rest.length > 0 && (
          <section className="flex flex-col gap-6">
            <Heading>All techniques</Heading>
            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {rest.map((technique) => (
                <TechniqueMiniCard key={technique.id} technique={technique} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
