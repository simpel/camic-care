import Link from "next/link";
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
import { ArticleEditForm } from "@/src/features/admin/articles/article-edit-form";

export const metadata: Metadata = privatePageMetadata({ title: "Edit article" });

export default async function ArticleContentEditPage({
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
              <BreadcrumbPage className="text-accent-foreground">{article.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin · Article</PageIntro.Eyebrow>
          <PageIntro.Title>{article.title}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
        <ArticleEditForm article={article} image={image} />
      </div>
    </div>
  );
}
