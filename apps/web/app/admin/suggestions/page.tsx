import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import {
  getGateMetrics,
  getMissClusters,
  getOfferMetrics,
  getSuggestionPolicy,
} from "@repo/db/queries";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { StatTile } from "@repo/ui/components/stat-tile";
import { DailyBarChart } from "@repo/ui/components/daily-bar-chart";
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
 * Paired with the policy editor on the same page on purpose. The only honest way
 * to set these thresholds is to change one and watch what the next few
 * conversations do, so the numbers and the dial belong next to each other rather
 * than one being somewhere you have to remember to go and look.
 */
export default async function AdminSuggestionsPage() {
  const cookieStore = await cookies();
  const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
  const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period);

  const policy = await getSuggestionPolicy();

  const [gate, prevGate, offers, prevOffers, misses] = await Promise.all([
    getGateMetrics(from, to),
    getGateMetrics(prevFrom, prevTo),
    getOfferMetrics(from, to),
    getOfferMetrics(prevFrom, prevTo),
    getMissClusters(from, to, policy.minMatchSimilarity),
  ]);

  const fireRate = ratio(gate.classifierRan, gate.evaluated);
  const prevFireRate = ratio(prevGate.classifierRan, prevGate.evaluated);
  const complianceRate = ratio(gate.complied, gate.classifierAgreed);
  const prevComplianceRate = ratio(prevGate.complied, prevGate.classifierAgreed);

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
            the gate by coming near something in the cue catalogue, so the bar below is a distance,
            not a word list — write a cue and the gate improves with the ranking. It is tuned in
            favour of firing; what keeps that safe is the proactive tier floor, not the threshold.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
        <Section>
          <Section.Heading>Last {STATS_PERIOD_LABELS[period]}</Section.Heading>
          <Section.Intro>
            Trends compare against the prior {STATS_PERIOD_LABELS[period]} period. Average peak
            proximity is what to tune the bar against: it is how near real turns actually come to
            the catalogue, so a bar far above it never fires and one far below it fires on
            everything.
            {gate.measured < gate.evaluated ? (
              <>
                {" "}
                <strong>
                  {gate.evaluated - gate.measured} of {gate.evaluated} turns predate the semantic
                  gate
                </strong>{" "}
                — those were scored against a word list and carry no proximity, so the average above
                is drawn from the remaining {gate.measured}.
              </>
            ) : null}
            {gate.policyVersions.length > 1 ? (
              <>
                {" "}
                <strong>
                  Policy changed mid-period (versions {gate.policyVersions.join(", ")})
                </strong>{" "}
                — any single rate below is mixing two regimes.
              </>
            ) : null}
          </Section.Intro>
          <Section.Content>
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
              <StatTile
                label="Avg peak proximity"
                value={similarity(gate.avgPeakProximity)}
              />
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
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Gate evaluations per day</Section.Heading>
          <Section.Content>
            {gate.evaluated === 0 ? (
              <p className="text-sm text-muted-foreground">
                No turns evaluated in this period. Every main-thread user turn produces a row here,
                so zero means no chat traffic rather than a quiet gate.
              </p>
            ) : (
              <DailyBarChart data={gate.perDay} />
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Offers per day</Section.Heading>
          <Section.Content>
            {offers.total === 0 ? (
              <p className="text-sm text-muted-foreground">No offers in this period.</p>
            ) : (
              <DailyBarChart data={offers.perDay} />
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Why offers were held back</Section.Heading>
          <Section.Intro>
            The gate clearing and an offer being made are different things. This separates
            &ldquo;never cleared&rdquo; from &ldquo;cleared and we deliberately held back&rdquo;,
            which point in opposite directions when deciding whether to lower the threshold further.
          </Section.Intro>
          <Section.Content>
            {gate.suppressed.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing suppressed in this period.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reason</TableHead>
                    <TableHead className="w-24 text-right">Turns</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gate.suppressed.map((row) => (
                    <TableRow key={row.reason}>
                      <TableCell className="text-sm">
                        <code className="text-xs">{row.reason}</code>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm">{row.count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Near misses</Section.Heading>
          <Section.Intro>
            Searches that scored under {policy.minMatchSimilarity}, grouped by the technique they
            came closest to. This is the content-gap view: a technique appearing here repeatedly
            either needs cues written for the way people are actually describing it, or is the wrong
            neighbour and the real technique is missing from the catalogue. Recent-period only — the
            retention cron drops the query vector at 30 days.
          </Section.Intro>
          <Section.Content>
            {misses.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No near misses with a retained query vector in this period.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Closest technique</TableHead>
                    <TableHead className="w-28 text-right">Misses</TableHead>
                    <TableHead className="w-32 text-right">Avg score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {misses.map((row) => (
                    <TableRow key={row.techniqueId}>
                      <TableCell className="text-sm">
                        <Link
                          href={`/admin/content/technique/${row.techniqueId}`}
                          className="hover:underline"
                        >
                          {row.techniqueName}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm">{row.misses}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm">
                        {row.avgScore === null ? "—" : row.avgScore.toFixed(3)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Outcomes</Section.Heading>
          <Section.Content>
            {offers.byOutcome.length === 0 ? (
              <p className="text-sm text-muted-foreground">No offers in this period.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {offers.byOutcome.map((row) => (
                  <Badge key={row.outcome} variant="secondary" className="text-xs">
                    {row.outcome}: {row.count}
                  </Badge>
                ))}
                <Badge variant="outline" className="text-xs">
                  proactive: {offers.proactive}
                </Badge>
                <Badge variant="outline" className="text-xs">
                  requested: {offers.requested}
                </Badge>
              </div>
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Policy</Section.Heading>
          <Section.Intro>
            Takes effect on the next turn — the cache is refreshed on save rather than expiring on a
            TTL, because tuning this means changing a number and watching what happens.
          </Section.Intro>
          <Section.Content>
            <SuggestionPolicyEditor policy={policy} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
