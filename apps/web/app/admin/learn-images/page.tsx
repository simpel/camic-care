import Link from "next/link";
import type { Metadata } from "next";
import { getArticleImagesBySlug } from "@repo/db/queries";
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
import { ARTICLES } from "@/lib/learn";
import { LearnImageGeneratorForm } from "@/src/features/admin/learn-images/generator-form";
import { ArticleImageGallery } from "@/src/features/admin/learn-images/image-gallery";

export const metadata: Metadata = {
  title: "Admin: Learn Images",
};

export default async function AdminLearnImagesPage() {
  const imagesBySlug = await getArticleImagesBySlug();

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
              <BreadcrumbPage className="text-accent-foreground">Learn Images</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Learn Images</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-10 px-4 pb-16">
        <Section>
          <Section.Heading>Generate</Section.Heading>
          <Section.Content>
            <LearnImageGeneratorForm articles={ARTICLES} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Generated so far</Section.Heading>
          <Section.Content>
            <ArticleImageGallery articles={ARTICLES} imagesBySlug={imagesBySlug} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
