import Link from "next/link";
import Image from "next/image";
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
import { Section } from "@repo/ui/components/section";
import { HeroImageThumbnail } from "@/src/features/admin/hero-images/hero-image-thumbnail";

export const metadata: Metadata = privatePageMetadata({ title: "Preview technique" });

export default async function TechniquePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const technique = await prisma.technique.findUnique({
    where: { id },
    include: { area: true, variables: { orderBy: { order: "asc" } },
      cues: { orderBy: [{ kind: "asc" }, { createdAt: "asc" }] } },
  });
  if (!technique) {
    notFound();
  }

  const image = await getTechniqueImage(technique.slug);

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
              <BreadcrumbLink
                render={<Link href={`/admin/content/technique/${technique.id}`} />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                {technique.name}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">Preview</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Preview · Technique</PageIntro.Eyebrow>
          <PageIntro.Title>{technique.name}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full max-w-prose flex-col gap-8 px-4 pb-16">
        {image && (
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border">
            <Image
              src={`${image.url}?v=${image.updatedAt.getTime()}`}
              alt={technique.name}
              fill
              sizes="(max-width: 65ch) 100vw, 65ch"
              className="object-cover"
            />
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-sm text-muted-foreground">{technique.area.name}</span>
          <p className="text-xl text-muted-foreground">{technique.tagline ?? technique.description}</p>
        </div>

        {technique.indications && (
          <Section>
            <Section.Heading>When it helps most</Section.Heading>
            <Section.Content>
              <p className="text-muted-foreground">{technique.indications}</p>
            </Section.Content>
          </Section>
        )}

        {technique.benefitSummary && (
          <Section>
            <Section.Heading>Why it works</Section.Heading>
            <Section.Content>
              <p className="text-muted-foreground">{technique.benefitSummary}</p>
            </Section.Content>
          </Section>
        )}

        {technique.bestForSummary && (
          <Section>
            <Section.Heading>Good for</Section.Heading>
            <Section.Content>
              <p className="text-muted-foreground">{technique.bestForSummary}</p>
            </Section.Content>
          </Section>
        )}

        {technique.safetyNote && (
          <Section>
            <Section.Heading>Not the right fit if&hellip;</Section.Heading>
            <Section.Content>
              <p className="text-muted-foreground">{technique.safetyNote}</p>
            </Section.Content>
          </Section>
        )}

        <Section>
          <Section.Heading>Generated image</Section.Heading>
          <Section.Content>
            {image ? (
              <div className="max-w-sm">
                <HeroImageThumbnail title={technique.name} row={image} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No image generated yet.</p>
            )}
          </Section.Content>
        </Section>

        <Link
          href={`/library/techniques/${technique.slug}`}
          target="_blank"
          rel="noreferrer"
          className="w-fit text-sm font-medium underline underline-offset-2"
        >
          View live page →
        </Link>
      </div>
    </div>
  );
}
