import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getTechniqueImage } from "@repo/db/queries";
import { privatePageMetadata } from "@/lib/metadata";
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
import { TechniqueEditForm } from "@/src/features/techniques/slug/edit/technique-edit-form";

export const metadata: Metadata = privatePageMetadata({ title: "Edit technique" });

export default async function TechniqueContentEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const technique = await prisma.technique.findUnique({
    where: { id },
    include: {
      variables: { orderBy: { order: "asc" } },
      cues: { orderBy: [{ kind: "asc" }, { createdAt: "asc" }] },
      relationsFrom: {
        include: { to: { select: { id: true, slug: true, name: true } } },
        orderBy: { kind: "asc" },
      },
    },
  });
  if (!technique) {
    notFound();
  }

  const [image, relationOptions] = await Promise.all([
    getTechniqueImage(technique.slug),
    // Everything except this one — a technique can't relate to itself, and
    // offering it in the picker only invites the error the action rejects.
    prisma.technique.findMany({
      where: { id: { not: technique.id } },
      select: { slug: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const relations = technique.relationsFrom.map((relation) => ({
    toId: relation.to.id,
    toSlug: relation.to.slug,
    toName: relation.to.name,
    kind: relation.kind,
    note: relation.note,
  }));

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
                render={<Link href="/admin/content" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Content
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">{technique.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin · Technique</PageIntro.Eyebrow>
          <PageIntro.Title>{technique.name}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <TechniqueEditForm
              technique={technique}
              image={image}
              relations={relations}
              relationOptions={relationOptions}
            />
      </div>
    </div>
  );
}
