import Link from "next/link";
import type { PolicyConfig, ProactiveTier, RetrievalConfig } from "@repo/db";
import type { PolicyVersionSummary } from "@repo/db/queries";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { embeddingModelLabel } from "@repo/ai/embedding-models";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { shortDate } from "@repo/ui/chat-cards";
import { GroupHeading } from "./group-heading";

type StatusField = {
  label: string;
  value: string;
  help: string;
};

const TIER_LABELS: Record<ProactiveTier, string> = {
  freely: "freely — in-the-moment coping skills only",
  with_context: "with_context — also techniques needing an established situation",
  on_request_only: "on_request_only — everything, including trauma-processing work",
};

/** `"cron:retrieval-calibration"` today; the prefix is the contract
 * (`RetrievalConfig.updatedBy`'s doc comment), so this checks that rather than
 * the exact string in case a second automated writer is ever added. */
function isSystemWriter(updatedBy: string | null): boolean {
  return updatedBy?.startsWith("cron:") ?? false;
}

/**
 * Configuration as status, never a form.
 *
 * This was once eight save-on-blur fields — advanced settings an admin could
 * type a number into without necessarily understanding what they traded off.
 * A form sitting next to a job that can overwrite it on its own schedule is
 * worse than no form: either it silently loses an admin's edit by morning, or
 * it fights the tuner indefinitely. That tradeoff was made on purpose and
 * still holds.
 *
 * What the split now makes visible is that these are three different kinds of
 * thing that only looked alike when they shared a row:
 *
 * - **The retrieval bar** has a ground truth — 53 labelled cases — so a nightly
 *   sweep moves it within guardrails. Recovery is "Revert last calibration".
 * - **Safety and cost limits** have no numeric optimum. How many times a day it
 *   is acceptable to interrupt someone is a decision, not an optimum, so it
 *   changes by migration.
 * - **Preferences** are neither, and are not configured at all: they are
 *   learned into a policy version from what happened afterwards.
 */
export function ConfigStatus({
  retrieval,
  policy,
  activeVersion,
  updatedByLabel,
}: {
  retrieval: RetrievalConfig;
  policy: PolicyConfig;
  activeVersion: PolicyVersionSummary | null;
  /** A human-readable form of `retrieval.updatedBy` when it names a person —
   * resolved server-side (a user id means nothing on its own) — or `null` when
   * there's nothing to resolve (no `updatedBy`, or the cron sentinel, which is
   * rendered as its own badge instead). */
  updatedByLabel: string | null;
}) {
  const tunedFields: StatusField[] = [
    {
      label: "Min match similarity",
      value: String(retrieval.minMatchSimilarity),
      help: "Score a cue must reach to count as a hit. A vector KNN always returns neighbours, so this is what keeps “nothing matches” a real, distinguishable outcome.",
    },
  ];

  const costFields: StatusField[] = [
    {
      label: "Max offers per day",
      value: String(policy.maxOffersPerDay),
      help: "The cost bound, and the only thing between a near-uniform policy and interrupting someone constantly. Also caps paid appropriateness checks, since any decision reaching one spends a slot whether it blocks or not.",
    },
    {
      label: "Min turns between offers",
      value: String(policy.minTurnsBetweenOffers),
      help: "So a day's budget cannot be spent in three consecutive turns. Scoped to the current day, because “turns since” stops meaning anything across a night's sleep.",
    },
    {
      label: "Dosage half-life (turns)",
      value: String(policy.dosageHalfLifeTurns),
      help: "How fast recent offers stop weighing on the burden term. Habituation recovers, so a burst last week should not read as a burst now.",
    },
    {
      label: "Re-offer cooldown (days)",
      value: String(policy.reofferCooldownDays),
      help: "Days before a technique someone dismissed or ignored can be offered unprompted again. A hard exclusion rather than a penalty — but only on unprompted retrieval, so asking for it by name still finds it.",
    },
    {
      label: "Propensity clip",
      value: `${policy.propensityFloor} – ${policy.propensityCeiling}`,
      help: "Bounds on offering at all, then on which offer. Every arm keeps a strictly positive share, because an arm the policy dislikes would otherwise disappear from the data and its estimate could never be corrected — a system becoming certain of something because it stopped looking. The bound is on the decision rather than on each arm's share of it, so retrieving more candidates cannot mechanically raise the offer rate.",
    },
    {
      label: "Exploration temper",
      value: String(policy.explorationTemper),
      help: "How much of the fitted posterior's spread the draw actually explores. Below 1 because an offer is not free: at this daily budget a slot spent exploring is a slot the best moment later that day cannot use, so the cost of exploring is the value of the forgone offer. Set from the policy simulator. The clip above is downstream, so even at 0 every arm stays observable.",
    },
    {
      label: "Max results",
      value: String(retrieval.maxResults),
      help: "Techniques retrieved per decision, before the policy draws one.",
    },
    {
      label: "Embedding model",
      value: embeddingModelLabel(retrieval.embeddingModelId),
      help: "What the cue index is built with, and live queries are embedded against. Only models producing exactly 1536 dimensions can be selected — that is the width of the column every vector is stored in. Changing it marks every cue stale by itself, because the model id is folded into each cue's source hash; /admin/operations switches it and re-embeds in one action.",
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-sm">
        <span className="text-muted-foreground">Last changed by</span>
        {isSystemWriter(retrieval.updatedBy) ? (
          <Badge variant="secondary">nightly calibration</Badge>
        ) : (
          <span className="font-medium text-foreground">
            {updatedByLabel ?? retrieval.updatedBy ?? "—"}
          </span>
        )}
        <span className="text-muted-foreground">
          · {shortDate(retrieval.updatedAt.toISOString())} · config v{retrieval.version}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <GroupHeading>Retrieval — auto-tuned nightly</GroupHeading>
        <p className="text-sm text-muted-foreground">
          Moved by the nightly job within guardrails (a bounded band, a per-run step limit, a
          minimum-evidence floor), never by hand. The calibration history below is the evidence;
          &ldquo;Revert last calibration&rdquo; on{" "}
          <Link href="/admin/operations" className="underline">
            /admin/operations
          </Link>{" "}
          is the way back.
        </p>
        <StatusTable fields={tunedFields} />
      </div>

      <div className="flex flex-col gap-3">
        <GroupHeading>Safety and cost — code-owned</GroupHeading>
        <p className="text-sm text-muted-foreground">
          No eval answers these numerically, because they are not optima: how often it is
          acceptable to interrupt someone is a decision. Changes by migration only, and nothing
          learned ever widens them.
        </p>
        <StatusTable fields={costFields} />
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
            <p className="text-sm text-foreground">
              {TIER_LABELS[policy.proactiveTierFloor as ProactiveTier]}
            </p>
            <p className="text-xs text-muted-foreground">
              The most permissive tier an <em>unprompted</em> offer may reach. This is what makes
              acting on thin signal safe rather than reckless — raising it would let a vague turn
              start surfacing work that should only ever be asked for by name.
            </p>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">Use unreviewed cues</span>
              <Badge variant={retrieval.useUnreviewedCues ? "default" : "secondary"}>
                {retrieval.useUnreviewedCues ? "on" : "off"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Admits drafted cues into live search before anyone has read them. Off by default:
              a bad cue&rsquo;s consequence lands in front of someone.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <GroupHeading>Preferences — learned</GroupHeading>
        <p className="text-sm text-muted-foreground">
          Not configured at all. Which technique suits which moment is fitted from what happened
          afterwards, into a versioned policy — so there is nothing here to set, only a record of
          which version is answering.
        </p>
        <div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3">
          {activeVersion ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{activeVersion.kind.replace("_", " ")}</span>
                <Badge variant="secondary">
                  {policy.learningEnabled ? "learning on" : "learning off"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  fitted on {activeVersion.trainedRows} decisions · needs{" "}
                  {policy.minTrainingRows} to promote
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{activeVersion.notes}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No policy is in service, so no turn is deciding anything. That is a seeding problem
              rather than a setting — see /admin/operations.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusTable({ fields }: { fields: StatusField[] }) {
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
          <TableRow key={field.label}>
            <TableCell className="text-sm font-medium">{field.label}</TableCell>
            <TableCell className="text-sm tabular-nums">{field.value}</TableCell>
            <TableCell className="text-xs text-muted-foreground">{field.help}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
