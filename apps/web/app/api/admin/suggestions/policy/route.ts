import { updateSuggestionPolicy, type UpdateSuggestionPolicyInput } from "@repo/db/queries";
import { refreshSuggestionPolicyCache } from "@repo/ai";
import { requireAdmin } from "@/lib/require-admin";
import { policyPatchSchema } from "@/src/features/admin/suggestions/schema";

/**
 * Updates the single `SuggestionPolicy` row.
 *
 * An `/api/admin/*` route rather than a server action, matching the neighbouring
 * `/admin/models`: this is operational config with a cache behind it, not
 * catalogue content. The cache refresh is the reason it can't be a plain write —
 * the way this row gets tuned is by changing a number and watching the next few
 * conversations, so waiting out a 60s TTL to see whether the change took would
 * make the feedback loop useless.
 *
 * The body is re-parsed here even though the client validates too: a route is a
 * public endpoint, and the resolver on the form only exists to put errors next
 * to fields.
 */
export async function PATCH(req: Request) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = policyPatchSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid policy value" },
      { status: 400 },
    );
  }

  // An invariant no column constraint can express: a gate that needs more
  // qualifying turns than the window can hold never fires at all, which reads as
  // the feature being broken rather than as a threshold being wrong.
  // Previously this also required `minPersistence > 0`, which made the guard
  // conditional on a field that no longer exists — and was always odd, since an
  // unreachable turn count is unreachable regardless of what else is set.
  if (parsed.data.minQualifyingTurns !== undefined && parsed.data.minQualifyingTurns > 10) {
    return Response.json(
      { error: "minQualifyingTurns above 10 can never be met inside one topic window" },
      { status: 400 },
    );
  }

  const policy = await updateSuggestionPolicy(
    parsed.data as UpdateSuggestionPolicyInput,
    adminUserId,
  );

  // Immediately, not on the TTL — see the doc comment above.
  await refreshSuggestionPolicyCache();

  return Response.json({ policy });
}
