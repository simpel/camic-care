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
import { getTechniqueImagesBySlug } from "@repo/db/queries";
import { AreaMarkdown } from "@/src/features/areas/area-markdown";
import { TechniqueMiniCard } from "@/src/features/techniques/technique-mini-card";

async function getArea(slug: string) {
  return prisma.area.findUnique({
    where: { slug },
    include: {
      techniques: {
        // Name as a tiebreaker: on a freshly seeded database every
        // `usageCount` is 0, so without this the order is whatever Postgres
        // returns and can change between requests.
        orderBy: [{ usageCount: "desc" }, { name: "asc" }],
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
  const [area, techniqueImagesBySlug] = await Promise.all([getArea(slug), getTechniqueImagesBySlug()]);

  if (!area) {
    notFound();
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: area.name,
    description: area.description,
    url: `${baseUrl}/areas/${area.slug}`,
    about: {
      "@type": "ItemList",
      itemListElement: area.techniques.map((technique, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: technique.name,
        url: `${baseUrl}/library/techniques/${technique.slug}`,
      })),
    },
  };

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Seed/admin-authored content only (lib/require-admin.ts's CMS gate),
        // not public input — `<` is still escaped so a stray "</script>"
        // can't break out of the tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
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
                render={<Link href="/library/techniques" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Techniques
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
          <PageIntro.Title>{area.name}</PageIntro.Title>
          <PageIntro.Description>{area.description}</PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      {/* `AreaMarkdown` carries its own `prose` measure — this only supplies
          the page's horizontal padding and bottom spacing. */}
      <div className="w-full px-4 pb-16">
        <AreaMarkdown content={area.heroBody} techniques={area.techniques} />
      </div>

      {area.techniques.length > 0 && (
        <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 pb-16">
          <section id="techniques" className="flex flex-col gap-6">
            <Heading as="h2">All techniques for {area.name.toLowerCase()}</Heading>

            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {area.techniques.map((technique) => (
                <TechniqueMiniCard
                  key={technique.id}
                  technique={technique}
                  image={techniqueImagesBySlug.get(technique.slug)}
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
