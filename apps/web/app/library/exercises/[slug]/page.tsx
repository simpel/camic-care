import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { ComponentType } from "react";
import type { Metadata } from "next";
import { getExerciseBySlug } from "@repo/db/queries";
import {
  BreathingPacer,
  Grounding54321Board,
  SudsDistressThermometer,
  ThoughtRecordMatrix,
  type ExerciseCardProps,
} from "@repo/ui/exercises";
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
import { requireAppAccess } from "@/lib/require-app-access";
import { PATHNAME_HEADER } from "@/lib/redirect";
import { submitExerciseAction } from "../actions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const EXERCISE_COMPONENTS: Record<string, ComponentType<ExerciseCardProps<any>>> = {
  "thought-record-matrix": ThoughtRecordMatrix,
  "grounding-54321-board": Grounding54321Board,
  "breathing-pacer": BreathingPacer,
  "suds-distress-thermometer": SudsDistressThermometer,
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const exercise = await getExerciseBySlug(slug);
  return { title: exercise?.name ?? "Exercise" };
}

/**
 * The standalone page for one interactive exercise — where the widget
 * actually renders. This is the page `exercises_list`'s `url` field (chat
 * and MCP alike) points to: neither surface can render the widget inline,
 * so both hand the user here instead. Lives at `/library/exercises/[slug]`.
 */
export default async function ExercisePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const h = await headers();
  // The access gate and the exercise lookup are independent — the lookup
  // only needs the route `slug`, not the gate's verdict — so they run
  // concurrently instead of the gate blocking a query that doesn't depend
  // on it (same fix as `app/you/page.tsx`).
  const [, exercise] = await Promise.all([requireAppAccess(h.get(PATHNAME_HEADER)), getExerciseBySlug(slug)]);
  const Widget = exercise ? EXERCISE_COMPONENTS[exercise.slug] : undefined;
  if (!exercise || !Widget) {
    notFound();
  }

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
              <BreadcrumbLink
                render={<Link href="/library/exercises" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Exercises
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">{exercise.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>{exercise.category}</PageIntro.Eyebrow>
          <PageIntro.Title>{exercise.name}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-8">
        <p className="max-w-prose text-sm text-muted-foreground text-balance">{exercise.description}</p>
        <Widget exerciseSlug={exercise.slug} onComplete={submitExerciseAction} />
      </div>
    </div>
  );
}
