import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getArticles, getArticleImagesBySlug, getTechniqueImagesBySlug } from "@repo/db/queries";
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
import { ContentTable, type ContentRow } from "@/src/features/admin/content/content-table";

export const metadata: Metadata = {
  title: "Admin: Content",
};

export default async function AdminContentPage() {
  const [articles, techniques, articleImagesBySlug, techniqueImagesBySlug] = await Promise.all([
    getArticles(),
    prisma.technique.findMany({ include: { area: true }, orderBy: { name: "asc" } }),
    getArticleImagesBySlug(),
    getTechniqueImagesBySlug(),
  ]);

  const rows: ContentRow[] = [
    ...articles.map(
      (article): ContentRow => ({
        id: article.id,
        type: "article",
        title: article.title,
        subtitle: article.category,
        editHref: `/admin/content/article/${article.id}`,
        previewHref: `/admin/content/article/${article.id}/preview`,
        image: articleImagesBySlug.get(article.slug) ?? null,
      }),
    ),
    ...techniques.map(
      (technique): ContentRow => ({
        id: technique.id,
        type: "technique",
        title: technique.name,
        subtitle: technique.area.name,
        editHref: `/admin/content/technique/${technique.id}`,
        previewHref: `/admin/content/technique/${technique.id}/preview`,
        image: techniqueImagesBySlug.get(technique.slug) ?? null,
      }),
    ),
  ].sort((a, b) => a.title.localeCompare(b.title));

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
              <BreadcrumbPage className="text-accent-foreground">Content</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Content</PageIntro.Title>

        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <Section>
          <Section.Content>
            <ContentTable rows={rows} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
