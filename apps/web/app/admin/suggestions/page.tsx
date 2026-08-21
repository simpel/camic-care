import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@repo/db";
import {
  getGateMetrics,
  getMissClusters,
  getOfferMetrics,
  getSuggestionPolicy,
} from "@repo/db/queries";
import {
  recommendGateBar,
  recommendThreshold,
  type CalibrationPoint,
} from "evals/retrieval/metrics";
import type { GateBarPoint } from "evals/retrieval/types";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/shadcn/components/ui/alert";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { StatTile } from "@repo/ui/components/stat-tile";
import { CalibrationPanel } from "@/src/features/admin/suggestions/calibration-panel";
import { SuggestionDiagnostics } from "@/src/features/admin/suggestions/diagnostics";
import { GroupHeading } from "@/src/features/admin/suggestions/group-heading";
import { SuggestionPolicyEditor } from "@/src/features/admin/suggestions/policy-editor";
import {
  computeTrend,
  getStatsPeriodRange,
  parseStatsPeriod,
  STATS_PERIOD_COOKIE,
  STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
  title: "Admin: Suggestions",
};

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

/** A cosine similarity, at the precision the proximity bar is actually tuned
 * at. Percent would be wrong here — it is not a fraction of anything. */
function similarity(value: number | null): string {
  return value === null ? "—" : value.toFixed(2);
}

/**
 * The suggestion gate: how often it fires, what that costs, and what came of it.
 *
 * Ordered as read-then-act-then-explain. The headline funnel and the offer
 * outcomes come first as two four-tile rows; the policy editor comes second,
 * because the only honest way to set these thresholds is to change one and
 * watch what the next few conversations do, and a dial six sections below its
 * own readout is a dial you forget to go and turn. Everything that answers a
 * *follow-up* question — per-day shapes, suppression reasons, near-miss
 * clusters — is collapsed into the diagnostics accordion at the bottom.
 */
export default async function AdminSuggestionsPage() {
  const cookieStore = await cookies();
  const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
  const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period);

  const policy = await getSuggestionPolicy();

  const [gate, prevGate, offers, prevOffers, misses, lastRetrievalRun] = await Promise.all([
    getGateMetrics(from, to),
    getGateMetrics(prevFrom, prevTo),
    getOfferMetrics(from, to),
    getOfferMetrics(prevFrom, prevTo),
    getMissClusters(from, to, policy.minMatchSimilarity),
    prisma.retrievalEvalRun.findFirst({
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        startedAt: true,
        totalCases: true,
        passedCases: true,
        recallAt5: true,
        thresholdSweep: true,
        gateSweep: true,
      },
    }),
  ]);

  // Derived here rather than read from a column: the recommendation is a
  // function of the sweep and of how the trade-off is currently judged, so
  // deriving it on read means a change to that judgement applies to runs already
  // recorded instead of only to the next one.
  const gateSweep = Array.isArray(lastRetrievalRun?.gateSweep)
    ? (lastRetrievalRun.gateSweep as unknown as GateBarPoint[])
    : [];
  const thresholdSweep = Array.isArray(lastRetrievalRun?.thresholdSweep)
    ? (lastRetrievalRun.thresholdSweep as unknown as CalibrationPoint[])
    : [];
  const calibration = lastRetrievalRun
    ? {
        id: lastRetrievalRun.id,
        startedAt: lastRetrievalRun.startedAt.toISOString(),
        totalCases: lastRetrievalRun.totalCases,
        passedCases: lastRetrievalRun.passedCases,
        recallAt5: lastRetrievalRun.recallAt5,
        recommendedGateBar: recommendGateBar(gateSweep)?.bar ?? null,
        recommendedMatchBar: recommendThreshold(thresholdSweep)?.threshold ?? null,
      }
    : null;

  const fireRate = ratio(gate.classifierRan, gate.evaluated);
  const prevFireRate = ratio(prevGate.classifierRan, prevGate.evaluated);
  const complianceRate = ratio(gate.complied, gate.classifierAgreed);
  const prevComplianceRate = ratio(prevGate.complied, prevGate.classifierAgreed);

  const unmeasured = gate.evaluated - gate.measured;
  const mixedPolicy = gate.policyVersions.length > 1;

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
              <BreadcrumbPage className="text-accent-foreground">Suggestions</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Suggestions</PageIntro.Title>
          <PageIntro.Description>
            When the main thread offers a technique unprompted, and what comes of it. A turn clears
            the gate by coming near something in the cue catalogue, so the bar is a distance, not a
            word list — write a cue and the gate improves with the ranking.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
        <Section>
          <Section.Heading>Last {STATS_PERIOD_LABELS[period]}</Section.Heading>
          <Section.Intro>
            Trends compare against the prior {STATS_PERIOD_LABELS[period]} period. The first row is
            the funnel — every main-thread turn is evaluated, a fraction clears the bar, and of those
            the model has to actually comply.
          </Section.Intro>
          <Section.Content className="flex flex-col gap-8">
            {mixedPolicy ? (
              <Alert>
                <AlertTitle>
                  Policy changed mid-period (versions {gate.policyVersions.join(", ")})
                </AlertTitle>
                <AlertDescription>
                  Any single rate below is mixing two regimes. Filter on a version to compare a
                  before against an after.
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-3">
              <GroupHeading>Gate</GroupHeading>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatTile label="Turns evaluated" value={gate.evaluated} />
                <StatTile
                  label="Gate cleared"
                  value={percent(fireRate)}
                  trend={
                    fireRate !== null && prevFireRate !== null
                      ? computeTrend(fireRate, prevFireRate)
                      : undefined
                  }
                />
                <StatTile
                  label="Classifier calls"
                  value={gate.classifierRan}
                  trend={computeTrend(gate.classifierRan, prevGate.classifierRan)}
                />
                <StatTile
                  label="Model complied"
                  value={percent(complianceRate)}
                  trend={
                    complianceRate !== null && prevComplianceRate !== null
                      ? computeTrend(complianceRate, prevComplianceRate)
                      : undefined
                  }
                />
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <GroupHeading>Offers</GroupHeading>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatTile
                  label="Offers made"
                  value={offers.total}
                  trend={computeTrend(offers.total, prevOffers.total)}
                />
                <StatTile
                  label="Sessions started"
                  value={offers.started}
                  trend={computeTrend(offers.started, prevOffers.started)}
                />
                <StatTile
                  label="Offer conversion"
                  value={percent(offers.conversionRate)}
                  trend={
                    offers.conversionRate !== null && prevOffers.conversionRate !== null
                      ? computeTrend(offers.conversionRate, prevOffers.conversionRate)
                      : undefined
                  }
                />
                <StatTile
                  label="Empty searches"
                  value={percent(offers.zeroResultRate)}
                  // Inverted on purpose: fewer empty searches is the good
                  // direction, so the args are swapped to make a drop read as an
                  // improvement. Same trick as /admin/usage's error rate.
                  trend={
                    offers.zeroResultRate !== null && prevOffers.zeroResultRate !== null
                      ? computeTrend(prevOffers.zeroResultRate, offers.zeroResultRate)
                      : undefined
                  }
                />
              </div>
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Policy</Section.Heading>
          <Section.Intro>
            Takes effect on the next turn — the cache is refreshed on save rather than expiring on a
            TTL, because tuning this means changing a number and watching what happens.
          </Section.Intro>
          <Section.Content className="flex flex-col gap-8">
            {/* The measured proximity sits with the bar it is used to set, not up
                in the stat grid: read alone it is a number with no meaning, and
                read next to the threshold it is the whole argument for where the
                threshold goes. */}
            <div className="flex flex-col gap-3 rounded-2xl border bg-card px-4 py-3 sm:flex-row sm:items-center sm:gap-6">
              <StatTile
                label={`Avg peak proximity, last ${STATS_PERIOD_LABELS[period]}`}
                value={similarity(gate.avgPeakProximity)}
                size="sm"
                className="shrink-0 sm:w-56"
              />
              <p className="text-xs text-muted-foreground">
                What to tune the bar against: how near real turns actually come to the catalogue, so
                a bar far above this never fires and one far below it fires on everything.
                {unmeasured > 0 ? (
                  <>
                    {" "}
                    {unmeasured} of {gate.evaluated} turns in the period predate the semantic gate —
                    those were scored against a word list and carry no proximity, so this average is
                    drawn from the remaining {gate.measured}.
                  </>
                ) : null}
              </p>
            </div>

            {/* Sits with the measured proximity above it and the fields it
                recommends below it. The eval's recommendation used to exist only
                as a toast on /admin/operations, which meant carrying a number
                between two pages by hand. */}
            <CalibrationPanel
              policy={{
                minProximity: policy.minProximity,
                minMatchSimilarity: policy.minMatchSimilarity,
              }}
              run={calibration}
            />

            <SuggestionPolicyEditor policy={policy} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Diagnostics</Section.Heading>
          <Section.Intro>
            The shape behind the numbers above, closed until asked for. Each panel answers one
            follow-up: why a rate moved, what got held back, which techniques the failed searches
            were reaching for.
          </Section.Intro>
          <Section.Content>
            <SuggestionDiagnostics
              gate={gate}
              offers={offers}
              misses={misses}
              minMatchSimilarity={policy.minMatchSimilarity}
            />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
