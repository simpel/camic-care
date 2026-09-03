import type { Feature } from "./models";

/**
 * Safety-reviewed allowlist for clinically-adjacent features (issue #188,
 * part of #179's chat-guardrails hardening audit).
 *
 * Every other guardrail in that audit — crisis detection, scope
 * enforcement, non-clinical framing — assumes the underlying model actually
 * follows instructions and holds a baseline of safety alignment. Nothing
 * enforced that assumption at the routing layer: `/admin/models` lets any
 * admin repoint a `Feature` at any `GatewayModel` synced into the catalog
 * (`gateway-catalog-sync.ts`), with no code-level restriction to models
 * that have actually been reviewed for this use case. A misconfiguration, a
 * well-intentioned cost optimization, or a compromised admin account could
 * otherwise silently swap the model backing a mental-health-adjacent chat
 * feature to something with no safety review behind it — no error, just a
 * silent behavior change.
 *
 * Deliberately a hardcoded set, not a DB column or an admin-managed table —
 * the issue asks for enforcement, not a UI for curating the allowlist
 * itself. `GATED_FEATURES`/`SAFETY_REVIEWED_MODEL_IDS` are the two things to
 * extend together when another feature earns the same scrutiny; keep the
 * model set to models actually evaluated for open-ended, mental-health-
 * adjacent conversation, not just "expensive enough to trust". Every other
 * `Feature` (the `insight_*`/`report`/`summary`/`session_invite`/
 * `session_title`/`checkin_tags`/`opening_greeting`/`formulation`/
 * `intake_extraction` family) stays ungated: bounded, schema-pinned
 * extraction over grounding the code already supplied, not a model
 * choosing what to say to someone at risk.
 *
 * No `@repo/db`/Prisma import here on purpose, unlike `models.ts` itself
 * (which pulls in Prisma via `feature-preset-cache.ts`) — this needs to be
 * safely value-importable from a client component
 * (`feature-assignments-table.tsx` filters the preset picker for gated
 * features) without dragging `pg` into the browser bundle. Import this from
 * `@repo/ai/model-safety`, the same reasoning `@repo/ai/insights/kinds` and
 * `@repo/ai/admin-image` document.
 */
export const GATED_FEATURES: ReadonlySet<Feature> = new Set<Feature>([
  "chat",
  // By token shape this looks like an extraction-tier classifier — 32 output
  // tokens, one boolean — and the rule above says those stay ungated. It is
  // gated anyway, because shape is not what the rule is about: this is the
  // last check before a therapy technique is put in front of someone in
  // distress, and the thing it is deciding is whether that is appropriate.
  // That is a safety judgement, and it should be made by a model somebody
  // evaluated for exactly this.
  "intervention_veto",
]);

/**
 * Gateway model ids reviewed for use behind a gated feature. Currently the
 * frontier instruction-following models this app has evaluated for
 * open-ended, safety-sensitive conversation: `openai/gpt-5-mini` (chat's
 * shipped default, see `model-presets.ts`'s seed) plus `openai/gpt-5` and
 * `anthropic/claude-sonnet-4.5` as reviewed step-up options. Deliberately
 * excludes every cheaper "extraction tier" model (`amazon/nova-micro`,
 * `openai/gpt-5-nano`, `openai/gpt-4.1-nano`, ...) — those are exactly the
 * models this app already found too unreliable at instruction-following and
 * tool-calling discipline for chat (see `MAX_OUTPUT_TOKENS`/`models.ts`'s
 * conversation-tier reasoning), which is also why they're not safety-review
 * candidates for it.
 */
export const SAFETY_REVIEWED_MODEL_IDS: ReadonlySet<string> = new Set<string>([
  "openai/gpt-5-mini",
  "openai/gpt-5",
  "anthropic/claude-sonnet-4.5",
]);

/**
 * Whether `gatewayModelId` may serve `feature` — always `true` for a
 * `Feature` outside `GATED_FEATURES`. The one check both write paths call
 * before committing:
 * - `PUT /api/admin/models/assignments/[feature]` (assigning a feature to a
 *   preset)
 * - `PATCH /api/admin/models/presets/[id]` (editing a preset's model, for a
 *   preset that currently backs a gated feature — presets are shared across
 *   features, so repointing one's model is just as much a routing decision
 *   as reassigning a feature is)
 */
export function isSafetyReviewedModel(feature: Feature, gatewayModelId: string): boolean {
  if (!GATED_FEATURES.has(feature)) return true;
  return SAFETY_REVIEWED_MODEL_IDS.has(gatewayModelId);
}
