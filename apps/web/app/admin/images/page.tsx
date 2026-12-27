import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getArticles, getArticleImagesBySlug, getTechniqueImagesBySlug } from "@repo/db/queries";
import { costForGatewayModel } from "@repo/ai/admin-image";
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
import { StatTile } from "@repo/ui/components/stat-tile";
import { BulkGeneratePanel } from "@/src/features/admin/images/bulk-generate-panel";
import { ImageGallery } from "@/src/features/admin/images/image-gallery";
import type { ContentRecord, GalleryImage } from "@/src/features/admin/images/types";

export const metadata: Metadata = {
  title: "Admin: Images",
};

export default async function AdminImagesPage() {
  const [articles, techniques, articleImagesBySlug, techniqueImagesBySlug] = await Promise.all([
    getArticles(),
    prisma.technique.findMany({ include: { area: true }, orderBy: { name: "asc" } }),
    getArticleImagesBySlug(),
    getTechniqueImagesBySlug(),
  ]);

  const records: ContentRecord[] = [
    ...articles.map(
      (article): ContentRecord => ({
        id: article.id,
        kind: "article",
        title: article.title,
        subtitle: article.category,
        slug: article.slug,
        prompt: article.imagePrompt,
        image: articleImagesBySlug.get(article.slug) ?? null,
      }),
    ),
    ...techniques.map(
      (technique): ContentRecord => ({
        id: technique.id,
        kind: "technique",
        title: technique.name,
        subtitle: technique.area.name,
        slug: technique.slug,
        prompt: technique.imagePrompt,
        image: techniqueImagesBySlug.get(technique.slug) ?? null,
      }),
    ),
  ].sort((a, b) => a.title.localeCompare(b.title));

  const galleryImages: GalleryImage[] = records
    .filter((record) => record.image)
    .map(
      (record): GalleryImage => ({
        ...record.image!,
        kind: record.kind,
        title: record.title,
        costUsd: costForGatewayModel(record.image!.model),
      }),
    )
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  const totalImages = galleryImages.length;
  const totalCost = galleryImages.reduce((sum, image) => sum + (image.costUsd ?? 0), 0);
  const missingImages = records.length - totalImages;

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
              <BreadcrumbPage className="text-accent-foreground">Images</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Images</PageIntro.Title>
          <PageIntro.Description>
            Every AI-generated image for /learn articles and techniques — one per record, used
            everywhere it appears — and bulk generation across any subset, or all of them, in one go.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
        <Section>
          <Section.Heading>Overview</Section.Heading>
          <Section.Content>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              <StatTile label="Generated images" value={totalImages} />
              <StatTile label="Missing images" value={missingImages} />
              <StatTile label="Total spend" value={`$${totalCost.toFixed(2)}`} />
              <StatTile label="Articles + techniques" value={records.length} />
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Generate</Section.Heading>
          <Section.Intro>
            Select any subset — or all — of the articles and techniques below, pick a model, then
            generate in one batch. A record with no prompt set is skipped, not failed.
          </Section.Intro>
          <Section.Content>
            <BulkGeneratePanel records={records} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Gallery</Section.Heading>
          <Section.Content>
            <ImageGallery images={galleryImages} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
