"use client";

import { toast } from "sonner";
import { policyPatchSchema, type PolicyPatch } from "./schema";

/**
 * One toast id for every write to the suggestion policy.
 *
 * Deliberately shared between the editor's fields and the calibration
 * panel's apply buttons rather than one per component: they are the same flow —
 * a change to the same row, taking effect on the same next turn — and two ids
 * would stack two toasts for the one write someone just made from whichever
 * control was nearer.
 */
export const POLICY_TOAST = "suggestion-policy";

/**
 * Validates a policy patch, PATCHes it, and reports the write.
 *
 * Extracted so the editor and the calibration panel cannot drift into saving the
 * same row two different ways. Bounds come from `policyPatchSchema`, so the error
 * text is the schema's own and there is no second copy of the rule to fall out of
 * sync — the route re-parses it regardless, being a public endpoint.
 *
 * Returns whether the write landed. The caller owns its own pending state and
 * its own `router.refresh()`, since what to disable while a save is in flight is
 * a property of the control, not of the request.
 */
export async function savePolicyPatch(patch: PolicyPatch, label: string): Promise<boolean> {
  const parsed = policyPatchSchema.safeParse(patch);
  if (!parsed.success) {
    toast.error(parsed.error.issues[0]?.message ?? `Invalid ${label}`, { id: POLICY_TOAST });
    return false;
  }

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
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : `Failed to save ${label}`, {
      id: POLICY_TOAST,
    });
    return false;
  }
}
