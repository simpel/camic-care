import { refreshSuggestionPolicyCache } from "@repo/ai";
import {
  lastAppliedSuggestionPolicyCalibration,
  updateSuggestionPolicy,
  type UpdateSuggestionPolicyInput,
} from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

/**
 * "Revert last calibration" — the one write path left for `SuggestionPolicy`
 * now that `policyPatchSchema`/`savePolicyPatch`/the field editor are gone
 * (Phase 5: the eight fields an admin used to type numbers into are all
 * either auto-tuned nightly or code-owned, and a form that fights the tuner
 * is worse than no form — see `docs/architecture/technique-retrieval.md` §6).
 *
 * Undoes the most recent **applied** `SuggestionPolicyAdjustment` row(s),
 * writing every field back to its `fromValue` in one `updateSuggestionPolicy`
 * call — same reasoning as the cron route that wrote them: two saves would
 * bump `version` twice and trip `/admin/suggestions`' "policy changed
 * mid-period" alert for a single logical change. Recorded with the acting
 * admin's own id as `updatedBy`, exactly like the retired PATCH route did —
 * `SuggestionPolicy.updatedBy`'s doc comment already treats anything without
 * a `cron:` prefix as a person, and this still is one.
 *
 * An `/api/admin/*` route rather than a server action, matching every other
 * write to this row (the retired PATCH route, `/admin/models`): operational
 * config with a cache behind it, not catalogue content.
 */
export async function POST() {
  let adminUserId: string;
  try {
    adminUserId = (await requireAdmin()).user.id;
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  const rows = await lastAppliedSuggestionPolicyCalibration();
  if (rows.length === 0) {
    return Response.json(
      { error: "No applied calibration to revert" },
      { status: 409 },
    );
  }

  const update: UpdateSuggestionPolicyInput = {};
  for (const row of rows) {
    if (row.field === "minProximity") update.minProximity = row.fromValue;
    else if (row.field === "minMatchSimilarity") update.minMatchSimilarity = row.fromValue;
  }

  const policy = await updateSuggestionPolicy(update, adminUserId);

  // Immediately, not on the 60s TTL — this process just made the cached
  // policy wrong, the same reason the cron route refreshes right after its
  // own write.
  await refreshSuggestionPolicyCache();

  return Response.json({
    reverted: rows.map((row) => ({ field: row.field, toValue: row.fromValue })),
    policyVersion: policy.version,
  });
}
