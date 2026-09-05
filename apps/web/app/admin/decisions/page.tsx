import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@repo/db";
import {
  getDecisionMetrics,
  getMissClusters,
  getOfferMetrics,
  getRetrievalConfig,
  getPolicyConfig,
  listPolicyVersions,
  listRetrievalConfigAdjustments,
  listTrainingRuns,
} from "@repo/db/queries";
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
import { CalibrationPanel } from "@/src/features/admin/decisions/calibration-panel";
import { DecisionDiagnostics } from "@/src/features/admin/decisions/diagnostics";
import { HealthOverview } from "@/src/features/admin/decisions/health-overview";
import { GroupHeading } from "@/src/features/admin/decisions/group-heading";
import { ConfigStatus } from "@/src/features/admin/decisions/config-status";
import {
  ProxyPanel,
  readProxyValidation,
} from "@/src/features/admin/decisions/proxy-panel";
import { TrainingPanel } from "@/src/features/admin/decisions/training-panel";
import {
  computeTrend,
  getStatsPeriodRange,
  parseStatsPeriod,
  STATS_PERIOD_COOKIE,
  STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
  title: "Admin: Decisions",
};

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

/** A reward, signed and to two places. Not a percentage: it is a value on an
 * arbitrary scale, and the only thing that matters about it is how it compares
 * to the other arm's. */
function reward(value: number | null): string {
  if (value === null) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

/**
 * The decision layer: what it was allowed to decide, what it chose, and what
 * came of it.
 *
 * The row that matters most is **Learning**, and specifically the two mean
 * rewards side by side: what a turn earned when something was offered, against
 * what it earned when nothing was. That comparison is the entire reason this
 * subsystem was rebuilt — a conversion rate cannot express the second column,
 * because it is only defined on turns where an offer was made.
 *
 * Two other numbers are worth reading before any rate. **Eligible** says how
 * much of the traffic the layer was even allowed to act on, and the
 * unavailable-reason breakdown below says why the rest was not; a quiet week is
 * a different problem depending on whether it was crisis turns, spent budgets,
 * or a config that would not load. And **Explored** is the health of the whole
 * loop: if it collapses toward zero the system has stopped learning, whatever
 * else looks fine.
 *
 * Ordered read-then-explain. Everything answering a follow-up — per-day shapes,
 * why turns were held back, the propensity distribution, near-miss clusters —
 * is collapsed into the diagnostics accordion at the bottom.
 */
export default async function AdminDecisionsPage() {
  const cookieStore = await cookies();
  const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
  const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period);

  // Only `misses` and `updatedByUser` need the retrieval config, so it runs
  // alongside the rest rather than gating all seven.
  const [
    retrieval,
    policyConfig,
    decisions,
    prevDecisions,
    offers,
    prevOffers,
    versions,
    adjustments,
    trainingRuns,
  ] = await Promise.all([
    getRetrievalConfig(),
    getPolicyConfig(),
    getDecisionMetrics(from, to),
    getDecisionMetrics(prevFrom, prevTo),
    getOfferMetrics(from, to),
    getOfferMetrics(prevFrom, prevTo),
    listPolicyVersions(10),
    listRetrievalConfigAdjustments(),
    listTrainingRuns(10),
  ]);

  const [misses, updatedByUser] = await Promise.all([
    getMissClusters(from, to, retrieval.minMatchSimilarity),
    // A user id means nothing on its own — resolved here rather than in the
    // status component so that stays a pure prop consumer. Skipped for the
    // cron's sentinel, which isn't a row in `User` at all.
    retrieval.updatedBy && !retrieval.updatedBy.startsWith("cron:")
      ? prisma.user.findUnique({ where: { id: retrieval.updatedBy }, select: { email: true } })
      : Promise.resolve(null),
  ]);

  const calibrationHistory = adjustments.map((row) => ({
    id: row.id,
    runId: row.runId,
    field: row.field,
    fromValue: row.fromValue,
    toValue: row.toValue,
    recommendedValue: row.recommendedValue,
    applied: row.applied,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  }));

  const trainingHistory = trainingRuns.map((run) => ({
    id: run.id,
    startedAt: run.startedAt.toISOString(),
    rowsConsidered: run.rowsConsidered,
    rowsUsed: run.rowsUsed,
    rowsSkipped: run.rowsSkipped,
    clusters: run.clusters,
    candidateEstimate: run.candidateEstimate,
    activeEstimate: run.activeEstimate,
    differenceEstimate: run.differenceEstimate,
    differenceStdErr: run.differenceStdErr,
    marginStdErrs: run.marginStdErrs,
    learningEnabled: run.learningEnabled,
    promoted: run.promoted,
    blockingReason: run.blockingReason,
  }));

  // The newest run that actually recorded one. Not simply `trainingRuns[0]` —
  // a run that exited early (no active policy) never computes it, and reading
  // "not computed" off that would hide a verdict from the night before.
  const proxyValidation =
    trainingRuns
      .map((run) => readProxyValidation(run.diagnostics, run.startedAt.toISOString()))
      .find((entry) => entry !== null) ?? null;

  const policyVersionRows = versions.map((version) => ({
    id: version.id,
    kind: version.kind,
    status: version.status,
    featureSpecVersion: version.featureSpecVersion,
    rewardVersion: version.rewardVersion,
    trainedRows: version.trainedRows,
    opeEstimate: version.opeEstimate,
    opeStdErr: version.opeStdErr,
    activatedAt: version.activatedAt?.toISOString() ?? null,
    createdAt: version.createdAt.toISOString(),
    notes: version.notes,
  }));

  const eligibleRate = ratio(decisions.available, decisions.evaluated);
  const prevEligibleRate = ratio(prevDecisions.available, prevDecisions.evaluated);
  const offerRate = ratio(decisions.offered, decisions.available);
  const prevOfferRate = ratio(prevDecisions.offered, prevDecisions.available);
  const exploreRate = ratio(decisions.explored, decisions.available);
  const prevExploreRate = ratio(prevDecisions.explored, prevDecisions.available);
  const vetoRate = ratio(decisions.vetoed, decisions.offered + decisions.vetoed);

  const rewardFor = (action: string) =>
    decisions.rewardByAction.find((row) => row.action === action) ?? null;
  const quietReward = rewardFor("none");
  const offeredReward = decisions.rewardByAction
    .filter((row) => row.action !== "none")
    .reduce<{ count: number; total: number }>(
      (acc, row) => ({
        count: acc.count + row.count,
        total: acc.total + (row.meanReward ?? 0) * row.count,
      }),
      { count: 0, total: 0 },
    );

  const activeVersion = versions.find((version) => version.status === "active") ?? null;
  const mixedPolicy = decisions.policyVersions.length > 1;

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
              <BreadcrumbPage className="text-accent-foreground">Decisions</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Decisions</PageIntro.Title>
          <PageIntro.Description>
            Every main-thread turn is a decision: offer a technique, offer a general session, or say
            nothing. Each one records the state it saw, the action it took and the probability it
            took it with — which is what makes &ldquo;did offering help&rdquo; a question with an
            answer rather than a conversion rate with nothing to compare against.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
        <Section>
          <Section.Heading>Last {STATS_PERIOD_LABELS[period]}</Section.Heading>
          <Section.Intro>
            Trends compare against the prior {STATS_PERIOD_LABELS[period]} period. Read
            <em> eligible</em> before any rate below it: the layer can only act on turns it was
            allowed to, and the diagnostics say why the rest were not.
          </Section.Intro>
          <Section.Content className="flex flex-col gap-8">
            <HealthOverview
              availableTurns={decisions.available}
              exploreRate={exploreRate}
              conversionRate={offers.conversionRate}
              learningEnabled={policyConfig.learningEnabled}
            />

            {mixedPolicy ? (
              <Alert>
                <AlertTitle>
                  More than one policy served this period ({decisions.policyVersions.length}{" "}
                  versions)
                </AlertTitle>
                <AlertDescription>
                  Any single rate below is mixing two regimes, and the reward comparison in
                  particular is not attributable to either. Wait for a full period under one version
                  before reading it as evidence.
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-3">
              <GroupHeading>Decisions</GroupHeading>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatTile label="Turns evaluated" value={decisions.evaluated} />
                <StatTile
                  label="Eligible"
                  value={percent(eligibleRate)}
                  trend={
                    eligibleRate !== null && prevEligibleRate !== null
                      ? computeTrend(eligibleRate, prevEligibleRate)
                      : undefined
                  }
                />
                <StatTile
                  label="Offered"
                  value={percent(offerRate)}
                  trend={
                    offerRate !== null && prevOfferRate !== null
                      ? computeTrend(offerRate, prevOfferRate)
                      : undefined
                  }
                />
                {/* The health of the loop, not a vanity metric. If this reaches
                    zero the policy has stopped trying anything it is unsure
                    about, and every estimate it holds stops being correctable. */}
                <StatTile
                  label="Explored"
                  value={percent(exploreRate)}
                  trend={
                    exploreRate !== null && prevExploreRate !== null
                      ? computeTrend(exploreRate, prevExploreRate)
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
                {/* A veto is a cost, not a saving: the check is a paid call and
                    every block still spent a slot from that person's daily
                    budget. A high rate here means the policy keeps drawing arms
                    the check keeps refusing, which is a policy problem rather
                    than a reassuring safety statistic. */}
                <StatTile label="Vetoed" value={percent(vetoRate)} />
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <GroupHeading>Learning</GroupHeading>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatTile label="Rewards settled" value={decisions.maturedRewards} />
                {/* The two columns this whole subsystem exists to put next to
                    each other. Neither is meaningful alone; the difference is
                    the estimate of what offering actually does. */}
                <StatTile
                  label="Mean reward — offered"
                  value={reward(
                    offeredReward.count > 0 ? offeredReward.total / offeredReward.count : null,
                  )}
                />
                <StatTile
                  label="Mean reward — stayed quiet"
                  value={reward(quietReward?.meanReward ?? null)}
                />
                <StatTile
                  label="Policy in service"
                  value={activeVersion ? activeVersion.kind.replace("_", " ") : "—"}
                />
              </div>
              {decisions.maturedRewards < 30 ? (
                <p className="text-xs text-muted-foreground">
                  Too few settled outcomes to read the two means against each other yet. A reward
                  only settles once its window has closed, so this trails the offers above by up to
                  two days.
                </p>
              ) : null}
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Configuration</Section.Heading>
          <Section.Intro>
            Three kinds of setting, owned three different ways. The retrieval bar has a ground
            truth — 53 labelled cases — so the nightly job tunes it. Safety and cost limits have no
            numeric optimum and change only by migration. Preferences are neither: they are learned
            into a policy version. See{" "}
            <Link href="/admin/operations" className="underline">
              /admin/operations
            </Link>{" "}
            to revert the last applied calibration.
          </Section.Intro>
          <Section.Content className="flex flex-col gap-8">
            <ConfigStatus
              retrieval={retrieval}
              policy={policyConfig}
              activeVersion={activeVersion}
              updatedByLabel={updatedByUser?.email ?? null}
            />

            {/* Below the current values rather than above: read the state
                first, then the evidence for how it got there. */}
            <div className="flex flex-col gap-3">
              <GroupHeading>Calibration history</GroupHeading>
              <p className="text-sm text-muted-foreground">
                Every decision the nightly job has made, applied or not.
              </p>
              <CalibrationPanel adjustments={calibrationHistory} />
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Learning</Section.Heading>
          <Section.Intro>
            Nightly, a candidate policy is fitted on matured decisions and estimated against the one
            in service, using the propensity each decision was drawn with. It is promoted only if it
            beats that baseline by a margin — and a run is recorded either way, because the reason a
            policy has <em>not</em> moved is the thing an absence cannot tell you.
          </Section.Intro>
          <Section.Content className="flex flex-col gap-8">
            <TrainingPanel runs={trainingHistory} versions={policyVersionRows} />

            {/* Below the runs, because it is a statement about the reward
                rather than about any one candidate — and the reward is what
                every run above was scored against. */}
            <div className="flex flex-col gap-3">
              <GroupHeading>Proximity proxy</GroupHeading>
              <p className="text-sm text-muted-foreground">
                Five of the reward&rsquo;s six terms are measurements. The sixth is a proxy — how far
                the following turns moved away from the distress side of the cue index — and it is
                the only term available on every decision, which is what makes offering and staying
                quiet comparable at all. It shipped with a stated condition: if it does not
                correlate with measured relief on the decisions carrying both,{" "}
                <em>remove the term rather than reweight it</em>. A proxy uncorrelated with its
                target is a different quantity, and a small coefficient on a different quantity is
                still an instruction to optimise something adjacent to what was meant. Every
                nightly run checks it, so nobody has to remember to.
              </p>
              <ProxyPanel validation={proxyValidation} />
            </div>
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
            <DecisionDiagnostics
              decisions={decisions}
              offers={offers}
              misses={misses}
              minMatchSimilarity={retrieval.minMatchSimilarity}
            />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
