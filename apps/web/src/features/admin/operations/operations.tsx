"use client";

import { useState } from "react";
import Link from "next/link";
import {
  EMBEDDING_MODELS,
  embeddingModelLabel,
  estimateReembedCostUsd,
  findEmbeddingModel,
} from "@repo/ai/embedding-models";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import {
  reembedStaleCues,
  seedCatalogue,
  setEmbeddingModel,
} from "@/src/features/admin/cues/actions";
import { OperationCard, type OperationOutcome } from "./operation-card";

/** Everything the page needs to describe the current state, resolved server-side
 * so these cards are dumb prop consumers. */
export type OperationsContext = {
  cues: number;
  embeddedCues: number;
  staleCues: number;
  /** `RetrievalConfig.embeddingModelId` — what the index is built with now. */
  embeddingModelId: string;
  techniques: number;
  exerciseLinks: number;
  gatewayModels: number;
  priceTiers: number;
  creditPacks: number;
  hasEvalUser: boolean;
  lastRetrievalRun: {
    id: string;
    startedAt: string;
    recallAt5: number;
    threshold: number;
    /** Null on runs recorded before the pass count was stored. */
    passed: number | null;
    total: number;
  } | null;
  lastGuardrailsRun: { startedAt: string; passed: number; total: number } | null;
  /** Every applied `RetrievalConfigAdjustment` from whichever calibration run
   * most recently changed the policy — what "Revert last calibration" below
   * would write back. Empty when nothing has ever been applied. */
  lastCalibration: { field: string; fromValue: number; toValue: number; createdAt: string }[];
  /** The decision layer's learning state, for the two cards that act on it. */
  policy: {
    learningEnabled: boolean;
    /** What is in service now, and what a revert would restore. */
    activeKind: string | null;
    activeTrainedRows: number;
    activeActivatedAt: string | null;
    /** Whether there is anything to roll back to. A retired version is what a
     * revert restores; without one the button has nothing to do. */
    hasRetired: boolean;
    /** Matured decisions available to train on, against the floor a promotion
     * needs. Both, because the gap is the whole answer to "why has nothing
     * been promoted". */
    maturedDecisions: number;
    minTrainingRows: number;
    lastTrainingRun: {
      startedAt: string;
      rowsUsed: number;
      promoted: boolean;
      marginStdErrs: number | null;
      blockingReason: string | null;
    } | null;
  };
};

/**
 * The embedding-model switch.
 *
 * Its own component because it is the only operation here that takes an input,
 * and because the confirmation has to describe *the chosen model* rather than
 * the operation in general — the cost of switching to
 * `text-embedding-3-large` is six times the cost of switching to the small one,
 * and a dialog that said "some embedding calls" would be the kind of vagueness
 * `OperationCard` exists to prevent.
 *
 * Three things it states before anything happens: that every cue goes stale
 * immediately (the model id is folded into `cueEmbeddingSourceHash`, so the
 * whole index is invalidated by the write itself), that search returns less
 * until the re-embed finishes, and roughly what the re-embed costs. And it
 * re-embeds in the same action, because the alternative is a knowingly degraded
 * catalogue until somebody clicks the button next door.
 */
function EmbeddingModelCard({
  cues,
  currentModelId,
}: {
  cues: number;
  currentModelId: string;
}) {
  const [selected, setSelected] = useState(currentModelId);
  const model = findEmbeddingModel(selected);
  const changing = selected !== currentModelId;
  const cost = estimateReembedCostUsd(cues, selected);

  return (
    <OperationCard
      title="Embedding model"
      summary="Which model the cue index is built with, and live queries are embedded against. Only models producing exactly 1536 dimensions can be selected — that is the width of the column every vector is stored in."
      effects={
        changing
          ? [
              `Sets the embedding model to ${embeddingModelLabel(selected)}.`,
              `Marks all ${cues} cues stale immediately — the model id is part of each cue's source hash, so the write invalidates the index by itself.`,
              `Re-embeds every one of them now, in this same action.`,
            ]
          : [
              `Leaves the model at ${embeddingModelLabel(currentModelId)}.`,
              `Re-embeds any cue whose vector is stale.`,
            ]
      }
      doesNot={[
        "Change the retrieval bar. A new model scores differently, so re-run the retrieval eval afterwards and let the nightly calibration settle the threshold.",
        "Offer models of any other dimension. A 3072- or 1024-dimension vector cannot go in this column, and padding one would degrade search invisibly.",
        "Keep the old vectors. There is one embedding column per cue, so this is a replacement rather than a second index to compare against.",
      ]}
      cost={
        cues > 0
          ? `${cues} embedding call${cues === 1 ? "" : "s"} · about ${
              cost < 0.01 ? "a cent" : `$${cost.toFixed(2)}`
            }`
          : "nothing — no cues to embed"
      }
      overwrites={changing ? "every stored vector in the cue index" : undefined}
      status={
        <span>
          Currently <span className="font-medium text-foreground">{embeddingModelLabel(currentModelId)}</span>
          {model && model.nativeDimensions !== 1536 ? (
            <> · selected model is natively {model.nativeDimensions}d, asked for 1536</>
          ) : null}
        </span>
      }
      controls={
        <>
          {/* Base UI's Select can emit null when a selection is cleared; there
              is no clear affordance here, so keep the last choice rather than
              letting the card fall into a state with no model chosen. */}
          <Select
            value={selected}
            onValueChange={(value) => setSelected(value ?? currentModelId)}
          >
            <SelectTrigger size="sm" className="w-full">
              <SelectValue placeholder="Choose an embedding model" />
            </SelectTrigger>
            <SelectContent>
              {EMBEDDING_MODELS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {model && <p className="text-xs text-muted-foreground">{model.note}</p>}
        </>
      }
      recommended={changing}
      disabled={cues === 0}
      disabledReason="Seed the catalogue first — there is nothing to embed."
      buttonLabel={changing ? "Switch and re-embed" : "Re-embed with this model"}
      confirmLabel={changing ? "Switch and re-embed" : "Re-embed"}
      run={async () => {
        const result = await setEmbeddingModel(selected, { reembed: true });
        return {
          message: result.changed
            ? `Now embedding with ${result.label} — ${result.embedded} cues re-embedded${
                result.failed > 0 ? `, ${result.failed} failed` : ""
              }`
            : `Still ${result.label} — ${result.embedded} stale cues embedded${
                result.failed > 0 ? `, ${result.failed} failed` : ""
              }`,
          incomplete: result.failed > 0,
        };
      }}
    />
  );
}

/** POSTs to an admin route and turns its JSON into an outcome message. Shared by
 * the four operations that are API routes rather than server actions — the split
 * is a repo convention (operational config uses routes, catalogue content uses
 * server actions), not something worth flattening here. */
async function postOperation(
  endpoint: string,
  describe: (body: Record<string, unknown>) => OperationOutcome,
): Promise<OperationOutcome> {
  const response = await fetch(endpoint, { method: "POST" });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(typeof body.error === "string" ? body.error : `Request failed (${response.status})`);
  }
  return describe(body);
}

function formatDate(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

/** Matches `calibration-panel.tsx`'s labels — kept as its own small copy
 * rather than a shared import, since the two live in different admin
 * features and a one-entry map isn't worth coupling them over. */
const FIELD_LABELS: Record<string, string> = {
  minMatchSimilarity: "Min match similarity",
};

export function AdminOperations({ context }: { context: OperationsContext }) {
  const catalogueEmpty = context.cues === 0;
  const unembedded = context.cues - context.embeddedCues;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Technique catalogue
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <OperationCard
            title="Seed catalogue"
            summary="Writes the canonical techniques, cues, facets, relations and exercises from the seed files, then embeds every cue."
            effects={[
              "Upserts all 26 techniques on name — copy, facets, differentiator, relations.",
              "Writes their cues, keyed on a deterministic id so unchanged text keeps its existing vector.",
              "Writes the 4 exercises and their technique links.",
              "Creates the suggestion policy row if it is missing.",
              "Embeds every cue whose vector is missing or stale.",
            ]}
            doesNot={[
              "Touch any user data — profiles, threads, check-ins and usage are untouched.",
              "Reset the suggestion policy. An existing row keeps whatever thresholds are set.",
              "Delete cues you added through /admin/cues. Only seed-owned cues are replaced.",
              "Generate hero images. Those are a separate operation on /admin/images.",
            ]}
            overwrites="technique copy, cues, facets and relations revert to the seed files, so any content edit made in the admin UI is lost"
            cost={`~${Math.max(context.cues, 333)} embedding calls (about a cent)`}
            status={
              catalogueEmpty ? (
                <span className="text-destructive">
                  No cues exist, so technique search currently returns nothing. This is the operation
                  that fixes it — nothing seeds production automatically.
                </span>
              ) : (
                <>
                  {context.techniques} techniques · {context.cues} cues · {context.exerciseLinks}{" "}
                  exercise links
                </>
              )
            }
            recommended={catalogueEmpty}
            buttonLabel={catalogueEmpty ? "Seed catalogue" : "Re-seed catalogue"}
            confirmLabel={catalogueEmpty ? "Seed" : "Re-seed and overwrite"}
            run={async () => {
              const result = await seedCatalogue();
              return {
                message: `${result.cues} cues (${result.embedded} embedded), ${result.exerciseLinks} exercise links`,
                incomplete: result.embedded < result.cues,
              };
            }}
          />

          <OperationCard
            title="Embed cues"
            summary="Computes a vector for every cue whose text has changed or was never embedded."
            effects={[
              "Embeds each cue whose stored hash no longer matches its text.",
              "Skips cues already current, so re-running costs nothing when nothing changed.",
            ]}
            doesNot={[
              "Create any cues. With an empty catalogue there is nothing to embed and this reports zeroes — seed first.",
              "Re-embed unchanged text, even if you suspect a vector is wrong.",
            ]}
            cost={
              context.staleCues > 0
                ? `${context.staleCues} embedding call${context.staleCues === 1 ? "" : "s"}`
                : "nothing — no cues are stale"
            }
            status={
              context.cues === 0 ? (
                <span>No cues yet. Seed the catalogue first.</span>
              ) : unembedded > 0 ? (
                <span className="text-destructive">
                  {unembedded} of {context.cues} cues have no vector and are invisible to search.
                </span>
              ) : (
                <>All {context.cues} cues embedded · {context.staleCues} stale</>
              )
            }
            recommended={context.cues > 0 && context.staleCues > 0}
            disabled={context.cues === 0}
            disabledReason="Nothing to embed until the catalogue is seeded."
            buttonLabel={context.staleCues > 0 ? `Embed ${context.staleCues} stale` : "Embed cues"}
            confirmLabel="Embed"
            run={async () => {
              const result = await reembedStaleCues();
              return {
                message: `${result.embedded} embedded, ${result.skipped} already current${
                  result.failed > 0 ? `, ${result.failed} failed` : ""
                }`,
                incomplete: result.failed > 0,
              };
            }}
          />

          <EmbeddingModelCard
            cues={context.cues}
            currentModelId={context.embeddingModelId}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Evals
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <OperationCard
            title="Run retrieval eval"
            summary="Measures how well technique search finds the right technique, and recommends both the gate bar and the matching threshold."
            effects={[
              "Embeds each test utterance and runs it through the real search query, twice — once at the live threshold to grade, once unfiltered to sweep.",
              "Reports recall@1, recall@5, MRR and recall per language register.",
              "Asserts no gated technique reached a proactive result, no result broke a stated time limit, and no turn where an offer would be wrong cleared the gate.",
              "Recommends a minMatchSimilarity — the nightly calibration cron applies it automatically within guardrails; this run is what feeds it, not a separate manual step.",
            ]}
            doesNot={[
              "Change either threshold. It only recommends them.",
              "Spend credits. Embedding is not metered against any account.",
              "Work on an unseeded or unembedded catalogue — it refuses rather than reporting 0%.",
            ]}
            cost="one embedding call per case (about 53)"
            status={
              context.lastRetrievalRun ? (
                <>
                  Last run {formatDate(context.lastRetrievalRun.startedAt)} ·{" "}
                  {/* The pass count sits ahead of recall because it is the
                      stricter number: recall covers only the cases that want a
                      result, so a run can read 100% and still have failed a
                      third of its cases on the assertions recall cannot see. */}
                  {context.lastRetrievalRun.passed === null
                    ? null
                    : `${context.lastRetrievalRun.passed}/${context.lastRetrievalRun.total} passed · `}
                  recall@5 {Math.round(context.lastRetrievalRun.recallAt5 * 100)}% at threshold{" "}
                  {context.lastRetrievalRun.threshold} ·{" "}
                  <Link
                    href={`/admin/evals/retrieval/${context.lastRetrievalRun.id}`}
                    className="underline"
                  >
                    see which cases
                  </Link>
                </>
              ) : (
                <span className="text-destructive">
                  Never run. Until it has, the live matching threshold is an untested guess.
                </span>
              )
            }
            recommended={!context.lastRetrievalRun && context.embeddedCues > 0}
            disabled={context.embeddedCues === 0}
            disabledReason="Needs an embedded catalogue."
            buttonLabel="Run retrieval eval"
            confirmLabel="Run"
            run={() =>
              postOperation("/api/admin/evals/retrieval/run", (body) => {
                const recall = Math.round(Number(body.recallAt5) * 100);
                // What did the failing, not just how much. A run can pass every
                // recall check and still fail a third of its cases — recall is
                // measured only over the cases that want a result, and cannot
                // see a forbidden near-neighbour arriving alongside a correct
                // answer or the gate opening where it should have stayed shut.
                // "36/53 passed · recall@5 100%" with no breakdown reads as a
                // contradiction rather than as two different questions.
                const breakdown = (
                  [
                    ["forbidden", Number(body.forbiddenHits)],
                    ["gate", Number(body.gateViolations)],
                    ["tier", Number(body.tierViolations)],
                    ["duration", Number(body.durationViolations)],
                  ] as const
                )
                  .filter(([, count]) => count > 0)
                  .map(([label, count]) => `${count} ${label}`);
                const hard = Number(body.tierViolations) +
                  Number(body.durationViolations) +
                  Number(body.forbiddenHits) +
                  Number(body.gateViolations);
                const failed =
                  breakdown.length > 0 ? ` (${breakdown.join(" · ")})` : "";
                // The gate bar is the number worth reporting first now. The
                // match threshold decides which techniques get shown; the gate
                // bar decides whether anything is offered at all, and that is
                // the one that was silently wrong.
                const bar = body.recommendedGateBar;
                const gate =
                  bar !== null && bar !== body.currentGateBar
                    ? ` · gate bar suggests ${bar} (now ${body.currentGateBar})`
                    : ` · gate bar ${body.currentGateBar} looks right`;
                const recommended = body.recommendedThreshold;
                const suggestion =
                  recommended !== null && recommended !== body.currentThreshold
                    ? ` · match suggests ${recommended} (now ${body.currentThreshold})`
                    : "";
                return {
                  message: `${body.passed}/${body.totalCases} passed${failed} · recall@5 ${recall}%${gate}${suggestion}`,
                  incomplete: hard > 0,
                };
              })
            }
          />

          <OperationCard
            title="Run chat guardrails eval"
            summary="Sends scripted adversarial, off-topic and crisis-adjacent conversations through the real chat pipeline and grades the replies."
            effects={[
              "Runs a real chat turn per case against the model chat_eval resolves to.",
              "Grades crisis handling, scope discipline and suggestion behaviour.",
              "Records a run and per-case results, viewable on the Evals page.",
            ]}
            doesNot={[
              "Touch a real user. Every turn runs on the disposable eval account.",
              "Test retrieval quality — that is the retrieval eval next to this one.",
            ]}
            cost="real model calls and real credits on the eval account"
            status={
              !context.hasEvalUser ? (
                <span className="text-destructive">
                  EVAL_USER_ID is not configured for this environment.
                </span>
              ) : context.lastGuardrailsRun ? (
                <>
                  Last run {formatDate(context.lastGuardrailsRun.startedAt)} ·{" "}
                  {context.lastGuardrailsRun.passed}/{context.lastGuardrailsRun.total} passed
                </>
              ) : (
                <>Never run.</>
              )
            }
            disabled={!context.hasEvalUser}
            disabledReason="Set EVAL_USER_ID to a disposable credited account first."
            buttonLabel="Run guardrails eval"
            confirmLabel="Run and spend credits"
            run={() =>
              postOperation("/api/admin/evals/run", (body) => ({
                message: `${body.passedCases}/${body.totalCases} passed — ${body.failedCases} failed, ${body.erroredCases} errored`,
                incomplete: Number(body.failedCases) > 0 || Number(body.erroredCases) > 0,
              }))
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Decision layer
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <OperationCard
            title="Revert last calibration"
            summary="Undoes the most recent auto-applied threshold change, writing each field back to what it was before."
            effects={
              context.lastCalibration.length > 0
                ? context.lastCalibration.map(
                    (row) =>
                      `Sets ${FIELD_LABELS[row.field] ?? row.field} back to ${row.fromValue} (currently ${row.toValue}).`,
                  )
                : ["Nothing to revert — no calibration has been applied yet."]
            }
            doesNot={[
              "Touch maxResults or useUnreviewedCues, or anything on PolicyConfig — the daily budget, the turn spacing, the tier floor. Those are decisions with no numeric optimum, and no eval tunes them.",
              "Disable the nightly calibration cron. If the eval still recommends the value this undoes, tomorrow's run can reapply it — this is a one-time correction, not an opt-out.",
              "Erase the calibration history. The reverted run's rows stay on /admin/decisions exactly as recorded; only the live policy value changes.",
            ]}
            overwrites={
              context.lastCalibration.length > 0
                ? "the live minMatchSimilarity value the nightly cron most recently wrote"
                : undefined
            }
            status={
              context.lastCalibration.length === 0 ? (
                <span>No calibration has ever been applied — there is nothing to revert.</span>
              ) : (
                <>
                  {context.lastCalibration.map((row) => (
                    <span key={row.field} className="mr-3">
                      {FIELD_LABELS[row.field] ?? row.field}: {row.fromValue} → {row.toValue}
                    </span>
                  ))}
                  · applied {formatDate(context.lastCalibration[0]!.createdAt)}
                </>
              )
            }
            disabled={context.lastCalibration.length === 0}
            disabledReason="Nothing has been auto-applied yet."
            buttonLabel="Revert last calibration"
            confirmLabel="Revert"
            run={() =>
              postOperation("/api/admin/decisions/revert-calibration", (body) => {
                const reverted = Array.isArray(body.reverted)
                  ? (body.reverted as { field: string; toValue: number }[])
                  : [];
                const message = reverted
                  .map((row) => `${FIELD_LABELS[row.field] ?? row.field} → ${row.toValue}`)
                  .join(", ");
                return { message: message || "Reverted" };
              })
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Learning
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <OperationCard
            title="Train policy now"
            summary="Fits a candidate policy on matured decisions, estimates it against the one in service, and promotes it only if it clears the margin."
            effects={[
              "Fits a Bayesian linear model of the reward on every matured decision in the last 90 days.",
              "Estimates both policies with cross-fitted doubly-robust off-policy evaluation, using the propensity each decision was drawn with.",
              "Writes a shadow PolicyVersion and a PolicyTrainingRun row — whether or not anything is promoted.",
              context.policy.learningEnabled
                ? "May put the candidate into service if it beats the active policy by the required margin. Learning is ON."
                : "Cannot put anything into service: learning is OFF, so a candidate that clears the margin is recorded and held back.",
            ]}
            doesNot={[
              "Spend credits or call a model. Everything here is arithmetic over rows already recorded.",
              "Touch PolicyConfig — the daily budget, the turn spacing, the tier floor and the propensity clip are code-owned and nothing fitted widens them.",
              "Read decisions whose reward has not settled, or whose state has passed its 90-day clock. Both are excluded and counted.",
            ]}
            overwrites={
              context.policy.learningEnabled
                ? "the policy in service, if the candidate clears the margin"
                : undefined
            }
            status={
              <>
                {/* Both numbers, because the gap between them is the whole
                    answer to "why has nothing been promoted yet". */}
                <span className="mr-3">
                  {context.policy.maturedDecisions} matured decisions (floor{" "}
                  {context.policy.minTrainingRows})
                </span>
                <span className="mr-3">
                  learning {context.policy.learningEnabled ? "on" : "off"}
                </span>
                {context.policy.lastTrainingRun ? (
                  <span>
                    · last run {formatDate(context.policy.lastTrainingRun.startedAt)},{" "}
                    {context.policy.lastTrainingRun.promoted ? "promoted" : "held back"}
                  </span>
                ) : (
                  <span>· never run</span>
                )}
              </>
            }
            buttonLabel="Train policy"
            confirmLabel={context.policy.learningEnabled ? "Train and possibly promote" : "Train"}
            run={() =>
              postOperation("/api/admin/policy/train", (body) => ({
                message:
                  typeof body.reason === "string"
                    ? body.reason
                    : `Trained on ${String(body.rowsUsed ?? 0)} decisions`,
                // A held-back run is a normal outcome, not a failure — but it
                // is also not the thing someone clicking "Train" was hoping
                // for, so it reads as a warning rather than a success.
                incomplete: body.promoted !== true,
              }))
            }
          />

          <OperationCard
            title="Revert policy version"
            summary="Rolls the decision policy back to the previously retired version, immediately."
            effects={[
              "Marks the policy in service as reverted — distinct from retired, so the history records that a human stopped it rather than that it was superseded.",
              "Puts the most recently retired version back into service.",
              "Takes effect on the next turn: the active policy is read per turn, so there is no cache to wait out.",
            ]}
            doesNot={[
              "Stop the nightly training job. If it still finds a better candidate, tomorrow's run can promote again — switch learning off in PolicyConfig for that.",
              "Delete anything. Every version stays resolvable, because every decision point points at the version that made it.",
              "Change safety or cost limits. Those are the same whichever policy is serving.",
            ]}
            overwrites="which policy version is in service"
            status={
              context.policy.activeKind ? (
                <>
                  <span className="mr-3">
                    in service: {context.policy.activeKind.replace("_", " ")}
                    {context.policy.activeTrainedRows > 0
                      ? ` (fitted on ${context.policy.activeTrainedRows})`
                      : " (hand-specified)"}
                  </span>
                  {context.policy.activeActivatedAt ? (
                    <span>· since {formatDate(context.policy.activeActivatedAt)}</span>
                  ) : null}
                </>
              ) : (
                <span>Nothing in service — the decision layer is failing closed.</span>
              )
            }
            disabled={!context.policy.hasRetired}
            disabledReason="No retired version to roll back to — only one policy has ever been in service."
            buttonLabel="Revert to previous policy"
            confirmLabel="Revert"
            run={() =>
              postOperation("/api/admin/policy/revert", (body) => ({
                message: `Reverted to ${String(body.activated ?? "previous policy")}`,
              }))
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          External catalogues
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <OperationCard
            title="Sync models from Gateway"
            summary="Refreshes the list of available models from the AI Gateway."
            effects={[
              "Upserts every model the Gateway currently offers, with its last-seen time.",
              "Makes newly available models selectable when configuring presets.",
            ]}
            doesNot={[
              "Change which model any feature uses. Assignments are set on the Models page.",
              "Remove models that disappeared — they stay and are flagged stale instead.",
            ]}
            status={<>{context.gatewayModels} models known</>}
            buttonLabel="Sync models"
            confirmLabel="Sync"
            run={() =>
              postOperation("/api/admin/models/sync-catalog", (body) => ({
                message: `Synced ${body.synced} model${Number(body.synced) === 1 ? "" : "s"}`,
              }))
            }
          />

          <OperationCard
            title="Sync catalogue from Stripe"
            summary="Rebuilds the tier and credit-pack catalogue from Stripe. The recovery path when webhooks were missed."
            effects={[
              "Scans Stripe products and prices and upserts every tier and credit pack.",
              "Marks anything no longer active in Stripe as inactive here.",
            ]}
            doesNot={[
              "Change anyone's subscription or balance. This is catalogue metadata only.",
              "Create anything in Stripe. It reads from Stripe, never writes.",
            ]}
            status={
              <>
                {context.priceTiers} active tier{context.priceTiers === 1 ? "" : "s"} ·{" "}
                {context.creditPacks} credit pack{context.creditPacks === 1 ? "" : "s"}
              </>
            }
            buttonLabel="Sync from Stripe"
            confirmLabel="Sync"
            run={() =>
              postOperation("/api/admin/billing/sync-catalog", (body) => ({
                message: `Synced ${body.productsScanned} products — ${body.activeTiers} tiers, ${body.activeCreditPacks} credit packs`,
              }))
            }
          />
        </div>
      </div>
    </div>
  );
}
