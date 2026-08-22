"use client";

import Link from "next/link";
import { reembedStaleCues, seedCatalogue } from "@/src/features/admin/cues/actions";
import { OperationCard, type OperationOutcome } from "./operation-card";

/** Everything the page needs to describe the current state, resolved server-side
 * so these cards are dumb prop consumers. */
export type OperationsContext = {
  cues: number;
  embeddedCues: number;
  staleCues: number;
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
  /** Every applied `SuggestionPolicyAdjustment` from whichever calibration run
   * most recently changed the policy — what "Revert last calibration" below
   * would write back. Empty when nothing has ever been applied. */
  lastCalibration: { field: string; fromValue: number; toValue: number; createdAt: string }[];
};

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
 * features and a two-entry map isn't worth coupling them over. */
const FIELD_LABELS: Record<string, string> = {
  minProximity: "Min proximity (gate bar)",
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
              "Recommends a minProximity (the gate bar) and a minMatchSimilarity — the nightly calibration cron applies these automatically within guardrails; this run is what feeds it, not a separate manual step.",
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
          Suggestion policy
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
              "Touch minQualifyingTurns, maxResults, maxOffersPerWindow, reofferCooldownDays, proactiveTierFloor or useUnreviewedCues — those are fixed operational config, not tuned by the eval.",
              "Disable the nightly calibration cron. If the eval still recommends the value this undoes, tomorrow's run can reapply it — this is a one-time correction, not an opt-out.",
              "Erase the calibration history. The reverted run's rows stay on /admin/suggestions exactly as recorded; only the live policy value changes.",
            ]}
            overwrites={
              context.lastCalibration.length > 0
                ? "the live minProximity/minMatchSimilarity values the nightly cron most recently wrote"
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
              postOperation("/api/admin/suggestions/revert-calibration", (body) => {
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
