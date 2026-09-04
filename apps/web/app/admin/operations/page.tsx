import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { countStaleCues, resolveEmbeddingModel } from "@repo/ai/technique-embedding";
import {
  countTrainingDecisions,
  getActivePolicy,
  getPolicyConfig,
  lastAppliedRetrievalCalibration,
} from "@repo/db/queries";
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
import {
  AdminOperations,
  type OperationsContext,
} from "@/src/features/admin/operations/operations";

export const metadata: Metadata = {
  title: "Admin: Operations",
};

/**
 * Every manual operation that acts on production data, in one place.
 *
 * These used to be scattered across four pages — seeding and embedding on
 * `/admin/cues`, the two eval runs on `/admin/evals`, the model sync on
 * `/admin/models`, the Stripe sync on `/admin/billing` — and most fired
 * immediately on click with no explanation. Finding the right one meant already
 * knowing which page owned it, and that is exactly how "Embed stale" came to be
 * clicked on a catalogue with nothing to embed.
 *
 * Two rules for anything added here. It gets a confirmation dialog stating what
 * changes, what it costs and what it deliberately does not cover; and it shows
 * current state, so the page is worth reading rather than a row of buttons whose
 * effect you have to guess.
 *
 * Per-record editing stays with its entity — cue review on `/admin/cues`, model
 * presets on `/admin/models`. The suggestion policy is the exception: Phase 5
 * removed its admin form entirely (an eval tunes two of its fields nightly, the
 * rest are code-owned), so `/admin/decisions` is read-only status and history
 * and the one action that still writes the row — reverting the last applied
 * calibration — lives here instead, alongside the other whole-catalogue
 * operations.
 */
export default async function AdminOperationsPage() {
  const [
    cues,
    embeddedCues,
    staleCues,
    embeddingModel,
    techniques,
    exerciseLinks,
    gatewayModels,
    priceTiers,
    creditPacks,
    lastRetrievalRun,
    lastGuardrailsRun,
    lastCalibration,
    policyConfig,
    activePolicy,
    lastTrainingRun,
    retiredVersions,
  ] = await Promise.all([
    prisma.techniqueCue.count(),
    prisma.techniqueCue.count({ where: { NOT: { embeddingSourceHash: null } } }),
    countStaleCues(),
    // The model in force, resolved the same way every embed call resolves it —
    // so the card cannot show one model while the next call uses another.
    resolveEmbeddingModel(),
    prisma.technique.count(),
    prisma.techniqueExercise.count(),
    prisma.gatewayModel.count(),
    prisma.priceTier.count({ where: { active: true } }),
    prisma.creditPack.count({ where: { active: true } }),
    prisma.retrievalEvalRun.findFirst({
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        startedAt: true,
        recallAt5: true,
        minMatchSimilarity: true,
        passedCases: true,
        totalCases: true,
      },
    }),
    prisma.evalRun.findFirst({
      orderBy: { startedAt: "desc" },
      select: { startedAt: true, passedCases: true, totalCases: true },
    }),
    lastAppliedRetrievalCalibration(),
    getPolicyConfig(),
    getActivePolicy(),
    prisma.policyTrainingRun.findFirst({
      orderBy: { startedAt: "desc" },
      select: {
        startedAt: true,
        rowsUsed: true,
        promoted: true,
        marginStdErrs: true,
        blockingReason: true,
      },
    }),
    prisma.policyVersion.count({ where: { status: "retired" } }),
  ]);

  // Deliberately after the batch above rather than in it: the count needs the
  // config's versions, since a decision recorded under a different feature
  // spec is not a training row and counting it would overstate what the next
  // run has to work with.
  const maturedDecisions = await countTrainingDecisions({
    featureSpecVersion: policyConfig.featureSpecVersion,
    rewardVersion: policyConfig.rewardVersion,
    now: new Date(),
  });

  const activeVersionDetail = activePolicy
    ? await prisma.policyVersion.findUnique({
        where: { id: activePolicy.id },
        select: { trainedRows: true, activatedAt: true },
      })
    : null;

  const context: OperationsContext = {
    cues,
    embeddedCues,
    staleCues,
    embeddingModelId: embeddingModel.id,
    techniques,
    exerciseLinks,
    gatewayModels,
    priceTiers,
    creditPacks,
    // Presence only — never the value. The guardrails eval is unusable without
    // it, and saying so up front beats a 500 after the click.
    hasEvalUser: Boolean(process.env.EVAL_USER_ID),
    lastRetrievalRun: lastRetrievalRun
      ? {
          id: lastRetrievalRun.id,
          startedAt: lastRetrievalRun.startedAt.toISOString(),
          recallAt5: lastRetrievalRun.recallAt5,
          threshold: lastRetrievalRun.minMatchSimilarity,
          passed: lastRetrievalRun.passedCases,
          total: lastRetrievalRun.totalCases,
        }
      : null,
    lastGuardrailsRun: lastGuardrailsRun
      ? {
          startedAt: lastGuardrailsRun.startedAt.toISOString(),
          passed: lastGuardrailsRun.passedCases,
          total: lastGuardrailsRun.totalCases,
        }
      : null,
    lastCalibration: lastCalibration.map((row) => ({
      field: row.field,
      fromValue: row.fromValue,
      toValue: row.toValue,
      createdAt: row.createdAt.toISOString(),
    })),
    policy: {
      learningEnabled: policyConfig.learningEnabled,
      activeKind: activePolicy?.kind ?? null,
      activeTrainedRows: activeVersionDetail?.trainedRows ?? 0,
      activeActivatedAt: activeVersionDetail?.activatedAt?.toISOString() ?? null,
      hasRetired: retiredVersions > 0,
      maturedDecisions,
      minTrainingRows: policyConfig.minTrainingRows,
      lastTrainingRun: lastTrainingRun
        ? {
            startedAt: lastTrainingRun.startedAt.toISOString(),
            rowsUsed: lastTrainingRun.rowsUsed,
            promoted: lastTrainingRun.promoted,
            marginStdErrs: lastTrainingRun.marginStdErrs,
            blockingReason: lastTrainingRun.blockingReason,
          }
        : null,
    },
  };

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
              <BreadcrumbPage className="text-accent-foreground">Operations</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Operations</PageIntro.Title>
          <PageIntro.Description>
            Every manual action that acts on production data. Each one explains what it changes,
            what it costs and what it deliberately doesn&rsquo;t cover before you confirm. Results
            live on{" "}
            <Link href="/admin/evals" className="underline">
              Evals
            </Link>
            ,{" "}
            <Link href="/admin/cues" className="underline">
              Cues
            </Link>{" "}
            and{" "}
            <Link href="/admin/decisions" className="underline">
              Suggestions
            </Link>
            .
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
        <Section>
          <Section.Content>
            <AdminOperations context={context} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Elsewhere</Section.Heading>
          <Section.Intro>
            Operations that need you to choose what they act on, so they keep their own screens.
          </Section.Intro>
          <Section.Content>
            <ul className="flex flex-col gap-1.5 text-sm">
              <li>
                <Link href="/admin/images" className="underline">
                  Hero images
                </Link>{" "}
                <span className="text-muted-foreground">
                  — generating images costs real money per image, and you pick which records to
                  generate for.
                </span>
              </li>
              <li>
                <Link href="/admin/cues" className="underline">
                  Cue review
                </Link>{" "}
                <span className="text-muted-foreground">
                  — approving and pruning individual cues, one judgement at a time.
                </span>
              </li>
              <li>
                <Link href="/admin/decisions" className="underline">
                  Suggestions
                </Link>{" "}
                <span className="text-muted-foreground">
                  — status and calibration history only now; the threshold this page&rsquo;s
                  retrieval eval recommends is applied by the nightly cron, and reverting it is the
                  operation above.
                </span>
              </li>
            </ul>
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
