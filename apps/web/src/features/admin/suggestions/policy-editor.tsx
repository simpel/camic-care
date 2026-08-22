import Link from "next/link";
import type { ProactiveTier, SuggestionPolicy } from "@repo/db";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { shortDate } from "@repo/ui/chat-cards";
import { GroupHeading } from "./group-heading";

type StatusField = {
  key: keyof SuggestionPolicy;
  label: string;
  help: string;
};

/**
 * The three numeric fields the nightly calibration cron is allowed to move —
 * everything else on the row is fixed. Kept apart from `FIXED_FIELDS` below
 * for the same reason the old editor grouped thresholds apart from volume:
 * these are the ones worth reading against the measured proximity above them,
 * the rest are read once and forgotten.
 */
const TUNED_FIELDS: StatusField[] = [
  {
    key: "minProximity",
    label: "Min proximity",
    help: "How near a turn must come to some cue in the catalogue before an offer is even considered. Same 0-1 scale as min match similarity, and it sits a shade below it — considering an offer must not be a higher bar than showing one.",
  },
  {
    key: "minMatchSimilarity",
    label: "Min match similarity",
    help: "Score a cue must reach to count as a hit. A vector KNN always returns neighbours, so this is what keeps “nothing in the catalogue matches” a real, distinguishable outcome.",
  },
];

/** Fixed operational config — no eval answers these numerically, so nothing
 * auto-tunes them and nothing here should invite typing over them either. */
const FIXED_FIELDS: StatusField[] = [
  {
    key: "minQualifyingTurns",
    label: "Min qualifying turns",
    help: "How many of the window's turns must reach the proximity bar. At 1 the gate reads “something here came close”.",
  },
  {
    key: "maxResults",
    label: "Max results",
    help: "Techniques returned per search, before the card trims for display.",
  },
  {
    key: "maxOffersPerWindow",
    label: "Max offers per window",
    help: "Offers allowed inside one topic window. The in-window hysteresis check.",
  },
  {
    key: "reofferCooldownDays",
    label: "Re-offer cooldown (days)",
    help: "Days before a technique someone dismissed or ignored can be offered again. Window hysteresis alone doesn't stop repetition across days.",
  },
];

const TIER_LABELS: Record<ProactiveTier, string> = {
  freely: "freely — in-the-moment coping skills only",
  with_context: "with_context — also techniques needing an established situation",
  on_request_only: "on_request_only — everything, including trauma-processing work",
};

/** `"cron:retrieval-calibration"` today; the prefix is the contract
 * (`SuggestionPolicy.updatedBy`'s doc comment), so this checks that rather
 * than the exact string in case a second automated writer is ever added. */
function isSystemWriter(updatedBy: string | null): boolean {
  return updatedBy?.startsWith("cron:") ?? false;
}

/**
 * The suggestion policy, as status rather than a form.
 *
 * This used to be eight save-on-blur fields — advanced settings an admin
 * could type a number into without necessarily understanding what it traded
 * off. Now that `/api/cron/retrieval-calibration` tunes `minProximity` and
 * `minMatchSimilarity` against a real eval every night (§6 of
 * `docs/architecture/technique-retrieval.md`), a form sitting next to a tuner
 * that can overwrite it on its own schedule is worse than no form: either it
 * silently loses an admin's edit by morning, or it fights the tuner
 * indefinitely. The other six fields never had an eval to tune them against
 * in the first place — they're either fixed operational config or (for the
 * two "Safety" fields below) settings that decide what can reach someone who
 * never asked, and those are deliberately code-owned rather than a click
 * away. Recovery from a bad value is now a deploy, or — for the two tuned
 * fields — the "Revert last calibration" operation on `/admin/operations`.
 * That tradeoff was made on purpose.
 */
export function SuggestionPolicyEditor({
  policy,
  updatedByLabel,
}: {
  policy: SuggestionPolicy;
  /** A human-readable form of `policy.updatedBy` when it names a person —
   * resolved server-side (a user id means nothing on its own) — or `null`
   * when there's nothing to resolve (no `updatedBy`, or the cron sentinel,
   * which is rendered as its own badge instead). */
  updatedByLabel: string | null;
}) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-sm">
        <span className="text-muted-foreground">Last changed by</span>
        {isSystemWriter(policy.updatedBy) ? (
          <Badge variant="secondary">nightly calibration</Badge>
        ) : (
          <span className="font-medium text-foreground">
            {updatedByLabel ?? policy.updatedBy ?? "—"}
          </span>
        )}
        <span className="text-muted-foreground">
          · {shortDate(policy.updatedAt.toISOString())} · version {policy.version}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <GroupHeading>Thresholds — auto-tuned nightly</GroupHeading>
        <p className="text-sm text-muted-foreground">
          Moved by the nightly calibration job within guardrails (a bounded band, a per-run step
          limit, a minimum-evidence floor), never by hand. The calibration history below is the
          evidence; &ldquo;Revert last calibration&rdquo; on{" "}
          <Link href="/admin/operations" className="underline">
            /admin/operations
          </Link>{" "}
          is the way back.
        </p>
        <StatusTable fields={TUNED_FIELDS} policy={policy} />
      </div>

      <div className="flex flex-col gap-3">
        <GroupHeading>Fixed — code-owned</GroupHeading>
        <p className="text-sm text-muted-foreground">
          No eval answers these numerically, so nothing tunes them automatically either. Changes
          by migration only.
        </p>
        <StatusTable fields={FIXED_FIELDS} policy={policy} />
      </div>

      <div className="flex flex-col gap-3">
        <GroupHeading>Safety — code-owned</GroupHeading>
        <p className="text-sm text-muted-foreground">
          What makes a low threshold safe rather than reckless, not a tuning knob. Both decide
          what can reach someone who never asked for it, so both change by migration only — the
          calibration cron never touches either.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3">
            <span className="text-sm font-medium">Proactive tier floor</span>
            <p className="text-sm text-foreground">{TIER_LABELS[policy.proactiveTierFloor]}</p>
            <p className="text-xs text-muted-foreground">
              The most permissive tier an <em>unprompted</em> offer may reach. This is what makes
              a low threshold safe rather than reckless — raising it would let thin-signal turns
              start surfacing work that should only ever be asked for by name.
            </p>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">Use unreviewed cues</span>
              <Badge variant={policy.useUnreviewedCues ? "default" : "secondary"}>
                {policy.useUnreviewedCues ? "on" : "off"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Admits drafted cues into live search before anyone has read them. Off by default:
              at a low threshold, a bad cue&rsquo;s consequence lands in front of someone.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusTable({ fields, policy }: { fields: StatusField[]; policy: SuggestionPolicy }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-56">Setting</TableHead>
          <TableHead className="w-32">Value</TableHead>
          <TableHead>What it does</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {fields.map((field) => (
          <TableRow key={field.key}>
            <TableCell className="text-sm font-medium">{field.label}</TableCell>
            <TableCell className="text-sm tabular-nums">{String(policy[field.key])}</TableCell>
            <TableCell className="text-xs text-muted-foreground">{field.help}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
