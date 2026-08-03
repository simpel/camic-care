import { APP_NAME } from "@/lib/app-name";
import { cache } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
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
import { auth } from "@/lib/auth";
import { TechniqueCta } from "../../../src/features/techniques/technique-cta";

// Shared between generateMetadata and the page body so a request only ever
// does the lookup once (React dedupes calls with identical arguments within
// a single render).
const getTechnique = cache(async (slug: string) => {
  return prisma.technique.findUnique({
    where: { slug },
    include: {
      area: true,
      variables: { orderBy: { order: "asc" } },
    },
  });
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const technique = await getTechnique(slug);
  if (!technique) return {};

  return publicPageMetadata({
    title: technique.name,
    description: technique.tagline ?? technique.description,
    path: `/techniques/${technique.slug}`,
  });
}

export default async function TechniqueDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const [technique, session] = await Promise.all([
    getTechnique(slug),
    auth.api.getSession({ headers: await headers() }),
  ]);

  if (!technique) {
    notFound();
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name: technique.name,
    description: technique.description,
    inDefinedTermSet: {
      "@type": "DefinedTermSet",
      name: `${APP_NAME} techniques`,
      url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/techniques`,
    },
  };

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Admin-authored content (see the CMS gate in lib/require-admin.ts),
        // not public input — `<` is still escaped so a stray "</script>" in
        // a description can't break out of the tag.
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
                render={<Link href="/techniques" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Techniques
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">
                {technique.name}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>
            <Link
              href={`/areas/${technique.area.slug}`}
              className="hover:underline"
            >
              {technique.area.name}
            </Link>
          </PageIntro.Eyebrow>
          <PageIntro.Title>{technique.name}</PageIntro.Title>
          <PageIntro.Description>
            {technique.tagline ?? technique.description}
          </PageIntro.Description>
          <TechniqueCta techniqueSlug={technique.slug} loggedIn={Boolean(session)} />
        </PageIntro.Main>

        {technique.triggerExamples.length > 0 && (
          <PageIntro.Aside>
            <ul className="flex flex-col gap-3">
              {technique.triggerExamples.map((example) => (
                <li
                  key={example}
                  className="text-lg text-muted-foreground italic"
                >
                  &ldquo;{example}&rdquo;
                </li>
              ))}
            </ul>
          </PageIntro.Aside>
        )}
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 pb-16">
        {technique.indications && (
          <section className="flex flex-col gap-4">
            <Heading>When it helps most</Heading>
            <p className="text-lg leading-relaxed text-muted-foreground">
              {technique.indications}
            </p>
          </section>
        )}
      </div>

      {(technique.benefitSummary || technique.variables.length > 0) && (
        <div className="mx-auto flex container-standard flex-col gap-8 bg-accent/20 px-4 py-16 md:flex-row md:gap-16">
          {technique.benefitSummary && (
            <section className="flex flex-1 flex-col gap-4">
              <Heading>Why it works</Heading>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {technique.benefitSummary}
              </p>
            </section>
          )}

          {technique.variables.length > 0 && (
            <div className="w-full shrink-0 self-start border-2 border-border bg-secondary p-6 pt-10 shadow-sm md:w-96">
              <h2 className="-mt-10 -ml-2 mb-4 inline-block border-2 border-primary-foreground/30 bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm">
                What you&rsquo;ll bring
              </h2>
              <ol>
                {technique.variables.map((variable, index) => (
                  <li key={variable.id} className="mb-4 last:mb-0">
                    <span className="font-mono text-sm text-primary">
                      {String(index + 1).padStart(2, "0")}{" "}
                    </span>
                    <span className="font-medium">{variable.label}</span>{" "}
                    <span className="text-muted-foreground">
                      {variable.placeholder ?? variable.description}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 pb-16">
        {technique.bestForSummary && (
          <section className="flex flex-col gap-4">
            <Heading>Good for</Heading>
            <p className="text-lg leading-relaxed text-muted-foreground">
              {technique.bestForSummary}
            </p>
          </section>
        )}

        {technique.safetyNote && (
          <section className="flex flex-col gap-4">
            <Heading>Not the right fit if&hellip;</Heading>
            <p className="text-lg leading-relaxed text-muted-foreground">
              {technique.safetyNote}
            </p>
            {technique.contraindications && (
              <p className="text-lg leading-relaxed text-muted-foreground">
                {technique.contraindications}
              </p>
            )}
          </section>
        )}

        {technique.evidenceSource && (
          <section className="flex flex-col gap-3 border-t-2 border-border pt-8">
            <Heading>Sources</Heading>
            <p className="font-mono text-sm leading-relaxed text-muted-foreground">
              {technique.evidenceSource}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
