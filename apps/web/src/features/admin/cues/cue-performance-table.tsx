"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { deleteCue } from "./actions";
import { CUE_KIND_LABELS, CUE_ORIGIN_LABELS, type CuePerformanceViewRow } from "./types";

const DELETE_TOAST = "cue-perf-delete";

type Filter = "all" | "matched" | "unconverted" | "unembedded";

/** A cue needs this many matches before its start rate says anything. Below it,
 * a 0% is one or two coin flips, not evidence — and deleting on that basis would
 * remove cues that are simply new. */
const MIN_MATCHES_FOR_JUDGEMENT = 5;

/**
 * Which cues earn their keep.
 *
 * The column that matters is `starts / matches`. A cue matched often and chosen
 * never is pulling the wrong traffic toward its technique, and can be deleted on
 * evidence rather than on taste — which is the entire reason
 * `TechniqueOfferCandidate.matchedCueId` is recorded.
 *
 * The "no conversions" filter deliberately requires a minimum match count. The
 * failure mode here is deleting a good cue that simply hasn't been seen yet, and
 * an unfiltered 0% column invites exactly that.
 */
export function CuePerformanceTable({ rows }: { rows: CuePerformanceViewRow[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("matched");
  const [pending, setPending] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CuePerformanceViewRow | null>(null);

  const filtered = useMemo(() => {
    switch (filter) {
      case "matched":
        return rows.filter((row) => row.matches > 0);
      case "unconverted":
        return rows.filter((row) => row.matches >= MIN_MATCHES_FOR_JUDGEMENT && row.starts === 0);
      case "unembedded":
        return rows.filter((row) => !row.embedded);
      default:
        return rows;
    }
  }, [rows, filter]);

  async function remove(row: CuePerformanceViewRow) {
    setPending(row.id);
    toast.loading("Deleting cue…", { id: DELETE_TOAST });
    try {
      await deleteCue(row.id);
      toast.success("Cue deleted", { id: DELETE_TOAST });
      setDeleting(null);
      router.refresh();
    } catch {
      toast.error("Failed to delete cue", { id: DELETE_TOAST });
    } finally {
      setPending(null);
    }
  }

  const filters: { key: Filter; label: string }[] = [
    { key: "matched", label: "Matched" },
    { key: "unconverted", label: `No conversions (${MIN_MATCHES_FOR_JUDGEMENT}+ matches)` },
    { key: "unembedded", label: "Not embedded" },
    { key: "all", label: "All" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {filters.map((option) => (
          <Button
            key={option.key}
            size="sm"
            variant={filter === option.key ? "default" : "outline"}
            className="text-xs"
            onClick={() => setFilter(option.key)}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {filter === "matched"
            ? "No cue has been matched in this period yet."
            : filter === "unconverted"
              ? `No cue has ${MIN_MATCHES_FOR_JUDGEMENT}+ matches and no starts — nothing to prune on evidence yet.`
              : filter === "unembedded"
                ? "Every cue is embedded."
                : "No cues."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-44">Technique</TableHead>
              <TableHead className="w-36">Register</TableHead>
              <TableHead>Cue</TableHead>
              <TableHead className="w-20 text-right">Matches</TableHead>
              <TableHead className="w-20 text-right">Starts</TableHead>
              <TableHead className="w-20 text-right">Rate</TableHead>
              <TableHead className="w-16 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="text-sm">
                  <Link
                    href={`/admin/content/technique/${row.techniqueId}`}
                    className="hover:underline"
                  >
                    {row.techniqueName}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge variant="secondary" className="text-[10px]">
                      {CUE_KIND_LABELS[row.kind]}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {CUE_ORIGIN_LABELS[row.origin]}
                    </Badge>
                    {!row.embedded && (
                      <Badge variant="destructive" className="text-[10px]">
                        No vector
                      </Badge>
                    )}
                    {!row.reviewed && (
                      <Badge variant="outline" className="text-[10px]">
                        Unreviewed
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.text}</TableCell>
                <TableCell className="text-right tabular-nums text-sm">{row.matches}</TableCell>
                <TableCell className="text-right tabular-nums text-sm">{row.starts}</TableCell>
                <TableCell className="text-right tabular-nums text-sm">
                  {row.startRateLabel}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Delete cue"
                    disabled={pending !== null}
                    onClick={() => setDeleting(row)}
                  >
                    {pending === row.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this cue?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `“${deleting.text}” — ${deleting.techniqueName}, ${deleting.matches} matches, ${deleting.starts} starts.`
                : null}{" "}
              Offers it already matched keep their history. A seeded cue will come back on the next
              reseed; an admin-authored one won&rsquo;t.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && void remove(deleting)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
