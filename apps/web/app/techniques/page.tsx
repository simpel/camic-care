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
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { publicPageMetadata } from "@/lib/metadata";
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
  const techniques = await prisma.technique.findMany({
    include: { school: true, area: true },
    orderBy: { name: "asc" },
  });

  const featured = [...techniques]
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, FEATURED_COUNT);
  const featuredIds = new Set(featured.map((technique) => technique.id));
  const rest = techniques.filter((technique) => !featuredIds.has(technique.id));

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
              <BreadcrumbPage className="text-accent-foreground">
                Techniques
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Title>A technique for every moment</PageIntro.Title>
          <PageIntro.Description>
            A library of evidence-based techniques from CBT, ACT, DBT and beyond
            &mdash; each one guides a real conversation, not just a worksheet.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 py-16">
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
