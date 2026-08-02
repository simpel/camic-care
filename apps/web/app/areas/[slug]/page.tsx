import { prisma } from "@repo/db";
import Link from "next/link";
import { notFound } from "next/navigation";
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
import { AreaIcon } from "@/src/features/areas/area-icon";
import { FeaturedTechniqueCard } from "@/src/features/techniques/featured-technique-card";
import { TechniqueMiniCard } from "@/src/features/techniques/technique-mini-card";

async function getArea(slug: string) {
  return prisma.area.findUnique({
    where: { slug },
    include: {
      techniques: {
        orderBy: { usageCount: "desc" },
        include: { school: true, area: true },
      },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const area = await getArea(slug);
  if (!area) return {};

  return publicPageMetadata({
    title: area.name,
    description: area.description,
    path: `/areas/${area.slug}`,
  });
}

export default async function AreaDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const area = await getArea(slug);

  if (!area) {
    notFound();
  }

  const featured = area.techniques[0];
  const rest = area.techniques.slice(1);
  const heroParagraphs = area.heroBody.split("\n\n");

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
                render={<Link href="/areas" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Areas
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">
                {area.name}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow className="flex items-center gap-2">
            <AreaIcon name={area.icon} className="size-4" />
            Area
          </PageIntro.Eyebrow>
          <PageIntro.Title>{area.name}</PageIntro.Title>
          <PageIntro.Description>{area.description}</PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-16">
        {heroParagraphs.map((paragraph, index) => (
          <p
            // eslint-disable-next-line react/no-array-index-key
            key={index}
            className="text-lg leading-relaxed text-muted-foreground"
          >
            {paragraph}
          </p>
        ))}
      </div>

      {area.techniques.length > 0 && (
        <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 pb-16">
          <section className="flex flex-col gap-6">
            <Heading>Techniques for {area.name.toLowerCase()}</Heading>

            {featured && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FeaturedTechniqueCard technique={featured} />
              </div>
            )}

            {rest.length > 0 && (
              <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                {rest.map((technique) => (
                  <TechniqueMiniCard key={technique.id} technique={technique} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
