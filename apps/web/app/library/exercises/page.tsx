import { headers } from "next/headers";
import { redirect } from "next/navigation";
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
import { Section } from "@repo/ui/components/section";
import { publicPageMetadata } from "@/lib/metadata";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { listAllExercises } from "@repo/db/queries";

export const metadata: Metadata = publicPageMetadata({
  title: "Exercises",
  description:
    "Interactive tools to practice in the moment — grounding, breathing, thought records and more, each one a widget you work through step by step.",
  path: "/library/exercises",
});

export default async function ExercisesPage() {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }

  const exercises = await listAllExercises();

  const categories = new Map<string, typeof exercises>();
  for (const exercise of exercises) {
    const list = categories.get(exercise.category);
    if (list) {
      list.push(exercise);
    } else {
      categories.set(exercise.category, [exercise]);
    }
  }
  const categoryGroups = [...categories.entries()].sort((a, b) => a[0].localeCompare(b[0]));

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
                render={<Link href="/library" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Library
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">Exercises</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Title>Interactive exercises</PageIntro.Title>
          <PageIntro.Description>
            {exercises.length} tools to practice right now — grounding,
            breathing, thought records and more — each one a step-by-step
            widget instead of a worksheet.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col px-4 py-16">
        {categoryGroups.map(([category, categoryExercises]) => (
          <Section key={category}>
            <Section.Heading>{category}</Section.Heading>
            <Section.Content className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {categoryExercises.map((exercise) => (
                <Link
                  key={exercise.id}
                  href={`/library/exercises/${exercise.slug}`}
                  className="group flex flex-col gap-2 rounded-[min(var(--radius-2xl),16px)] border border-border p-6 hover:bg-accent/20"
                >
                  <h3 className="text-lg font-medium text-foreground underline-offset-4 group-hover:underline">
                    {exercise.name}
                  </h3>
                  <p className="text-sm text-muted-foreground text-balance">
                    {exercise.description}
                  </p>
                </Link>
              ))}
            </Section.Content>
          </Section>
        ))}
      </div>
    </div>
  );
}
