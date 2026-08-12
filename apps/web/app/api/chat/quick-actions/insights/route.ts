import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getCachedInsightWithMeta } from "@repo/ai/insights";
import { auth } from "@/lib/auth";

/**
 * The `insights_get` chat tool's own output for the `overview` kind,
 * fetched directly for the composer's "Gain insights" quick action (see
 * quick-action-cards.tsx) instead of sending a message through the model —
 * same shape as @repo/ai/chat's tools.ts so ChatClient's synthetic
 * tool-insights_get part renders through the same InsightsCard either way.
 * Cache-only read, same as the tool: never computes.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const result = await getCachedInsightWithMeta(session.user.id, "overview");
  if (!result) {
    return NextResponse.json({ kind: "overview", empty: true });
  }
  return NextResponse.json({
    kind: "overview",
    empty: false,
    payload: result.payload,
    computedAt: result.computedAt.toISOString(),
    stale: result.stale,
  });
}
