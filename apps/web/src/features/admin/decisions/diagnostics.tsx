"use client";

import Link from "next/link";
import type { DecisionMetrics, MissCluster, OfferMetrics } from "@repo/db/queries";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/shadcn/components/ui/accordion";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { DailyBarChart } from "@repo/ui/components/daily-bar-chart";

/**
 * The per-day shapes and per-reason breakdowns behind the numbers above.
 *
 * Collapsed by design. Each of these answers one follow-up question about a
 * headline stat — why the fire rate moved, which technique the empty searches
 * were reaching for — and only one of them is ever the question you arrived
 * with. Left expanded they push the policy editor, which is the thing this page
 * exists to let you change, off the bottom of a long scroll.
 *
 * The trigger carries the count so it's possible to tell an empty panel from a
 * full one without opening it.
 */
export function DecisionDiagnostics({
  decisions,
  offers,
  misses,
  minMatchSimilarity,
}: {
  decisions: DecisionMetrics;
  offers: OfferMetrics;
  misses: MissCluster[];
  minMatchSimilarity: number;
}) {
  return (
    <Accordion multiple className="border-y">
      <AccordionItem value="decisions-per-day">
        <AccordionTrigger>
          <DiagnosticLabel label="Decisions per day" summary={`${decisions.evaluated} turns`} />
        </AccordionTrigger>
        <AccordionContent>
          {decisions.evaluated === 0 ? (
            <p className="text-sm text-muted-foreground">
              No turns evaluated in this period. Every main-thread user turn produces a row here, so
              zero means no chat traffic rather than a quiet policy.
            </p>
          ) : (
            <DailyBarChart data={decisions.perDay} />
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="offers-per-day">
        <AccordionTrigger>
          <DiagnosticLabel label="Offers per day" summary={`${offers.total} offers`} />
        </AccordionTrigger>
        <AccordionContent>
          {offers.total === 0 ? (
            <p className="text-sm text-muted-foreground">No offers in this period.</p>
          ) : (
            <DailyBarChart data={offers.perDay} />
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="propensities">
        <AccordionTrigger>
          <DiagnosticLabel
            label="Drawn probabilities"
            summary={
              decisions.avgPropensityOffered === null
                ? "nothing offered"
                : `mean ${decisions.avgPropensityOffered.toFixed(2)} when offering`
            }
          />
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            How confident the policy was in the arm it drew. Mass piling up
            against the clip bounds means it is more certain than the guardrails
            let it act on — which is fine, and is the guardrails working, but it
            also means exploration is being spent where the policy already knows
            the answer.
          </p>
          {decisions.propensityHistogram.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No decisions carried a probability in this period.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {decisions.propensityHistogram.map((bucket) => (
                <Badge key={bucket.bucket} variant="secondary" className="text-xs tabular-nums">
                  {((bucket.bucket - 1) / 10).toFixed(1)}–{(bucket.bucket / 10).toFixed(1)}:{" "}
                  {bucket.count}
                </Badge>
              ))}
            </div>
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="suppressed">
        <AccordionTrigger>
          <DiagnosticLabel
            label="Why turns were not eligible"
            summary={
              decisions.unavailable.length === 0
                ? "every turn eligible"
                : `${decisions.unavailable.length} reason${decisions.unavailable.length === 1 ? "" : "s"}`
            }
          />
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            A quiet week is a completely different problem depending on which of
            these it was. <code className="text-xs">crisis</code> and{" "}
            <code className="text-xs">session_thread</code> are the system
            working as intended; <code className="text-xs">dosage_ceiling</code>{" "}
            means people are being offered as much as the budget allows;{" "}
            <code className="text-xs">policy_unavailable</code> means the config
            would not load and nothing was decided at all.
          </p>
          {decisions.unavailable.length === 0 ? (
            <p className="text-sm text-muted-foreground">Every turn was eligible in this period.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reason</TableHead>
                  <TableHead className="w-24 text-right">Turns</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {decisions.unavailable.map((row) => (
                  <TableRow key={row.reason}>
                    <TableCell className="text-sm">
                      <code className="text-xs">{row.reason}</code>
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">{row.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="near-misses">
        <AccordionTrigger>
          <DiagnosticLabel
            label="Near misses"
            summary={
              misses.length === 0
                ? "none retained"
                : `${misses.length} technique${misses.length === 1 ? "" : "s"}`
            }
          />
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Searches that scored under {minMatchSimilarity}, grouped by the technique they came
            closest to. This is the content-gap view: a technique appearing here repeatedly either
            needs cues written for the way people are actually describing it, or is the wrong
            neighbour and the real technique is missing from the catalogue. Recent-period only — the
            retention cron drops the query vector at 30 days.
          </p>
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
                    <TableCell className="text-right text-sm tabular-nums">{row.misses}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {row.avgScore === null ? "—" : row.avgScore.toFixed(3)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="outcomes">
        <AccordionTrigger>
          <DiagnosticLabel
            label="Outcomes"
            summary={
              offers.byOutcome.length === 0
                ? "no offers"
                : `${offers.byOutcome.length} outcome${offers.byOutcome.length === 1 ? "" : "s"}`
            }
          />
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Every offer resolves to one of these. `pending` is a question nobody
            has answered yet rather than a refusal — the retention sweep moves it
            to `ignored` after a week, which is what keeps the conversion
            denominator honest.
          </p>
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
                nothing matched: {offers.zeroResult}
              </Badge>
            </div>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** Panel title plus its count, so a closed panel still says whether opening it
 * is worth it. The chevron the trigger appends keeps its `ml-auto`, so this
 * takes the remaining width and right-aligns the count against it. */
function DiagnosticLabel({ label, summary }: { label: string; summary: string }) {
  return (
    <span className="flex flex-1 items-baseline justify-between gap-3 pr-3">
      {label}
      <span className="text-xs font-normal text-muted-foreground tabular-nums">{summary}</span>
    </span>
  );
}
