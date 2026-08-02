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
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { publicPageMetadata } from "@/lib/metadata";
import { AreaIcon } from "@/src/features/areas/area-icon";

export const metadata: Metadata = publicPageMetadata({
  title: "Areas",
  description:
    "Find the right starting point by what you're dealing with — anxiety, depression, stress, and more — each with the techniques Camic Health offers for it.",
  path: "/areas",
});

export default async function AreasPage() {
  const areas = await prisma.area.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { techniques: true } } },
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
              <BreadcrumbPage className="text-accent-foreground">
                Areas
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Title>Start with what you're dealing with</PageIntro.Title>
          <PageIntro.Description>
            Every area below covers what it looks like and which techniques
            Camic Health offers for it.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 py-16">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {areas.map((area) => (
            <Link
              key={area.id}
              href={`/areas/${area.slug}`}
              className="group flex flex-col gap-3 border-2 border-border bg-secondary p-6 shadow-[3px_3px_0px_rgba(0,0,0,0.1)] transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <AreaIcon name={area.icon} className="size-6" />
              <h2 className="text-xl font-medium text-balance group-hover:underline">
                {area.name}
              </h2>
              <p className="text-base text-muted-foreground text-balance group-hover:text-accent-foreground/80">
                {area.description}
              </p>
              <span className="text-xs text-muted-foreground group-hover:text-accent-foreground/70">
                {area._count.techniques}{" "}
                {area._count.techniques === 1 ? "technique" : "techniques"}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
