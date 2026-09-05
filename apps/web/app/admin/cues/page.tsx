import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { countStaleCues } from "@repo/ai/technique-embedding";
import { getCuePerformance, listUnreviewedCues } from "@repo/db/queries";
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
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/shadcn/components/ui/alert";
import { AlertTriangle } from "lucide-react";
import { CueReviewQueue } from "@/src/features/admin/cues/review-queue";
import { CuePerformanceTable } from "@/src/features/admin/cues/cue-performance-table";
import type {
  CuePerformanceViewRow,
  CueReviewRow,
} from "@/src/features/admin/cues/types";
import {
  getStatsPeriodRange,
  parseStatsPeriod,
  STATS_PERIOD_COOKIE,
  STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
  title: "Admin: Cues",
};

/**
 * Cues, across the whole catalogue rather than per technique.
 *
 * Deliberately its own surface and not part of the technique edit form. Two of
 * the three things you do with cues are cross-cutting: working a review queue
 * that spans every technique, and comparing which cues convert against which
 * don't. Both are answered by looking at all of them at once; neither is
 * answerable one technique at a time.
 */
export default async function AdminCuesPage() {
  const cookieStore = await cookies();
  const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
  const { from, to } = getStatsPeriodRange(period);

  const [unreviewed, performance, staleCount] = await Promise.all([
    listUnreviewedCues(),
    getCuePerformance(from, to),
    countStaleCues(),
  ]);

  const reviewRows: CueReviewRow[] = unreviewed.map((cue) => ({
    id: cue.id,
    text: cue.text,
    kind: cue.kind,
    weight: Number(cue.weight),
    techniqueId: cue.technique.id,
    techniqueName: cue.technique.name,
    techniqueSlug: cue.technique.slug,
  }));

  // Derived shapes are built here so the client tables stay dumb prop consumers,
  // matching how PresetRow carries its `stale` flag.
  const performanceRows: CuePerformanceViewRow[] = performance.map((row) => ({
    id: row.id,
    text: row.text,
    kind: row.kind,
    origin: row.origin,
    weight: row.weight,
    reviewed: row.reviewedAt !== null,
    embedded: row.embedded,
    techniqueId: row.techniqueId,
    techniqueName: row.techniqueName,
    matches: row.matches,
    starts: row.starts,
    startRateLabel:
      row.startRate === null ? "—" : `${Math.round(row.startRate * 100)}%`,
  }));

  const matched = performanceRows.filter((row) => row.matches > 0);
  const totalMatches = matched.reduce((sum, row) => sum + row.matches, 0);
  const totalStarts = matched.reduce((sum, row) => sum + row.starts, 0);
  const unembedded = performanceRows.filter((row) => !row.embedded).length;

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
              <BreadcrumbPage className="text-accent-foreground">Cues</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Cues</PageIntro.Title>
          <PageIntro.Description>
            What someone might write, or the state they might describe, that should surface a
            technique. Each cue is embedded and matched on its own, so a technique is found by its
            single best-matching cue rather than by an average of all of them.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
        {(reviewRows.length > 0 || unembedded > 0) && (
          <div className="flex flex-col gap-4">
            {reviewRows.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Cues Awaiting Review</AlertTitle>
                <AlertDescription>
                  There {reviewRows.length === 1 ? "is" : "are"} {reviewRows.length} cue{reviewRows.length === 1 ? "" : "s"} awaiting review. They will not appear in search until approved.
                </AlertDescription>
              </Alert>
            )}
            {unembedded > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Missing Vectors</AlertTitle>
                <AlertDescription>
                  {unembedded} cue{unembedded === 1 ? "" : "s"} {unembedded === 1 ? "is" : "are"} missing a vector and won&apos;t match anything. Fix it by running <Link href="/admin/operations" className="underline font-medium">Embed cues</Link> on Operations.
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {performanceRows.length === 0 && (
          <Section>
            <Section.Content>
              <p className="text-sm text-foreground">
                <strong>This catalogue has no cues, so technique search returns nothing.</strong>{" "}
                Nothing seeds production automatically — the preview seed step is preview-only and
                the full dev seed refuses to run in production by design. Fix it with{" "}
                <Link href="/admin/operations" className="underline">
                  Seed catalogue
                </Link>{" "}
                on Operations. Embedding won&rsquo;t help here: with no cues there is nothing to
                embed, which is why it reports &ldquo;0 embedded, 0 already current&rdquo;.
              </p>
            </Section.Content>
          </Section>
        )}

        <Section>
          <Section.Content>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile label="Cues" value={performanceRows.length} />
              <StatTile label="Awaiting review" value={reviewRows.length} />
              <StatTile
                label="Missing a vector"
                value={unembedded}
                // Not merely informational: a cue with no vector is invisible to
                // search, so a non-zero figure here means the catalogue is
                // quietly smaller than it looks.
              />
              <StatTile
                label="Start rate"
                value={totalMatches > 0 ? `${Math.round((totalStarts / totalMatches) * 100)}%` : "—"}
              />
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Review queue</Section.Heading>
          <Section.Intro>
            Drafted cues are held out of live search until approved, so nothing reaches a real
            conversation on a model&rsquo;s word alone. Delete anything that restates the clinical
            description, could fit a neighbouring technique equally well, or doesn&rsquo;t sound like
            something a person would type.
          </Section.Intro>
          <Section.Content>
            <CueReviewQueue rows={reviewRows} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Performance</Section.Heading>
          <Section.Intro>
            Matches and starts over the last {STATS_PERIOD_LABELS[period]}.{" "}
            {staleCount > 0 ? (
              <>
                <strong>
                  {staleCount} cue{staleCount === 1 ? "" : "s"} need embedding
                </strong>{" "}
                before they can match at all —{" "}
                <Link href="/admin/operations" className="underline">
                  Embed cues
                </Link>{" "}
                on Operations.{" "}
              </>
            ) : null}
            A cue matched often and
            started never is pulling the wrong traffic toward its technique — that&rsquo;s the case
            for deleting it on evidence rather than on taste. A cue with no matches is untested, not
            failing, which is why its rate reads &ldquo;—&rdquo; rather than 0%.
          </Section.Intro>
          <Section.Content>
            <CuePerformanceTable rows={performanceRows} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
