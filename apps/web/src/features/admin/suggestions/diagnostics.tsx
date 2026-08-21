"use client";

import Link from "next/link";
import type { GateMetrics, MissCluster, OfferMetrics } from "@repo/db/queries";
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
export function SuggestionDiagnostics({
  gate,
  offers,
  misses,
  minMatchSimilarity,
}: {
  gate: GateMetrics;
  offers: OfferMetrics;
  misses: MissCluster[];
  minMatchSimilarity: number;
}) {
  return (
    <Accordion multiple className="border-y">
      <AccordionItem value="gate-per-day">
        <AccordionTrigger>
          <DiagnosticLabel label="Gate evaluations per day" summary={`${gate.evaluated} turns`} />
        </AccordionTrigger>
        <AccordionContent>
          {gate.evaluated === 0 ? (
            <p className="text-sm text-muted-foreground">
              No turns evaluated in this period. Every main-thread user turn produces a row here, so
              zero means no chat traffic rather than a quiet gate.
            </p>
          ) : (
            <DailyBarChart data={gate.perDay} />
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

      <AccordionItem value="suppressed">
        <AccordionTrigger>
          <DiagnosticLabel
            label="Why offers were held back"
            summary={
              gate.suppressed.length === 0
                ? "nothing suppressed"
                : `${gate.suppressed.length} reason${gate.suppressed.length === 1 ? "" : "s"}`
            }
          />
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            The gate clearing and an offer being made are different things. This separates
            &ldquo;never cleared&rdquo; from &ldquo;cleared and we deliberately held back&rdquo;,
            which point in opposite directions when deciding whether to lower the threshold further.
          </p>
          {gate.suppressed.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing suppressed in this period.</p>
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
            Every offer resolves to one of these. Proactive against requested is the split that says
            whether the gate is doing the work or people are asking by name.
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
                proactive: {offers.proactive}
              </Badge>
              <Badge variant="outline" className="text-xs">
                requested: {offers.requested}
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
