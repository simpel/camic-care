"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ProactiveTier, SuggestionPolicy } from "@repo/db";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Switch } from "@repo/ui/shadcn/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { Shimmer } from "@repo/ui/components/shimmer";
import { GroupHeading } from "./group-heading";
import { policyPatchSchema, type PolicyPatch } from "./schema";

const POLICY_TOAST = "suggestion-policy";

type NumericField =
  | "minProximity"
  | "minQualifyingTurns"
  | "minMatchSimilarity"
  | "maxResults"
  | "maxOffersPerWindow"
  | "reofferCooldownDays";

type NumericFieldSpec = {
  key: NumericField;
  label: string;
  help: string;
  step: string;
};

/**
 * The numeric settings, in the two groups you reach for separately.
 *
 * What each one does stays written out beside it — these are the things you need
 * to know to tune this safely, and a tooltip nobody opens is not where they
 * belong. But eight of them in one undifferentiated list is a wall, which is why
 * the thresholds (tuned against a measurement, changed often) now sit apart from
 * the volume caps (set once and left alone).
 */
const NUMERIC_GROUPS: {
  label: string;
  intro: string;
  fields: NumericFieldSpec[];
}[] = [
  {
    label: "Thresholds",
    intro:
      "Where the bar sits. Tune these against the measured proximity above — it is the same 0-1 scale, and the only evidence for where the bar belongs.",
    fields: [
      {
        key: "minProximity",
        label: "Min proximity",
        help: "How near a turn must come to some cue in the catalogue before an offer is even considered. Same 0-1 scale as min match similarity, and it should sit a shade below it — considering an offer must not be a higher bar than showing one. This replaced a list of affect words, which could only ever recognise phrasings someone had written down.",
        step: "0.01",
      },
      {
        key: "minMatchSimilarity",
        label: "Min match similarity",
        help: "Score a cue must reach to count as a hit. Raising it makes empty searches more common; empty is a real answer, and the card still offers a general session.",
        step: "0.01",
      },
      {
        key: "minQualifyingTurns",
        label: "Min qualifying turns",
        help: "How many of the window's turns must reach that proximity. At 1 the gate reads “something here came close”; raising it waits for the signal to recur.",
        step: "1",
      },
    ],
  },
  {
    label: "Volume",
    intro: "How much a search returns, and how often the same offer can come back around.",
    fields: [
      {
        key: "maxResults",
        label: "Max results",
        help: "Techniques returned per search, before the card trims for display.",
        step: "1",
      },
      {
        key: "maxOffersPerWindow",
        label: "Max offers per window",
        help: "Offers allowed inside one topic window. The in-window hysteresis check.",
        step: "1",
      },
      {
        key: "reofferCooldownDays",
        label: "Re-offer cooldown (days)",
        help: "Days before a technique someone dismissed or ignored can be offered again. Window hysteresis alone won't stop repetition across days.",
        step: "1",
      },
    ],
  },
];

const TIER_LABELS: Record<ProactiveTier, string> = {
  freely: "freely — in-the-moment coping skills only",
  with_context: "with_context — also techniques needing an established situation",
  on_request_only: "on_request_only — everything, including trauma-processing work",
};

/**
 * The suggestion policy, edited in place.
 *
 * Save-on-change with no submit button, matching `FeatureAssignmentsTable`: this
 * is operational config that gets tuned one number at a time while watching what
 * the next few conversations do, and a form you have to submit adds a step to
 * every iteration of that loop.
 *
 * Numeric fields save on blur rather than on change, so typing "0.35" doesn't
 * fire three writes on the way there.
 *
 * Grouped thresholds / volume / safety rather than one flat table. The two safety
 * settings are cards instead of table rows because a select and a switch in a
 * numeric table's value column needed `colSpan` hacks to fit at all — and
 * because these two decide what can reach someone who never asked, so they
 * should not look like two more numbers.
 */
export function SuggestionPolicyEditor({ policy }: { policy: SuggestionPolicy }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);

  async function save(patch: PolicyPatch, label: string) {
    const parsed = policyPatchSchema.safeParse(patch);
    if (!parsed.success) {
      // Bounds live in the schema, so the message is the schema's own — no
      // second copy of the rule to drift out of sync.
      toast.error(parsed.error.issues[0]?.message ?? `Invalid ${label}`, { id: POLICY_TOAST });
      return;
    }

    const field = Object.keys(patch)[0] ?? label;
    setPending(field);
    toast.loading(`Saving ${label}…`, { id: POLICY_TOAST });
    try {
      const res = await fetch("/api/admin/suggestions/policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      toast.success(`${label} saved — takes effect on the next turn`, { id: POLICY_TOAST });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to save ${label}`, {
        id: POLICY_TOAST,
      });
      // Re-read so a rejected value doesn't linger in the input as though it
      // had been accepted.
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {NUMERIC_GROUPS.map((group) => (
        <div key={group.label} className="flex flex-col gap-3">
          <GroupHeading>{group.label}</GroupHeading>
          <p className="text-sm text-muted-foreground">{group.intro}</p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-56">Setting</TableHead>
                <TableHead className="w-28">Value</TableHead>
                <TableHead>What it does</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.fields.map((field) => (
                <TableRow key={field.key}>
                  <TableCell className="text-sm font-medium">
                    {pending === field.key ? <Shimmer>{field.label}</Shimmer> : field.label}
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      step={field.step}
                      defaultValue={String(policy[field.key])}
                      disabled={pending !== null}
                      onBlur={(event) => {
                        const next = Number(event.target.value);
                        if (!Number.isFinite(next) || next === policy[field.key]) return;
                        void save({ [field.key]: next } as PolicyPatch, field.label);
                      }}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{field.help}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ))}

      <div className="flex flex-col gap-3">
        <GroupHeading>Safety</GroupHeading>
        <p className="text-sm text-muted-foreground">
          What makes a low threshold safe rather than reckless. Both of these change what can reach
          someone who never asked for it, so they are the two settings on this page worth being
          careful with.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3">
            <span className="text-sm font-medium">
              {pending === "proactiveTierFloor" ? (
                <Shimmer>Proactive tier floor</Shimmer>
              ) : (
                "Proactive tier floor"
              )}
            </span>
            <Select
              value={policy.proactiveTierFloor}
              disabled={pending !== null}
              onValueChange={(value) =>
                void save({ proactiveTierFloor: value as ProactiveTier }, "Proactive tier floor")
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(TIER_LABELS) as ProactiveTier[]).map((tier) => (
                  <SelectItem key={tier} value={tier}>
                    {TIER_LABELS[tier]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              The most permissive tier an <em>unprompted</em> offer may reach. This is what makes a
              low threshold safe rather than reckless — raise it and thin-signal turns can start
              surfacing work that should only ever be asked for by name.
            </p>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">
                {pending === "useUnreviewedCues" ? (
                  <Shimmer>Use unreviewed cues</Shimmer>
                ) : (
                  "Use unreviewed cues"
                )}
              </span>
              <Switch
                checked={policy.useUnreviewedCues}
                disabled={pending !== null}
                onCheckedChange={(checked) =>
                  void save({ useUnreviewedCues: checked }, "Use unreviewed cues")
                }
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Admits drafted cues into live search before anyone has read them. Off by default: at a
              low threshold, a bad cue&rsquo;s consequence lands in front of someone.
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Version {policy.version} · every save bumps it and stamps it onto subsequent gate events, so
        a before/after comparison is a filter on a version rather than a guess at which day the
        change landed.
      </p>
    </div>
  );
}
