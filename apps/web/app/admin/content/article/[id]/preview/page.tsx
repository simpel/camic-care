import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getArticleImage } from "@repo/db/queries";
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

export const metadata: Metadata = privatePageMetadata({ title: "Preview article" });

export default async function ArticlePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const article = await prisma.article.findUnique({ where: { id } });
  if (!article) {
    notFound();
  }

  const image = await getArticleImage(article.slug);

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
                render={<Link href={`/admin/content/article/${article.id}`} />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                {article.title}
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
          <PageIntro.Eyebrow>Preview · Article</PageIntro.Eyebrow>
          <PageIntro.Title>{article.title}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-8 px-4 pb-16">
        <Section>
          <Section.Heading>Card</Section.Heading>
          <Section.Intro>How this article reads on the /learn index.</Section.Intro>
          <Section.Content>
            <div className="flex max-w-md flex-col gap-3">
              {image && (
                <div className="relative aspect-video w-full overflow-hidden rounded-lg border">
                  <Image
                    src={`${image.url}?v=${image.updatedAt.getTime()}`}
                    alt={article.title}
                    fill
                    sizes="(max-width: 640px) 100vw, 448px"
                    className="object-cover"
                  />
                </div>
              )}
              <span className="font-heading text-xs font-normal text-muted-foreground">
                {article.category} · {article.readMinutes} min read
              </span>
              <h3 className="text-lg leading-snug font-medium">{article.title}</h3>
              <p className="text-sm text-muted-foreground">{article.hook}</p>
              <p className="text-sm text-muted-foreground">{article.tagline}</p>
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Generated image</Section.Heading>
          <Section.Content>
            {image ? (
              <div className="max-w-sm">
                <HeroImageThumbnail title={article.title} row={image} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No image generated yet.</p>
            )}
          </Section.Content>
        </Section>

        <Link
          href={`/library/articles/${article.slug}`}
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
